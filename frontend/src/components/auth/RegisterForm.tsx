'use client';

import { Building2, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api/client';
import { useAuth, type RegisterInput } from '@/lib/auth/AuthProvider';
import { destinationAfterLogin } from '@/lib/auth/redirects';
import { FormError, GOOGLE_LOGIN_ENABLED, GoogleButton, OrDivider, PasswordField, TextField } from './form-fields';

type Role = RegisterInput['role'];
type Field = 'fullName' | 'email' | 'phone' | 'password';

const ROLE_OPTIONS: Array<{ value: Role; title: string; description: string; icon: typeof KeyRound }> = [
  { value: 'TENANT', title: 'Tôi tìm phòng', description: 'Tìm, đặt lịch xem, thanh toán hóa đơn', icon: KeyRound },
  { value: 'LANDLORD', title: 'Tôi cho thuê', description: 'Quản lý dãy trọ, hợp đồng, điện nước', icon: Building2 },
];

/** Same rules as RegisterDto on the backend, checked here for instant feedback. */
function validate(values: Record<Field, string>, role: Role): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (values.fullName.trim().length < 2) {
    errors.fullName = 'Nhập họ tên (ít nhất 2 ký tự)';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'Email không hợp lệ';
  }
  if (role === 'LANDLORD' && values.phone.trim() === '') {
    errors.phone = 'Chủ trọ cần số điện thoại để người thuê liên hệ';
  } else if (values.phone.trim() !== '' && !/^(0|\+84)(3|5|7|8|9)\d{8}$/.test(values.phone.trim())) {
    errors.phone = 'Số di động Việt Nam gồm 10 số, ví dụ 0901234567';
  }
  if (values.password.length < 8 || !/[A-Za-z]/.test(values.password) || !/\d/.test(values.password)) {
    errors.password = 'Ít nhất 8 ký tự, có cả chữ và số';
  }
  return errors;
}

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const { register, loginWithGoogle } = useAuth();

  const [role, setRole] = useState<Role>(next?.startsWith('/chu-tro') ? 'LANDLORD' : 'TENANT');
  const [values, setValues] = useState<Record<Field, string>>({ fullName: '', email: '', phone: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (field: Field) => (event: { target: { value: string } }) => {
    setValues((current) => ({ ...current, [field]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError(null);
    const errors = validate(values, role);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const created = await register({
        role,
        fullName: values.fullName.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
        phone: values.phone.trim() !== '' ? values.phone.trim() : undefined,
      });
      router.replace(destinationAfterLogin(created.role, next));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Đăng ký không thành công, thử lại sau.');
      setSubmitting(false);
    }
  };

  return (
    <>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Bạn dùng PLtro để</legend>
        <div className="grid grid-cols-2 gap-3">
          {ROLE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = role === option.value;
            return (
              <label
                key={option.value}
                className={`cursor-pointer rounded-xl border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
                  selected ? 'border-brand bg-brand-soft' : 'border-line hover:border-ink-faint'
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={selected}
                  onChange={() => setRole(option.value)}
                  className="sr-only"
                />
                <Icon className={`size-5 ${selected ? 'text-brand' : 'text-ink-soft'}`} aria-hidden />
                <span className="mt-2 block text-sm font-semibold">{option.title}</span>
                <span className="mt-0.5 block text-xs leading-snug text-ink-soft">{option.description}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {GOOGLE_LOGIN_ENABLED && role === 'TENANT' && (
        <>
          <div className="mt-5">
            <GoogleButton onClick={loginWithGoogle} label="Đăng ký bằng Google" />
          </div>
          <OrDivider />
        </>
      )}

      <form onSubmit={handleSubmit} className={`space-y-4 ${role === 'LANDLORD' || !GOOGLE_LOGIN_ENABLED ? 'mt-5' : ''}`} noValidate>
        <FormError message={error} />
        <TextField
          label="Họ và tên"
          autoComplete="name"
          value={values.fullName}
          onChange={update('fullName')}
          error={fieldErrors.fullName}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={update('email')}
          error={fieldErrors.email}
        />
        <TextField
          label={role === 'LANDLORD' ? 'Số điện thoại' : 'Số điện thoại (không bắt buộc)'}
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          value={values.phone}
          onChange={update('phone')}
          error={fieldErrors.phone}
          hint={role === 'LANDLORD' ? 'Người thuê dùng số này để liên hệ xem phòng' : undefined}
        />
        <PasswordField
          label="Mật khẩu"
          autoComplete="new-password"
          value={values.password}
          onChange={update('password')}
          error={fieldErrors.password}
          hint="Ít nhất 8 ký tự, có cả chữ và số"
        />
        <button
          type="submit"
          disabled={submitting}
          className="h-11 w-full rounded-lg bg-brand text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
        >
          {submitting ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-soft">
        Đã có tài khoản?{' '}
        <Link
          href={next !== null ? `/dang-nhap?next=${encodeURIComponent(next)}` : '/dang-nhap'}
          className="font-medium text-brand hover:underline"
        >
          Đăng nhập
        </Link>
      </p>
    </>
  );
}
