'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/tim-phong', label: 'Tìm phòng' },
  { href: '/toi/lich-xem', label: 'Lịch xem phòng' },
  { href: '/toi/hop-dong', label: 'Hợp đồng' },
  { href: '/toi/hoa-don', label: 'Hóa đơn' },
  { href: '/toi/su-co', label: 'Sự cố' },
];

export function TenantNav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto text-sm" aria-label="Tài khoản người thuê">
      {LINKS.map((link) => {
        const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            className={`shrink-0 rounded-full px-3 py-2 ${
              active ? 'bg-surface font-medium text-ink' : 'text-ink-soft hover:bg-surface hover:text-ink'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
