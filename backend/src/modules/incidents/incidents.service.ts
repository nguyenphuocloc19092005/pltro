import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, type SelectQueryBuilder } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { Contract, Incident } from '../../database/entities';
import {
  ContractStatus,
  IncidentPriority,
  IncidentStatus,
  NotificationRefType,
  NotificationType,
  UserRole,
} from '../../database/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService } from '../storage/storage.service';
import type {
  CreateIncidentDto,
  IncidentScope,
  ListIncidentsQueryDto,
  ReviewIncidentDto,
  UpdateIncidentStatusDto,
} from './dto/incidents.dto';

/** Subset of Multer's file object used here (avoids depending on @types/multer). */
export interface UploadedImage {
  buffer: Buffer;
  size: number;
  originalname: string;
}

export interface IncidentView {
  id: number;
  title: string;
  description: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  landlordResponse: string | null;
  imageCount: number;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  room: { id: number; code: string };
  boardingHouse: { id: number; name: string };
  reporter: { id: number; fullName: string; phone: string | null };
}

export interface IncidentSummary {
  open: number;
  inProgress: number;
}

export const MAX_INCIDENT_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_OPEN_PER_CONTRACT = 10;
const LIST_LIMIT = 200;

const ACTIVE_STATUSES = [IncidentStatus.OPEN, IncidentStatus.IN_PROGRESS];

const PRIORITY_LABEL: Record<IncidentPriority, string> = {
  [IncidentPriority.LOW]: 'thấp',
  [IncidentPriority.MEDIUM]: 'bình thường',
  [IncidentPriority.HIGH]: 'cao',
  [IncidentPriority.URGENT]: 'khẩn cấp',
};

type ImageType = { ext: 'jpg' | 'png' | 'webp'; mime: string };

