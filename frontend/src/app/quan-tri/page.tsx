import type { Metadata } from 'next';
import { AdminOverviewView } from '@/components/admin/AdminOverviewView';

export const metadata: Metadata = { title: 'Quản trị - PLtro' };

export default function AdminHomePage() {
  return <AdminOverviewView />;
}
