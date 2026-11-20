import type { Metadata } from 'next';
import { AppointmentList } from '@/components/landlord/appointments/AppointmentList';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Lịch xem phòng - PLtro' };

export default function LandlordAppointmentsPage() {
  return (
    <LandlordShell activeHref="/chu-tro/lich-xem">
      <AppointmentList />
    </LandlordShell>
  );
}
