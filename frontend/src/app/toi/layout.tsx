import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { RequireRole } from '@/components/auth/RequireRole';
import { UserMenu } from '@/components/auth/UserMenu';
import { TenantNav } from '@/components/tenant/TenantNav';

function CheckingSession() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-sm text-ink-soft" role="status">
      Đang kiểm tra đăng nhập…
    </div>
  );
}

/** Pages of the logged-in tenant (/toi/...). Suspense is required by Next 16 for usePathname in the guard. */
export default function TenantLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CheckingSession />}>
      <RequireRole roles={['TENANT']}>
        <div className="min-h-dvh">
          <header className="flex h-16 items-center gap-6 border-b border-line px-4 sm:px-6">
            <Link href="/tim-phong" className="text-xl font-bold tracking-tight text-brand">
              PLtro
            </Link>
            <TenantNav />
            <div className="ml-auto">
              <UserMenu />
            </div>
          </header>
          {children}
        </div>
      </RequireRole>
    </Suspense>
  );
}
