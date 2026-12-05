import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, QueryFailedError, Repository } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { FieldCipher, maskCitizenId } from '../../common/utils/field-cipher.util';
import { mimeFromKey, sniffImage, type UploadedImage } from '../../common/utils/image.util';
import { Contract, User } from '../../database/entities';
import { UserRole } from '../../database/enums';
import { StorageService } from '../storage/storage.service';
import type { IdentitySide } from './dto/identity.dto';

export const MAX_IDENTITY_PHOTO_BYTES = 5 * 1024 * 1024;

/** What the tenant sees about their own CCCD: never the full number. */
export interface IdentityStatus {
  complete: boolean;
  citizenIdMasked: string | null;
  hasFront: boolean;
  hasBack: boolean;
  updatedAt: string | null;
}

/** What the landlord of a contract sees: the full number, for the contract and residence registration. */
export interface TenantIdentityView {
  tenantId: number;
  fullName: string;
  citizenId: string | null;
  hasFront: boolean;
  hasBack: boolean;
  updatedAt: string | null;
}

export interface IdentityPhotoFiles {
  front?: UploadedImage;
  back?: UploadedImage;
}

type IdentityColumns = Pick<
  User,
  'id' | 'fullName' | 'citizenIdEncrypted' | 'citizenIdHash' | 'citizenIdFrontKey' | 'citizenIdBackKey' | 'citizenIdUpdatedAt'
>;

/**
 * Tenant CCCD (number + photos of both sides).
 * - Number: AES-256-GCM in users.citizen_id_encrypted, HMAC blind index for uniqueness.
 * - Photos: private storage, streamed only to the owner, the landlord of one of their contracts, or an admin.
 */
