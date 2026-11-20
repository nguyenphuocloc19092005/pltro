import type { Metadata } from 'next';
import { TenantAppointments } from '@/components/tenant/TenantAppointments';

export const metadata: Metadata = { title: 'Lịch xem phòng - PLtro' };

export default function TenantAppointmentsPage() {
  return <TenantAppointments />;
}
