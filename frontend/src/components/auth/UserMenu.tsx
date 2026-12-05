'use client';

import {
  CalendarClock,
  FileText,
  Heart,
  LayoutGrid,
  LogOut,
  MessageCircle,
  Receipt,
  ShieldCheck,
  UserRound,
  Wrench,
} from 'lucide-react';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthProvider';

const ROLE_LABEL = { TENANT: 'Người thuê', LANDLORD: 'Chủ trọ', ADMIN: 'Quản trị viên' } as const;

/** Header area: login button for guests, avatar + dropdown for logged-in users. */
export function UserMenu() {
  const { status, user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (event: PointerEvent | KeyboardEvent): void => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  if (status === 'loading') {
    return <div className="h-10 w-28 animate-pulse rounded-full bg-surface" aria-hidden />;
  }

  if (user === null) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/dang-ky?next=/chu-tro/dashboard"
          className="hidden rounded-full px-4 py-2 text-sm font-medium text-ink-soft hover:bg-surface hover:text-ink md:block"
        >
          Dành cho chủ trọ
        </Link>
        <Link href="/dang-nhap" className="rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-ink">
          Đăng nhập
        </Link>
      </div>
    );
  }

  const initial = user.fullName.trim().charAt(0).toUpperCase();

  return (
    <div className="flex items-center gap-1">
    <NotificationBell align="left" />
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 hover:border-ink"
      >
        {user.avatarUrl !== null ? (
          // eslint-disable-next-line @next/next/no-img-element -- Google avatar URL
          <img src={user.avatarUrl} alt="" className="size-8 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <span className="flex size-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
            {initial}
          </span>
        )}
        <span className="hidden max-w-36 truncate text-sm font-medium sm:block">{user.fullName}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-[1400] w-64 rounded-2xl border border-line bg-white p-2 shadow-float">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{user.fullName}</p>
            <p className="truncate text-xs text-ink-soft">
              {user.email}, {ROLE_LABEL[user.role]}
            </p>
          </div>
          <div className="my-1 h-px bg-line" />
          {user.role === 'TENANT' && (
            <Link
              href="/toi/tin-nhan"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface"
            >
              <MessageCircle className="size-4 text-ink-soft" aria-hidden />
              Tin nhắn
            </Link>
          )}
          {user.role === 'TENANT' && (
            <Link
              href="/toi/da-luu"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface"
            >
              <Heart className="size-4 text-ink-soft" aria-hidden />
              Phòng đã lưu
            </Link>
          )}
          {user.role === 'TENANT' && (
            <Link
              href="/toi/lich-xem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface"
            >
              <CalendarClock className="size-4 text-ink-soft" aria-hidden />
              Lịch xem phòng
            </Link>
          )}
          {user.role === 'TENANT' && (
            <Link
              href="/toi/hop-dong"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface"
            >
              <FileText className="size-4 text-ink-soft" aria-hidden />
              Hợp đồng của tôi
            </Link>
          )}
          {user.role === 'TENANT' && (
            <Link
              href="/toi/hoa-don"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface"
            >
              <Receipt className="size-4 text-ink-soft" aria-hidden />
              Hóa đơn của tôi
            </Link>
          )}
          {user.role === 'TENANT' && (
            <Link
              href="/toi/su-co"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface"
            >
              <Wrench className="size-4 text-ink-soft" aria-hidden />
              Báo sự cố
            </Link>
          )}
          {user.role !== 'TENANT' && (
            <Link
              href="/chu-tro/dashboard"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface"
            >
              <LayoutGrid className="size-4 text-ink-soft" aria-hidden />
              Trang quản lý
            </Link>
          )}
          {user.role === 'ADMIN' && (
            <Link
              href="/quan-tri"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface"
            >
              <ShieldCheck className="size-4 text-ink-soft" aria-hidden />
              Trang quản trị
            </Link>
          )}
          <Link
            href="/tai-khoan"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface"
          >
            <UserRound className="size-4 text-ink-soft" aria-hidden />
            Tài khoản
          </Link>
          <div className="my-1 h-px bg-line" />
          <button
            type="button"
            onClick={async () => {
              setOpen(false);
              await logout();
              router.replace('/tim-phong');
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface"
          >
            <LogOut className="size-4 text-ink-soft" aria-hidden />
            Đăng xuất
          </button>
        </div>
      )}
    </div>
    </div>
  );
}
