'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthProvider';

export function SidebarUser() {
  const { user, logout } = useAuth();
  const router = useRouter();
  if (user === null) {
    return null;
  }

  return (
    <div className="mt-auto flex items-center gap-3 rounded-lg px-3 py-2">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
        {user.fullName.trim().charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{user.fullName}</p>
        <p className="truncate text-xs text-ink-soft">{user.email}</p>
      </div>
      <button
        type="button"
        onClick={async () => {
          await logout();
          router.replace('/dang-nhap');
        }}
        className="rounded-md p-1.5 text-ink-faint hover:bg-white hover:text-ink"
        aria-label="Đăng xuất"
        title="Đăng xuất"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}

/** Greeting with the logged-in landlord's name (the dashboard figures are still mock data). */
export function GreetingName({ fallback }: { fallback: string }) {
  const { user } = useAuth();
  return <>{user?.fullName ?? fallback}</>;
}
