'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/AuthProvider';
import { destinationAfterLogin } from '@/lib/auth/redirects';
import { FormError, GOOGLE_LOGIN_ENABLED, GoogleButton, OrDivider, PasswordField, TextField } from './form-fields';

const GOOGLE_ERRORS: Record<string, string> = {
  google: 'Đăng nhập Google không thành công. Thử lại hoặc dùng email.',
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const { login, loginWithGoogle, status, user } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(GOOGLE_ERRORS[searchParams.get('error') ?? ''] ?? null);

  // Already logged in (e.g. opened /dang-nhap in a new tab): go straight to the destination.
  useEffect(() => {
    if (status === 'authenticated' && user !== null) {
      router.replace(destinationAfterLogin(user.role, next));
    }
  }, [status, user, next, router]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await login(email.trim().toLowerCase(), password);
      router.replace(destinationAfterLogin(loggedIn.role, next));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Đăng nhập không thành công, thử lại sau.');
      setSubmitting(false);
    }
  };

  return (
    <>
      {GOOGLE_LOGIN_ENABLED && (
        <>
          <GoogleButton onClick={loginWithGoogle} label="Tiếp tục với Google" />
          <OrDivider />
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {searchParams.get('changed') === '1' && error === null && (
          <p className="rounded-lg bg-brand-soft px-3.5 py-2.5 text-sm text-brand">
            Đã đổi mật khẩu. Đăng nhập lại bằng mật khẩu mới.
          </p>
        )}
        <FormError message={error} />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <PasswordField
          label="Mật khẩu"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <p className="-mt-1 text-right text-sm">
          <Link href="/quen-mat-khau" className="font-medium text-brand hover:underline">
            Quên mật khẩu?
          </Link>
        </p>
        <button
          type="submit"
          disabled={submitting || email === '' || password === ''}
          className="h-11 w-full rounded-lg bg-brand text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
        >
          {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-soft">
        Chưa có tài khoản?{' '}
        <Link
          href={next !== null ? `/dang-ky?next=${encodeURIComponent(next)}` : '/dang-ky'}
          className="font-medium text-brand hover:underline"
        >
          Đăng ký
        </Link>
      </p>
    </>
  );
}
