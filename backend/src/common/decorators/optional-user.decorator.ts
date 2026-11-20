import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthUser } from '../interfaces/auth.interface';

/** Returns the authenticated user or null for guests (requires OptionalJwtAuthGuard). */
export const OptionalUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthUser | null => {
  const request = context.switchToHttp().getRequest<{ user?: AuthUser | null }>();
  return request.user ?? null;
});
