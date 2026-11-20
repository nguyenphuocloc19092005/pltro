import { Suspense, type ReactNode } from 'react';
import { AdminShell } from '@/components/admin/AdminShell';
import { RequireRole } from '@/components/auth/RequireRole';

function CheckingSession() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-sm text-ink-soft" role="status">
      Đang kiểm tra đăng nhập…
    </div>
  );
}

/** /quan-tri/... — admin only. Suspense is required by Next 16 for usePathname in the guard and shell. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CheckingSession />}>
      <RequireRole roles={['ADMIN']}>
        <AdminShell>{children}</AdminShell>
      </RequireRole>
    </Suspense>
  );
}
