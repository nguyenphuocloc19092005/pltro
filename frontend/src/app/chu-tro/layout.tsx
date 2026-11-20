import { Suspense, type ReactNode } from 'react';
import { RequireRole } from '@/components/auth/RequireRole';

function CheckingSession() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-sm text-ink-soft" role="status">
      Đang kiểm tra đăng nhập…
    </div>
  );
}

/**
 * Next.js 16 (Cache Components) requires runtime URL data such as usePathname()
 * and dynamic params to be read inside a Suspense boundary. This one boundary
 * covers the guard and every landlord page below it.
 */
export default function LandlordLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CheckingSession />}>
      <RequireRole roles={['LANDLORD', 'ADMIN']}>{children}</RequireRole>
    </Suspense>
  );
}
