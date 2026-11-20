import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell } from '@/components/auth/AuthShell';
import { RegisterForm } from '@/components/auth/RegisterForm';

export const metadata: Metadata = { title: 'Tạo tài khoản - PLtro' };

export default function RegisterPage() {
  return (
    <AuthShell title="Tạo tài khoản" subtitle="Miễn phí cho cả người thuê và chủ trọ.">
      <Suspense>
        <RegisterForm />
      </Suspense>
    </AuthShell>
  );
}