@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);
  private readonly cipher: FieldCipher;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Contract) private readonly contracts: Repository<Contract>,
    private readonly storage: StorageService,
    config: ConfigService,
  ) {
    const key = config.get<string>('DATA_ENCRYPTION_KEY');
    if (key !== undefined && key.length >= 32) {
      this.cipher = new FieldCipher(key);
    } else {
      // Development only (production is rejected by env.validation): keep working without extra setup.
      this.logger.warn('DATA_ENCRYPTION_KEY is not set, deriving the CCCD key from JWT_ACCESS_SECRET (dev only).');
      this.cipher = new FieldCipher(`dev:${config.getOrThrow<string>('JWT_ACCESS_SECRET')}`);
    }
  }

  // ---------- Tenant ----------

  async status(userId: number): Promise<IdentityStatus> {
    const user = await this.loadIdentity(userId);
    const citizenId = this.decryptOrNull(user);
    return {
      complete: this.isCompleteRow(user),
      citizenIdMasked: citizenId !== null ? maskCitizenId(citizenId) : null,
      hasFront: user.citizenIdFrontKey !== null,
      hasBack: user.citizenIdBackKey !== null,
      updatedAt: user.citizenIdUpdatedAt?.toISOString() ?? null,
    };
  }

  /** First submission needs number + both photos; later ones may replace any part. */
  async update(userId: number, citizenId: string | undefined, files: IdentityPhotoFiles): Promise<IdentityStatus> {
    const user = await this.loadIdentity(userId);
    const isFirst = user.citizenIdEncrypted === null;
    if (isFirst && (citizenId === undefined || files.front === undefined || files.back === undefined)) {
      throw new BadRequestException('Lần đầu cần nhập số CCCD và chụp đủ 2 mặt.');
    }
    if (citizenId === undefined && files.front === undefined && files.back === undefined) {
      throw new BadRequestException('Không có thông tin nào để cập nhật.');
    }

    const changes: Partial<IdentityColumns> = { citizenIdUpdatedAt: new Date() };

    if (citizenId !== undefined) {
      const hash = this.cipher.hash(citizenId);
      const taken = (await this.users.count({ where: { citizenIdHash: hash, id: Not(userId) } })) > 0;
      if (taken) {
        throw new ConflictException('Số CCCD này đã được dùng cho một tài khoản khác. Liên hệ quản trị viên nếu đây là CCCD của bạn.');
      }
      changes.citizenIdEncrypted = this.cipher.encrypt(citizenId);
      changes.citizenIdHash = hash;
    }

    // Validate every photo before storing any of them.
    const photos = (['front', 'back'] as const).flatMap((side) => {
      const file = files[side];
      if (file === undefined) return [];
      const type = sniffImage(file.buffer);
      if (type === null) {
        throw new BadRequestException(`Ảnh mặt ${side === 'front' ? 'trước' : 'sau'} không hợp lệ. Chỉ nhận JPG, PNG hoặc WEBP.`);
      }
      return [{ side, file, ext: type.ext }];
    });
    for (const photo of photos) {
      const key = await this.storage.save(`identity/${userId}/${photo.side}-${randomUUID()}.${photo.ext}`, photo.file.buffer);
      if (photo.side === 'front') changes.citizenIdFrontKey = key;
      else changes.citizenIdBackKey = key;
    }

    try {
      await this.users.update({ id: userId }, changes);
    } catch (error) {
      // Two accounts submitting the same number at the same moment: the unique index decides.
      if (error instanceof QueryFailedError && 'code' in error.driverError && error.driverError.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Số CCCD này đã được dùng cho một tài khoản khác.');
      }
      throw error;
    }
    return this.status(userId);
  }

  async ownPhoto(userId: number, side: IdentitySide): Promise<{ data: Buffer; mime: string }> {
    return this.readPhoto(await this.loadIdentity(userId), side);
  }

  async isComplete(userId: number): Promise<boolean> {
    return this.isCompleteRow(await this.loadIdentity(userId));
  }

  // ---------- Landlord / admin ----------

  async forContract(contractId: number, viewer: AuthUser): Promise<TenantIdentityView> {
    const tenantId = await this.tenantOfAccessibleContract(contractId, viewer);
    const user = await this.loadIdentity(tenantId);
    return {
      tenantId,
      fullName: user.fullName,
      citizenId: this.decryptOrNull(user),
      hasFront: user.citizenIdFrontKey !== null,
      hasBack: user.citizenIdBackKey !== null,
      updatedAt: user.citizenIdUpdatedAt?.toISOString() ?? null,
    };
  }

  async contractPhoto(contractId: number, side: IdentitySide, viewer: AuthUser): Promise<{ data: Buffer; mime: string }> {
    const tenantId = await this.tenantOfAccessibleContract(contractId, viewer);
    return this.readPhoto(await this.loadIdentity(tenantId), side);
  }

  // ---------- helpers ----------

  private async loadIdentity(userId: number): Promise<IdentityColumns> {
    const user = await this.users.findOne({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        citizenIdEncrypted: true,
        citizenIdHash: true,
        citizenIdFrontKey: true,
        citizenIdBackKey: true,
        citizenIdUpdatedAt: true,
      },
    });
    if (user === null) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    return user;
  }

  private isCompleteRow(user: IdentityColumns): boolean {
    return user.citizenIdEncrypted !== null && user.citizenIdFrontKey !== null && user.citizenIdBackKey !== null;
  }

  private decryptOrNull(user: IdentityColumns): string | null {
    if (user.citizenIdEncrypted === null) return null;
    try {
      return this.cipher.decrypt(user.citizenIdEncrypted);
    } catch {
      // Encrypted with another key (e.g. DATA_ENCRYPTION_KEY changed): treat as missing so the tenant re-enters it.
      this.logger.warn(`Cannot decrypt CCCD of user ${user.id}`);
      return null;
    }
  }

  private async readPhoto(user: IdentityColumns, side: IdentitySide): Promise<{ data: Buffer; mime: string }> {
    const key = side === 'front' ? user.citizenIdFrontKey : user.citizenIdBackKey;
    if (key === null) {
      throw new NotFoundException('Chưa có ảnh CCCD');
    }
    return { data: await this.storage.read(key), mime: mimeFromKey(key) };
  }

  /** Landlord of the contract's house (any status, including drafts) or an admin. */
  private async tenantOfAccessibleContract(contractId: number, viewer: AuthUser): Promise<number> {
    const contract = await this.contracts.findOne({
      where: { id: contractId },
      relations: { boardingHouse: true },
      withDeleted: true,
    });
    const allowed =
      contract !== null && (viewer.role === UserRole.ADMIN || contract.boardingHouse.landlordId === viewer.id);
    if (!allowed || contract === null) {
      throw new NotFoundException('Không tìm thấy hợp đồng');
    }
    return contract.tenantId;
  }
}
