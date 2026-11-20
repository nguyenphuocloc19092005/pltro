import type { UserRole } from '../api/client';

export function homeForRole(role: UserRole): string {
  if (role === 'ADMIN') return '/quan-tri';
  return role === 'LANDLORD' ? '/chu-tro/dashboard' : '/tim-phong';
}

/** Only same-site relative paths are accepted, to prevent open redirects (?next=https://evil.com or //evil.com). */
export function safeNextPath(next: string | null): string | null {
  if (next === null || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return null;
  }
  return next;
}

/** Landlord pages are only for landlords/admins; anything else falls back to the role's home. */
export function destinationAfterLogin(role: UserRole, next: string | null): string {
  const safe = safeNextPath(next);
  if (safe === null) {
    return homeForRole(role);
  }
  if (safe.startsWith('/chu-tro') && role === 'TENANT') {
    return homeForRole(role);
  }
  if (safe.startsWith('/quan-tri') && role !== 'ADMIN') {
    return homeForRole(role);
  }
  return safe;
}
