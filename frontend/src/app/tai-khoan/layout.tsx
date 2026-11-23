import { Suspense, type ReactNode } from 'react';
import { AccountHeader } from '@/components/account/AccountHeader';
import { RequireRole } from '@/components/auth/RequireRole';

function CheckingSession() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-sm text-ink-soft" role="status">
      Đang kiểm tra đăng nhập…
    </div>
  );
}

/** /tai-khoan — every logged-in role. Suspense is required by Next 16 for usePathname in the guard. */
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CheckingSession />}>
      <RequireRole roles={['TENANT', 'LANDLORD', 'ADMIN']}>
        <div className="min-h-dvh">
          <AccountHeader />
          {children}
        </div>
      </RequireRole>
    </Suspense>
  );
}
