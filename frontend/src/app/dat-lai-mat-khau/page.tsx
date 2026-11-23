import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/auth/AuthShell';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';

export const metadata: Metadata = { title: 'Đặt lại mật khẩu - PLtro' };

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Đặt mật khẩu mới" subtitle="Mật khẩu mới áp dụng ngay cho mọi thiết bị.">
      {/* useSearchParams (?token=) requires a Suspense boundary. */}
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
