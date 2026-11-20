'use client';

import { LayoutGrid, ListChecks, type LucideIcon, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { SidebarUser } from '@/components/dashboard/SidebarUser';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { adminApi } from '@/lib/api/admin';

const NAV: Array<{ label: string; href: string; icon: LucideIcon; exact?: boolean }> = [
  { label: 'Tổng quan', href: '/quan-tri', icon: LayoutGrid, exact: true },
  { label: 'Duyệt tin đăng', href: '/quan-tri/tin-dang', icon: ListChecks },
  { label: 'Người dùng', href: '/quan-tri/nguoi-dung', icon: Users },
];

/** Pending listings count; refreshed when the route changes (after a review the number drops). */
function PendingBadge({ pathname }: { pathname: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    adminApi
      .overview()
      .then((overview) => setCount(overview.listings.pending))
      .catch(() => setCount(0));
  }, [pathname]);
  if (count === 0) return null;
  return (
    <span className="tabular rounded-full bg-amber px-1.5 text-xs font-semibold leading-5 text-ink" aria-label={`${count} tin chờ duyệt`}>
      {count}
    </span>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface/60 px-3 py-5 lg:flex">
        <div className="flex items-center justify-between pl-3">
          <Link href="/quan-tri" className="text-xl font-bold tracking-tight text-brand">
            PLtro
            <span className="ml-1.5 align-middle text-xs font-semibold text-ink-soft">Quản trị</span>
          </Link>
          <NotificationBell align="right" />
        </div>
        <nav className="mt-8 flex flex-col gap-0.5" aria-label="Quản trị hệ thống">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = item.exact === true ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  active ? 'bg-white font-semibold text-ink shadow-sm ring-1 ring-line' : 'text-ink-soft hover:bg-white hover:text-ink'
                }`}
              >
                <Icon className="size-4" aria-hidden />
                <span className="flex-1">{item.label}</span>
                {item.href === '/quan-tri/tin-dang' && <PendingBadge pathname={pathname} />}
              </Link>
            );
          })}
          <Link href="/tim-phong" className="mt-4 rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-white hover:text-ink">
            Xem trang tìm phòng
          </Link>
        </nav>
        <SidebarUser />
      </aside>

      <div className="min-w-0 flex-1 bg-white">
        {/* Small screens: the sidebar is hidden, so show the same links as tabs. */}
        <nav className="flex gap-1 overflow-x-auto border-b border-line px-4 py-2 lg:hidden" aria-label="Quản trị hệ thống">
          {NAV.map((item) => {
            const active = item.exact === true ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${active ? 'bg-surface font-medium' : 'text-ink-soft'}`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        {children}
      </div>
    </div>
  );
}