/** Detects the real type from magic bytes; the client-sent mimetype is not trusted. */
function sniffImage(buffer: Buffer): ImageType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export function mimeFromKey(key: string): string {
  if (key.endsWith('.png')) return 'image/png';
  if (key.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

@Injectable()
export class IncidentsService {
  constructor(
    @InjectRepository(Incident) private readonly incidents: Repository<Incident>,
    @InjectRepository(Contract) private readonly contracts: Repository<Contract>,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------- Tenant ----------

  async create(dto: CreateIncidentDto, files: UploadedImage[], user: AuthUser): Promise<IncidentView> {
    const contract = await this.contracts.findOne({
      where: { id: dto.contractId, tenantId: user.id, status: ContractStatus.ACTIVE },
      relations: { room: true, boardingHouse: true },
      withDeleted: true,
    });
    if (contract === null) {
      throw new BadRequestException('Bạn chỉ báo sự cố được cho phòng đang thuê.');
    }
    if (files.length > MAX_INCIDENT_IMAGES) {
      throw new BadRequestException(`Tối đa ${MAX_INCIDENT_IMAGES} ảnh.`);
    }
    const images = files.map((file) => {
      const type = sniffImage(file.buffer);
      if (type === null) {
        throw new BadRequestException(`Ảnh "${file.originalname}" không hợp lệ. Chỉ nhận JPG, PNG hoặc WEBP.`);
      }
      return { file, type };
    });

    const openCount = await this.incidents.count({
      where: { contractId: contract.id, status: In(ACTIVE_STATUSES) },
    });
    if (openCount >= MAX_OPEN_PER_CONTRACT) {
      throw new BadRequestException('Bạn đang có quá nhiều sự cố chưa xử lý. Hãy chờ chủ trọ xử lý bớt.');
    }

    const keys: string[] = [];
    for (const { file, type } of images) {
      keys.push(await this.storage.save(`incidents/${contract.boardingHouseId}/${randomUUID()}.${type.ext}`, file.buffer));
    }

    const incident = await this.incidents.save(
      this.incidents.create({
        roomId: contract.roomId,
        boardingHouseId: contract.boardingHouseId,
        contractId: contract.id,
        reporterId: user.id,
        title: dto.title,
        description: dto.description,
        imageUrls: keys,
        priority: dto.priority,
        status: IncidentStatus.OPEN,
        landlordResponse: null,
        resolvedAt: null,
      }),
    );

    await this.notifications.notify({
      userId: contract.boardingHouse.landlordId,
      type: NotificationType.INCIDENT_CREATED,
      title: `Sự cố phòng ${contract.room.code}: ${dto.title}`,
      body: `${user.fullName} báo sự cố mức ${PRIORITY_LABEL[dto.priority]} tại ${contract.boardingHouse.name}.`,
      refType: NotificationRefType.INCIDENT,
      refId: incident.id,
    });
    return this.toView(await this.load(incident.id));
  }

  async listForTenant(user: AuthUser): Promise<IncidentView[]> {
    const rows = await this.baseQuery()
      .where('incident.reporterId = :userId', { userId: user.id })
      .orderBy('incident.createdAt', 'DESC')
      .take(LIST_LIMIT)
      .getMany();
    return rows.map((row) => this.toView(row));
  }

  /** Tenant confirms the fix (-> CLOSED) or says it is not fixed yet (-> OPEN again). */
  async review(id: number, dto: ReviewIncidentDto, user: AuthUser): Promise<IncidentView> {
    const incident = await this.load(id);
    if (incident.reporterId !== user.id) {
      throw new NotFoundException('Không tìm thấy sự cố');
    }
    const confirm = dto.action === 'CONFIRM';
    await this.transition(id, [IncidentStatus.RESOLVED], {
      status: confirm ? IncidentStatus.CLOSED : IncidentStatus.OPEN,
      resolvedAt: confirm ? incident.resolvedAt : null,
    });

    const note = dto.note !== undefined && dto.note !== '' ? ` Ghi chú: ${dto.note}` : '';
    await this.notifications.notify({
      userId: incident.boardingHouse.landlordId,
      type: NotificationType.INCIDENT_UPDATED,
      title: confirm
        ? `Phòng ${incident.room.code} xác nhận đã xử lý xong`
        : `Phòng ${incident.room.code} báo sự cố chưa được khắc phục`,
      body: `"${incident.title}".${note}`,
      refType: NotificationRefType.INCIDENT,
      refId: id,
    });
    return this.toView(await this.load(id));
  }

  // ---------- Landlord ----------

  async listForLandlord(user: AuthUser, query: ListIncidentsQueryDto): Promise<IncidentView[]> {
    const qb = this.landlordScope(this.baseQuery(), user);
    if (query.boardingHouseId !== undefined) {
      qb.andWhere('incident.boardingHouseId = :houseId', { houseId: query.boardingHouseId });
    }
    const statuses = this.statusesOf(query.scope ?? 'active');
    if (statuses !== null) {
      qb.andWhere('incident.status IN (:...statuses)', { statuses });
    }
    // Urgent first, then oldest first so nothing waits forever.
    const rows = await qb
      .orderBy(`FIELD(incident.priority, 'URGENT', 'HIGH', 'MEDIUM', 'LOW')`, 'ASC')
      .addOrderBy('incident.createdAt', query.scope === 'active' || query.scope === undefined ? 'ASC' : 'DESC')
      // limit (not take): only many-to-one joins, and take() breaks on raw ORDER BY expressions.
      .limit(LIST_LIMIT)
      .getMany();
    return rows.map((row) => this.toView(row));
  }

  async summary(user: AuthUser): Promise<IncidentSummary> {
    const rows = await this.landlordScope(
      this.incidents.createQueryBuilder('incident').innerJoin('incident.boardingHouse', 'house'),
      user,
    )
      .andWhere('incident.status IN (:...active)', { active: ACTIVE_STATUSES })
      .select('incident.status', 'status')
      .addSelect('COUNT(*)', 'total')
      .groupBy('incident.status')
      .getRawMany<{ status: IncidentStatus; total: string }>();
    const countOf = (status: IncidentStatus): number => Number(rows.find((row) => row.status === status)?.total ?? 0);
    return { open: countOf(IncidentStatus.OPEN), inProgress: countOf(IncidentStatus.IN_PROGRESS) };
  }

  async updateStatus(id: number, dto: UpdateIncidentStatusDto, user: AuthUser): Promise<IncidentView> {
    const incident = await this.load(id);
    this.assertLandlord(incident, user);
    const response = dto.response !== undefined && dto.response !== '' ? dto.response : null;

    if (dto.status === 'REJECTED' && response === null) {
      throw new BadRequestException('Nhập lý do để người thuê biết vì sao từ chối.');
    }
    const from: Record<UpdateIncidentStatusDto['status'], IncidentStatus[]> = {
      IN_PROGRESS: [IncidentStatus.OPEN],
      RESOLVED: [IncidentStatus.OPEN, IncidentStatus.IN_PROGRESS],
      REJECTED: [IncidentStatus.OPEN, IncidentStatus.IN_PROGRESS],
    };
    const target = IncidentStatus[dto.status];
    await this.transition(id, from[dto.status], {
      status: target,
      landlordResponse: response ?? incident.landlordResponse,
      resolvedAt: target === IncidentStatus.RESOLVED ? new Date() : null,
    });

    const titles: Record<UpdateIncidentStatusDto['status'], string> = {
      IN_PROGRESS: `Chủ trọ đang xử lý sự cố phòng ${incident.room.code}`,
      RESOLVED: `Sự cố phòng ${incident.room.code} đã được xử lý`,
      REJECTED: `Chủ trọ từ chối sự cố phòng ${incident.room.code}`,
    };
    const ask = target === IncidentStatus.RESOLVED ? ' Bạn kiểm tra và xác nhận giúp chủ trọ nhé.' : '';
    await this.notifications.notify({
      userId: incident.reporterId,
      type: NotificationType.INCIDENT_UPDATED,
      title: titles[dto.status],
      body: `"${incident.title}".${response !== null ? ` Phản hồi: ${response}` : ''}${ask}`,
      refType: NotificationRefType.INCIDENT,
      refId: id,
    });
    return this.toView(await this.load(id));
  }

  // ---------- Images ----------

  /** Photos are private: only the reporter, the house's landlord and admins can read them. */
  async readImage(id: number, index: number, user: AuthUser): Promise<{ data: Buffer; mime: string }> {
    const incident = await this.load(id);
    const allowed =
      user.role === UserRole.ADMIN || incident.reporterId === user.id || incident.boardingHouse.landlordId === user.id;
    if (!allowed) {
      throw new NotFoundException('Không tìm thấy ảnh');
    }
    const key = incident.imageUrls[index];
    if (key === undefined) {
      throw new NotFoundException('Không tìm thấy ảnh');
    }
    return { data: await this.storage.read(key), mime: mimeFromKey(key) };
  }

  // ---------- Shared ----------

  private baseQuery(): SelectQueryBuilder<Incident> {
    return this.incidents
      .createQueryBuilder('incident')
      .innerJoinAndSelect('incident.room', 'room')
      .innerJoinAndSelect('incident.boardingHouse', 'house')
      .innerJoinAndSelect('incident.reporter', 'reporter')
      .withDeleted();
  }

  private landlordScope(qb: SelectQueryBuilder<Incident>, user: AuthUser): SelectQueryBuilder<Incident> {
    return user.role === UserRole.ADMIN ? qb.where('1 = 1') : qb.where('house.landlordId = :landlordId', { landlordId: user.id });
  }

  private statusesOf(scope: IncidentScope): IncidentStatus[] | null {
    switch (scope) {
      case 'active':
        return ACTIVE_STATUSES;
      case 'resolved':
        return [IncidentStatus.RESOLVED];
      case 'closed':
        return [IncidentStatus.CLOSED, IncidentStatus.REJECTED];
      default:
        return null;
    }
  }

  private async load(id: number): Promise<Incident> {
    const incident = await this.baseQuery().where('incident.id = :id', { id }).getOne();
    if (incident === null) {
      throw new NotFoundException('Không tìm thấy sự cố');
    }
    return incident;
  }

  private assertLandlord(incident: Incident, user: AuthUser): void {
    if (user.role !== UserRole.ADMIN && incident.boardingHouse.landlordId !== user.id) {
      throw new ForbiddenException('Bạn không quản lý sự cố này');
    }
  }

  private async transition(
    id: number,
    from: IncidentStatus[],
    changes: Partial<Pick<Incident, 'status' | 'landlordResponse' | 'resolvedAt'>>,
  ): Promise<void> {
    const result = await this.incidents.update({ id, status: In(from) }, changes);
    if ((result.affected ?? 0) === 0) {
      throw new ConflictException('Trạng thái sự cố đã thay đổi, vui lòng tải lại trang.');
    }
  }

  private toView(incident: Incident): IncidentView {
    return {
      id: incident.id,
      title: incident.title,
      description: incident.description,
      priority: incident.priority,
      status: incident.status,
      landlordResponse: incident.landlordResponse,
      imageCount: incident.imageUrls.length,
      createdAt: incident.createdAt.toISOString(),
      updatedAt: incident.updatedAt.toISOString(),
      resolvedAt: incident.resolvedAt?.toISOString() ?? null,
      room: { id: incident.room.id, code: incident.room.code },
      boardingHouse: { id: incident.boardingHouse.id, name: incident.boardingHouse.name },
      reporter: { id: incident.reporter.id, fullName: incident.reporter.fullName, phone: incident.reporter.phone },
    };
  }
}
