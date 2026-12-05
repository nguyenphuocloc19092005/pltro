'use client';

import { CreditCard } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { identityApi } from '@/lib/api/identity';

/** Tenant pages: nudge to add the CCCD before a landlord tries to create the contract. */
export function IdentityReminder({ className = '' }: { className?: string }) {
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    identityApi
      .status()
      .then((status) => setMissing(!status.complete))
      .catch(() => setMissing(false));
  }, []);

  if (!missing) return null;
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-amber bg-amber/10 px-4 py-3 text-sm ${className}`}>
      <CreditCard className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">
        <span className="font-medium">Bạn chưa cập nhật CCCD.</span> Chủ trọ cần số CCCD và ảnh 2 mặt để lập hợp đồng thuê.
      </p>
      <Link href="/tai-khoan#cccd" className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-white hover:bg-ink/90">
        Cập nhật ngay
      </Link>
    </div>
  );
}
