import { createHash, randomBytes } from 'node:crypto';
import { compare, hash, hashSync } from 'bcryptjs';
import {
  BadRequestException,
  ConflictException,
  Logger,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { BCRYPT_COST } from '../../common/constants/auth.constants';
import { PasswordResetToken, User } from '../../database/entities';
import { UserRole } from '../../database/enums';
import type { AuthUser, SessionMeta } from '../../common/interfaces/auth.interface';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  normalizeVietnamesePhone,
  RegisterDto,
  ResetPasswordDto,
  UpdateProfileDto,
} from './dto/auth.dto';
import { MailService } from '../mail/mail.service';
import { TokenService } from './token.service';

export interface PublicUser {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: UserRole;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
/** One reset email per minute per account, to stop the form being used to spam someone's inbox. */
const RESET_REQUEST_COOLDOWN_SECONDS = 60;

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export interface GoogleProfileInput {
  googleId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** Compared against when the email does not exist, so response time does not reveal registered emails. */
  private readonly dummyPasswordHash = hashSync('timing-attack-dummy-password', BCRYPT_COST);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(PasswordResetToken) private readonly resetTokens: Repository<PasswordResetToken>,
    private readonly tokenService: TokenService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto, meta: SessionMeta): Promise<AuthResult> {
    const phone = dto.phone !== undefined ? normalizeVietnamesePhone(dto.phone) : null;

    const emailTaken = await this.users.exists({ where: { email: dto.email }, withDeleted: true });
    if (emailTaken) {
      throw new ConflictException('Email đã được sử dụng');
    }
    if (phone !== null) {
      const phoneTaken = await this.users.exists({ where: { phone }, withDeleted: true });
      if (phoneTaken) {
        throw new ConflictException('Số điện thoại đã được sử dụng');
      }
    }

    const user = await this.users.save(
      this.users.create({
        email: dto.email,
        passwordHash: await hash(dto.password, BCRYPT_COST),
        fullName: dto.fullName,
        phone,
        role: dto.role,
        isActive: true,
        lastLoginAt: new Date(),
      }),
    );
    return this.buildAuthResult(user, meta);
  }

