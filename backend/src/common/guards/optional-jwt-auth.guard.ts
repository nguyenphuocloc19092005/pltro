import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Like JwtAuthGuard but never rejects: a valid token populates request.user,
 * a missing/invalid token leaves request.user = null (guest). Use together with @Public().
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = unknown>(_error: unknown, user: unknown): TUser {
    return (user === false || user === undefined ? null : user) as TUser;
  }
}
