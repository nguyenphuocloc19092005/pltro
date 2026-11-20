'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth/AuthProvider';
import { homeForRole } from '@/lib/auth/redirects';

/**
 * Google OAuth lands here: the backend has already set the refresh cookie,
 * so we only need to read the session and send the user to their home page.
 */
export default function AuthCallbackPage() {
  const { status, user } = useAuth();
  const router = useRouter();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current || status === 'loading') {
      return;
    }
    handled.current = true;
    router.replace(user !== null ? homeForRole(user.role) : '/dang-nhap?error=google');
  }, [status, user, router]);

  return (
    <div className="flex min-h-dvh items-center justify-center text-sm text-ink-soft" role="status">
      Đang hoàn tất đăng nhập…
    </div>
  );
}
