'use client';

import Link from 'next/link';
import { UserMenu } from '@/components/auth/UserMenu';
import { TenantNav } from '@/components/tenant/TenantNav';
import { useAuth } from '@/lib/auth/AuthProvider';
import { homeForRole } from '@/lib/auth/redirects';

/** Header of /tai-khoan: tenants keep their usual nav, landlords and admins get a link back to their area. */
export function AccountHeader() {
  const { user } = useAuth();
  return (
    <header className="flex h-16 items-center gap-6 border-b border-line px-4 sm:px-6">
      <Link href="/tim-phong" className="text-xl font-bold tracking-tight text-brand">
        PLtro
      </Link>
      {user?.role === 'TENANT' ? (
        <TenantNav />
      ) : (
        user !== null && (
          <Link href={homeForRole(user.role)} className="text-sm text-ink-soft hover:text-ink">
            {user.role === 'ADMIN' ? 'Về trang quản trị' : 'Về trang quản lý'}
          </Link>
        )
      )}
      <div className="ml-auto">
        <UserMenu />
      </div>
    </header>
  );
}
