import { createHash, randomUUID } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { RefreshToken } from '../../database/entities';
import type { UserRole } from '../../database/enums';
import type { JwtAccessPayload, JwtRefreshPayload, SessionMeta } from '../../common/interfaces/auth.interface';

export interface TokenSubject {
  id: number;
  email: string;
  role: UserRole;
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    @InjectRepository(RefreshToken) private readonly refreshTokens: Repository<RefreshToken>,
  ) {}

  get refreshTtlSeconds(): number {
    return Number(this.config.getOrThrow<string>('JWT_REFRESH_TTL_SECONDS'));
  }

  async issueTokens(subject: TokenSubject, meta: SessionMeta): Promise<IssuedTokens> {
    const accessToken = await this.signAccessToken(subject);
    const refreshToken = await this.createRefreshToken(subject.id, meta);
    return { accessToken, refreshToken };
  }

  /** Access token uses the JwtModule defaults (JWT_ACCESS_SECRET / JWT_ACCESS_TTL_SECONDS). */
  signAccessToken(subject: TokenSubject): Promise<string> {
    const payload: JwtAccessPayload = { sub: subject.id, email: subject.email, role: subject.role };
    return this.jwtService.signAsync(payload);
  }

  /**
   * Validates and rotates a refresh token.
   * Returns the user id and a brand-new refresh token; the old one is revoked.
   */
  async rotateRefreshToken(token: string, meta: SessionMeta): Promise<{ userId: number; refreshToken: string }> {
    const payload = await this.verifyRefreshToken(token);
    const stored = await this.refreshTokens.findOne({ where: { tokenHash: sha256(token) } });

    if (stored === null || stored.userId !== payload.sub) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }
    if (stored.revokedAt !== null) {
      // A revoked token is being replayed: assume theft and end every session of this user.
      await this.revokeAllForUser(stored.userId);
      throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi, vui lòng đăng nhập lại');
    }
    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    }

    // Conditional update makes concurrent refreshes with the same token safe: only one wins.
    const result = await this.refreshTokens.update({ id: stored.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    if (result.affected !== 1) {
      throw new UnauthorizedException('Phiên đăng nhập đã được làm mới ở nơi khác');
    }

    const refreshToken = await this.createRefreshToken(stored.userId, meta);
    return { userId: stored.userId, refreshToken };
  }

  async revokeRefreshToken(token: string): Promise<void> {
    await this.refreshTokens.update({ tokenHash: sha256(token), revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  async revokeAllForUser(userId: number): Promise<void> {
    await this.refreshTokens.update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  private async createRefreshToken(userId: number, meta: SessionMeta): Promise<string> {
    const ttlSeconds = this.refreshTtlSeconds;
    const payload: JwtRefreshPayload = { sub: userId, jti: randomUUID() };
    const token = await this.jwtService.signAsync(payload, {
      secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: ttlSeconds,
    });

    await this.refreshTokens.insert({
      userId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
      userAgent: meta.userAgent !== null ? meta.userAgent.slice(0, 255) : null,
      ipAddress: meta.ipAddress,
    });
    return token;
  }

  private async verifyRefreshToken(token: string): Promise<JwtRefreshPayload> {
    try {
      return await this.jwtService.verifyAsync<JwtRefreshPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    }
  }
}
