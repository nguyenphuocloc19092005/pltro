'use client';

import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { accountApi } from '@/lib/api/account';
import { ApiError } from '@/lib/api/client';
import { FormError, TextField } from './form-fields';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setError('Email không hợp lệ.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await accountApi.forgotPassword(value);
      setSentTo(value);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Gửi yêu cầu không thành công, thử lại sau.');
    } finally {
      setSubmitting(false);
    }
  };

  if (sentTo !== null) {
    return (
      <div className="space-y-4">
        <MailCheck className="size-8 text-brand" aria-hidden />
        <p className="text-sm">
          Nếu <span className="font-semibold">{sentTo}</span> đã đăng ký PLtro, bạn sẽ nhận được email có liên kết đặt lại
          mật khẩu trong vài phút. Liên kết có hiệu lực 30 phút.
        </p>
        <p className="text-sm text-ink-soft">Không thấy email? Kiểm tra mục Spam, hoặc gửi lại sau 1 phút.</p>
        <button
          type="button"
          onClick={() => setSentTo(null)}
          className="h-11 w-full rounded-lg border border-line text-sm font-semibold hover:border-ink"
        >
          Gửi lại
        </button>
        <p className="text-center text-sm">
          <Link href="/dang-nhap" className="font-medium text-brand hover:underline">
            Quay lại đăng nhập
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <TextField
        label="Email đã đăng ký"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <button
        type="submit"
        disabled={submitting || email.trim() === ''}
        className="h-11 w-full rounded-lg bg-brand text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
      >
        {submitting ? 'Đang gửi…' : 'Gửi liên kết đặt lại'}
      </button>
      <p className="text-center text-sm text-ink-soft">
        Nhớ ra rồi?{' '}
        <Link href="/dang-nhap" className="font-medium text-brand hover:underline">
          Đăng nhập
        </Link>
      </p>
    </form>
  );
}
