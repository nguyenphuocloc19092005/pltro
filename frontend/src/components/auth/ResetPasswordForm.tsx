'use client';

import { CircleCheck } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { accountApi, passwordProblem } from '@/lib/api/account';
import { ApiError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/AuthProvider';
import { FormError, PasswordField } from './form-fields';

export function ResetPasswordForm() {
  const token = useSearchParams().get('token') ?? '';
  const { clearSession } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return (
      <div className="space-y-4">
        <FormError message="Liên kết không hợp lệ. Hãy mở đúng liên kết trong email, hoặc yêu cầu liên kết mới." />
        <Link
          href="/quen-mat-khau"
          className="flex h-11 items-center justify-center rounded-lg bg-brand text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Yêu cầu liên kết mới
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4">
        <CircleCheck className="size-8 text-brand" aria-hidden />
        <p className="text-sm">Đã đặt mật khẩu mới. Mọi thiết bị đang đăng nhập đã được đăng xuất để bảo vệ tài khoản.</p>
        <Link
          href="/dang-nhap"
          className="flex h-11 items-center justify-center rounded-lg bg-brand text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Đăng nhập bằng mật khẩu mới
        </Link>
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const problem = passwordProblem(password);
    if (problem !== null) {
      setError(problem);
      return;
    }
    if (password !== confirm) {
      setError('Hai mật khẩu chưa khớp.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await accountApi.resetPassword(token, password);
      clearSession();
      setDone(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Đặt lại mật khẩu không thành công.');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <PasswordField
        label="Mật khẩu mới"
        autoComplete="new-password"
        hint="Ít nhất 8 ký tự, có cả chữ và số"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <PasswordField
        label="Nhập lại mật khẩu mới"
        autoComplete="new-password"
        value={confirm}
        onChange={(event) => setConfirm(event.target.value)}
      />
      <button
        type="submit"
        disabled={submitting || password === '' || confirm === ''}
        className="h-11 w-full rounded-lg bg-brand text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
      >
        {submitting ? 'Đang lưu…' : 'Đặt mật khẩu mới'}
      </button>
    </form>
  );
}