  async login(dto: LoginDto, meta: SessionMeta): Promise<AuthResult> {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: dto.email })
      .getOne();

    const passwordHash = user?.passwordHash ?? null;
    const passwordMatches = await compare(dto.password, passwordHash ?? this.dummyPasswordHash);
    if (user === null || passwordHash === null || !passwordMatches) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    this.assertActive(user);

    await this.users.update(user.id, { lastLoginAt: new Date() });
    return this.buildAuthResult(user, meta);
  }

  async refresh(refreshToken: string, meta: SessionMeta): Promise<AuthResult> {
    const rotated = await this.tokenService.rotateRefreshToken(refreshToken, meta);
    const user = await this.users.findOne({ where: { id: rotated.userId } });
    if (user === null) {
      throw new UnauthorizedException('Tài khoản không tồn tại');
    }
    this.assertActive(user);

    const accessToken = await this.tokenService.signAccessToken(user);
    return { accessToken, refreshToken: rotated.refreshToken, user: this.toPublicUser(user) };
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken !== undefined) {
      await this.tokenService.revokeRefreshToken(refreshToken);
    }
  }

  async logoutAllSessions(userId: number): Promise<void> {
    await this.tokenService.revokeAllForUser(userId);
  }

  async getProfile(userId: number): Promise<PublicUser> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (user === null) {
      throw new NotFoundException('Tài khoản không tồn tại');
    }
    return this.toPublicUser(user);
  }

  async changePassword(userId: number, dto: ChangePasswordDto): Promise<void> {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: userId })
      .getOne();
    if (user === null) {
      throw new NotFoundException('Tài khoản không tồn tại');
    }
    if (user.passwordHash === null) {
      throw new BadRequestException('Tài khoản đăng nhập bằng Google chưa có mật khẩu');
    }
    if (!(await compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException('Mật khẩu hiện tại không đúng');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('Mật khẩu mới phải khác mật khẩu cũ');
    }

    await this.users.update(user.id, { passwordHash: await hash(dto.newPassword, BCRYPT_COST) });
    // Force every device to log in again with the new password.
    await this.tokenService.revokeAllForUser(user.id);
  }

  async updateProfile(userId: number, dto: UpdateProfileDto): Promise<PublicUser> {
    const changes: Partial<Pick<User, 'fullName' | 'phone'>> = { fullName: dto.fullName };
    if (dto.phone !== undefined) {
      const phone = dto.phone === null ? null : normalizeVietnamesePhone(dto.phone);
      if (phone !== null) {
        const taken = await this.users.exists({ where: { phone, id: Not(userId) }, withDeleted: true });
        if (taken) {
          throw new ConflictException('Số điện thoại đã được tài khoản khác sử dụng');
        }
      }
      changes.phone = phone;
    }
    await this.users.update(userId, changes);
    return this.getProfile(userId);
  }

  /**
   * Always resolves without telling whether the email exists (no account enumeration).
   * The emailed link carries a random 32-byte token; only its SHA-256 is stored.
   */
  async requestPasswordReset(dto: ForgotPasswordDto): Promise<void> {
    const user = await this.users.findOne({ where: { email: dto.email } });
    // Server-side logs only: the HTTP response stays identical so nobody can probe which emails exist.
    if (user === null || !user.isActive) {
      this.logger.warn(`Password reset skipped: no active account with email ${dto.email}`);
      return;
    }
    // created_at is filled by MySQL (DEFAULT CURRENT_TIMESTAMP) in the server's time zone, so the
    // comparison must use the server clock too; a JS Date would be off by the UTC offset on XAMPP.
    const recent =
      (await this.resetTokens
        .createQueryBuilder('token')
        .where('token.userId = :userId', { userId: user.id })
        .andWhere(`token.createdAt > NOW() - INTERVAL ${RESET_REQUEST_COOLDOWN_SECONDS} SECOND`)
        .getCount()) > 0;
    if (recent) {
      this.logger.warn(`Password reset skipped: a link was sent to ${dto.email} less than 1 minute ago`);
      return;
    }

    const token = randomBytes(32).toString('hex');
    await this.resetTokens.save(
      this.resetTokens.create({
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        usedAt: null,
      }),
    );

    const frontendUrl = (this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000').split(',')[0].trim();
    const link = `${frontendUrl}/dat-lai-mat-khau?token=${token}`;
    await this.mail.send({
      to: user.email,
      subject: 'PLtro - Đặt lại mật khẩu',
      text:
        `Chào ${user.fullName},\n\n` +
        `Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu tài khoản PLtro.\n` +
        `Mở liên kết sau trong vòng 30 phút để đặt mật khẩu mới:\n${link}\n\n` +
        `Nếu không phải bạn yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.`,
      html:
        `<p>Chào ${escapeHtml(user.fullName)},</p>` +
        `<p>Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu tài khoản PLtro.</p>` +
        `<p><a href="${link}" style="display:inline-block;padding:10px 20px;background:#0e6e5c;color:#fff;border-radius:999px;text-decoration:none">Đặt mật khẩu mới</a></p>` +
        `<p>Liên kết hết hạn sau 30 phút. Nếu không phải bạn yêu cầu, hãy bỏ qua email này.</p>`,
    });
  }

  /** Consumes a reset token, sets the new password and signs out every device. */
  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const tokenHash = sha256(dto.token);
    const record = await this.resetTokens.findOne({ where: { tokenHash } });
    if (record === null || record.usedAt !== null || record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Liên kết đã hết hạn hoặc đã được dùng. Hãy yêu cầu liên kết mới.');
    }
    // Conditional update makes the token single-use even with two concurrent requests.
    const claimed = await this.resetTokens.update({ id: record.id, usedAt: IsNull() }, { usedAt: new Date() });
    if ((claimed.affected ?? 0) === 0) {
      throw new BadRequestException('Liên kết đã được dùng. Hãy yêu cầu liên kết mới.');
    }

    await this.users.update(record.userId, {
      passwordHash: await hash(dto.newPassword, BCRYPT_COST),
      // Receiving the email proves ownership of the address.
      emailVerifiedAt: new Date(),
    });
    // Any other pending links for this account become useless.
    await this.resetTokens.update({ userId: record.userId, usedAt: IsNull() }, { usedAt: new Date() });
    await this.tokenService.revokeAllForUser(record.userId);
  }

  /**
   * Called by GoogleStrategy. Finds the user by googleId, links an existing account
   * with the same (Google-verified) email, or creates a new TENANT account.
   */
  async validateGoogleUser(profile: GoogleProfileInput): Promise<AuthUser> {
    const email = profile.email.trim().toLowerCase();

    let user = await this.users.findOne({ where: { googleId: profile.googleId } });
    if (user === null) {
      const existing = await this.users.findOne({ where: { email } });
      if (existing !== null) {
        if (existing.googleId !== null && existing.googleId !== profile.googleId) {
          throw new ConflictException('Email đã liên kết với một tài khoản Google khác');
        }
        existing.googleId = profile.googleId;
        existing.emailVerifiedAt = existing.emailVerifiedAt ?? new Date();
        existing.avatarUrl = existing.avatarUrl ?? profile.avatarUrl;
        user = await this.users.save(existing);
      } else {
        user = await this.users.save(
          this.users.create({
            email,
            googleId: profile.googleId,
            passwordHash: null,
            fullName: profile.fullName,
            avatarUrl: profile.avatarUrl,
            role: UserRole.TENANT,
            isActive: true,
            emailVerifiedAt: new Date(),
          }),
        );
      }
    }

    this.assertActive(user);
    await this.users.update(user.id, { lastLoginAt: new Date() });
    return { id: user.id, email: user.email, role: user.role, fullName: user.fullName };
  }

  /** Issues tokens for an already authenticated user (Google callback). */
  async issueForAuthUser(authUser: AuthUser, meta: SessionMeta): Promise<AuthResult> {
    const user = await this.users.findOne({ where: { id: authUser.id } });
    if (user === null) {
      throw new UnauthorizedException('Tài khoản không tồn tại');
    }
    return this.buildAuthResult(user, meta);
  }

  private async buildAuthResult(user: User, meta: SessionMeta): Promise<AuthResult> {
    const tokens = await this.tokenService.issueTokens(user, meta);
    return { ...tokens, user: this.toPublicUser(user) };
  }

  private assertActive(user: User): void {
    if (!user.isActive) {
      throw new ForbiddenException('Tài khoản đã bị khóa');
    }
  }

  private toPublicUser(user: User): PublicUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      role: user.role,
    };
  }
}
