import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth/AuthShell';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';

export const metadata: Metadata = { title: 'Quên mật khẩu - PLtro' };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Quên mật khẩu" subtitle="Nhập email đã đăng ký, chúng tôi gửi liên kết để bạn đặt mật khẩu mới.">
      <ForgotPasswordForm />
    </AuthShell>
  );
}
