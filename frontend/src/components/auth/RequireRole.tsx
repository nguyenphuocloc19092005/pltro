'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import type { UserRole } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/AuthProvider';
import { homeForRole } from '@/lib/auth/redirects';

interface RequireRoleProps {
  roles: UserRole[];
  children: ReactNode;
}

/**
 * Client-side guard. The access token lives in browser memory, so the Next.js server cannot check it;
 * the real protection is the backend (JwtAuthGuard + RolesGuard) rejecting API calls.
 */
export function RequireRole({ roles, children }: RequireRoleProps) {
  const { status, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = user !== null && roles.includes(user.role);

  useEffect(() => {
    if (status === 'guest') {
      router.replace(`/dang-nhap?next=${encodeURIComponent(pathname)}`);
    } else if (status === 'authenticated' && user !== null && !roles.includes(user.role)) {
      router.replace(homeForRole(user.role));
    }
  }, [status, user, roles, router, pathname]);

  if (status !== 'authenticated' || !allowed) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-ink-soft" role="status">
        Đang kiểm tra đăng nhập…
      </div>
    );
  }
  return <>{children}</>;
}
