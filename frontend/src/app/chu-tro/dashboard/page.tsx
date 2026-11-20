import type { Metadata } from 'next';
import { LandlordDashboard } from '@/components/dashboard/LandlordDashboard';

export const metadata: Metadata = {
  title: 'Tổng quan - Chủ trọ - PLtro',
};

export default function LandlordDashboardPage() {
  return <LandlordDashboard />;
}
