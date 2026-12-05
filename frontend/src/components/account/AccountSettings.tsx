'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { FormError, PasswordField, TextField } from '@/components/auth/form-fields';
import { accountApi, passwordProblem } from '@/lib/api/account';
import { ApiError, type UserRole } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/AuthProvider';
import { IdentitySection } from './IdentitySection';

const ROLE_LABEL: Record<UserRole, string> = { TENANT: 'Người thuê', LANDLORD: 'Chủ trọ', ADMIN: 'Quản trị' };

/** Shows +84xxxxxxxxx back as 0xxxxxxxxx, the way Vietnamese users type it. */
function displayPhone(phone: string | null): string {
  if (phone === null) return '';
  return phone.startsWith('+84') ? `0${phone.slice(3)}` : phone;
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id?: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 grid gap-6 border-b border-line py-8 last:border-b-0 md:grid-cols-[240px_1fr]">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-ink-soft">{description}</p>
      </div>
      <div className="max-w-md">{children}</div>
    </section>
  );
}

function ProfileForm() {
  const { user, updateUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(displayPhone(user?.phone ?? null));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (user === null) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (fullName.trim().length < 2) {
      setError('Họ tên cần ít nhất 2 ký tự.');
      return;
    }
    const compactPhone = phone.replace(/[\s.-]/g, '');
    if (compactPhone !== '' && !/^(0|\+84)(3|5|7|8|9)\d{8}$/.test(compactPhone)) {
      setError('Số điện thoại không hợp lệ (ví dụ 0912345678).');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await accountApi.updateProfile({
        fullName: fullName.trim(),
        phone: compactPhone === '' ? null : compactPhone,
      });
      updateUser(updated);
      setPhone(displayPhone(updated.phone));
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Lưu không thành công');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      {saved && <p className="rounded-lg bg-brand-soft px-3.5 py-2.5 text-sm text-brand">Đã lưu thông tin.</p>}
      <TextField label="Email" value={user.email} disabled hint="Email dùng để đăng nhập, không đổi được." />
      <TextField
        label="Họ và tên"
        autoComplete="name"
        maxLength={100}
        value={fullName}
        onChange={(event) => {
          setFullName(event.target.value);
          setSaved(false);
        }}
      />
      <TextField
        label="Số điện thoại"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        placeholder="0912345678"
        hint={
          user.role === 'LANDLORD'
            ? 'Người thuê thấy số này sau khi bạn xác nhận lịch xem phòng.'
            : 'Chủ trọ dùng số này để liên hệ khi bạn đặt lịch hoặc báo sự cố.'
        }
        value={phone}
        onChange={(event) => {
          setPhone(event.target.value);
          setSaved(false);
        }}
      />
      <button
        type="submit"
        disabled={submitting}
        className="h-11 rounded-lg bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
      >
        {submitting ? 'Đang lưu…' : 'Lưu thay đổi'}
      </button>
    </form>
  );
}

function PasswordForm() {
  const router = useRouter();
  const { clearSession } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const problem = passwordProblem(next);
    if (problem !== null) {
      setError(problem);
      return;
    }
    if (next !== confirm) {
      setError('Hai mật khẩu mới chưa khớp.');
      return;
    }
    if (next === current) {
      setError('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await accountApi.changePassword(current, next);
      // The server revoked every session, including this one.
      clearSession();
      router.replace('/dang-nhap?changed=1');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Đổi mật khẩu không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <PasswordField
        label="Mật khẩu hiện tại"
        autoComplete="current-password"
        value={current}
        onChange={(event) => setCurrent(event.target.value)}
      />
      <PasswordField
        label="Mật khẩu mới"
        autoComplete="new-password"
        hint="Ít nhất 8 ký tự, có cả chữ và số"
        value={next}
        onChange={(event) => setNext(event.target.value)}
      />
      <PasswordField
        label="Nhập lại mật khẩu mới"
        autoComplete="new-password"
        value={confirm}
        onChange={(event) => setConfirm(event.target.value)}
      />
      <button
        type="submit"
        disabled={submitting || current === '' || next === '' || confirm === ''}
        className="h-11 rounded-lg bg-ink px-6 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40"
      >
        {submitting ? 'Đang đổi…' : 'Đổi mật khẩu'}
      </button>
      <p className="text-xs text-ink-faint">
        Đăng nhập bằng Google và chưa có mật khẩu? Đăng xuất rồi dùng "Quên mật khẩu" ở trang đăng nhập để tạo mật khẩu.
      </p>
    </form>
  );
}

function SessionsPanel() {
  const router = useRouter();
  const { clearSession } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logoutAll = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await accountApi.logoutAll();
      clearSession();
      router.replace('/dang-nhap');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Thao tác không thành công');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <FormError message={error} />
      <p className="text-sm text-ink-soft">
        Dùng khi bạn quên đăng xuất trên máy tính khác hoặc nghi tài khoản bị người khác dùng.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void logoutAll()}
        className="h-11 rounded-lg border border-line px-6 text-sm font-semibold hover:border-danger hover:text-danger disabled:opacity-50"
      >
        {busy ? 'Đang đăng xuất…' : 'Đăng xuất khỏi mọi thiết bị'}
      </button>
    </div>
  );
}

export function AccountSettings() {
  const { user } = useAuth();
  if (user === null) return null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Tài khoản</h1>
      <p className="mt-1 text-sm text-ink-soft">
        {user.email}, {ROLE_LABEL[user.role].toLowerCase()}
      </p>
      <Section title="Thông tin cá nhân" description="Họ tên và số điện thoại hiển thị trong hợp đồng, hóa đơn và lịch hẹn.">
        <ProfileForm />
      </Section>
      {user.role === 'TENANT' && (
        <Section
          id="cccd"
          title="Căn cước công dân"
          description="Bắt buộc trước khi ký hợp đồng thuê. Chủ trọ dùng để làm hợp đồng và đăng ký tạm trú."
        >
          <IdentitySection />
        </Section>
      )}
      <Section title="Mật khẩu" description="Đổi xong, mọi thiết bị sẽ phải đăng nhập lại.">
        <PasswordForm />
      </Section>
      <Section title="Phiên đăng nhập" description="Kết thúc mọi phiên đăng nhập của tài khoản này.">
        <SessionsPanel />
      </Section>
    </div>
  );
}
