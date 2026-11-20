import type { ReactNode } from 'react';
import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';

interface LandlordShellProps {
  activeHref: string;
  children: ReactNode;
}

export function LandlordShell({ activeHref, children }: LandlordShellProps) {
  return (
    <div className="flex min-h-dvh">
      <DashboardSidebar activeHref={activeHref} />
      <main className="min-w-0 flex-1 bg-white">{children}</main>
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}

export function PageHeader({ title, description, actions, back }: PageHeaderProps) {
  return (
    <header className="border-b border-line px-5 py-5 sm:px-8">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {description !== undefined && <div className="mt-1 text-sm text-ink-soft">{description}</div>}
        </div>
        {actions !== undefined && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
