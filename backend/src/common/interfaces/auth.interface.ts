import type { Request } from 'express';
import type { UserRole } from '../../database/enums';

/** Authenticated principal attached to `request.user` by JwtStrategy / GoogleStrategy. */
export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  fullName: string;
}

/** Claims carried by the short-lived access token. */
export interface JwtAccessPayload {
  sub: number;
  email: string;
  role: UserRole;
}

/** Claims carried by the long-lived refresh token. `jti` makes every token unique. */
export interface JwtRefreshPayload {
  sub: number;
  jti: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}

/** Client information stored with each refresh token (session list / audit). */
export interface SessionMeta {
  userAgent: string | null;
  ipAddress: string | null;
}
