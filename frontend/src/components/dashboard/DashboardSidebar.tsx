import {
  Building2,
  CalendarClock,
  FileText,
  Gauge,
  LayoutGrid,
  type LucideIcon,
  MessageCircle,
  Receipt,
  Star,
  Wrench,
} from 'lucide-react';
import Link from 'next/link';
import { UnreadMessagesBadge } from '@/components/messages/UnreadMessagesBadge';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { OpenIncidentsBadge } from './OpenIncidentsBadge';
import { SidebarUser } from './SidebarUser';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Client component that renders its own live count. */
  liveBadge?: 'incidents' | 'messages';
}

interface DashboardSidebarProps {
  activeHref: string;
  /** Kept for the dashboard page; the badge now loads its own live count. */
  openIncidents?: number;
}

export function DashboardSidebar({ activeHref }: DashboardSidebarProps) {
  const items: NavItem[] = [
    { label: 'Tổng quan', href: '/chu-tro/dashboard', icon: LayoutGrid },
    { label: 'Dãy trọ & phòng', href: '/chu-tro/day-tro', icon: Building2 },
    { label: 'Hợp đồng', href: '/chu-tro/hop-dong', icon: FileText },
    { label: 'Chốt điện nước', href: '/chu-tro/chot-so', icon: Gauge },
    { label: 'Hóa đơn', href: '/chu-tro/hoa-don', icon: Receipt },
    { label: 'Sự cố', href: '/chu-tro/su-co', icon: Wrench, liveBadge: 'incidents' },
    { label: 'Lịch xem phòng', href: '/chu-tro/lich-xem', icon: CalendarClock },
    { label: 'Tin nhắn', href: '/chu-tro/tin-nhan', icon: MessageCircle, liveBadge: 'messages' },
    { label: 'Đánh giá', href: '/chu-tro/danh-gia', icon: Star },
  ];

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface/60 px-3 py-5 lg:flex">
      <div className="flex items-center justify-between pl-3">
        <Link href="/tim-phong" className="text-xl font-bold tracking-tight text-brand">
          PLtro
        </Link>
        <NotificationBell align="right" />
      </div>
      <nav className="mt-8 flex flex-col gap-0.5" aria-label="Quản lý nhà trọ">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeHref === item.href || activeHref.startsWith(`${item.href}/`);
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
              {item.liveBadge === 'incidents' && <OpenIncidentsBadge />}
              {item.liveBadge === 'messages' && <UnreadMessagesBadge />}
            </Link>
          );
        })}
      </nav>
      <SidebarUser />
    </aside>
  );
}
