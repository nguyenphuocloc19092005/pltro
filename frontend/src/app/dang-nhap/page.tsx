import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/auth/AuthShell';
import { LoginForm } from '@/components/auth/LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập - PLtro' };

export default function LoginPage() {
  return (
    <AuthShell title="Đăng nhập" subtitle="Tiếp tục tìm phòng hoặc quản lý dãy trọ của bạn.">
      {/* useSearchParams (for ?next=) requires a Suspense boundary in the App Router. */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
