import type { Metadata } from 'next';
import { IncidentList } from '@/components/landlord/incidents/IncidentList';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Sự cố - PLtro' };

export default function LandlordIncidentsPage() {
  return (
    <LandlordShell activeHref="/chu-tro/su-co">
      <IncidentList />
    </LandlordShell>
  );
}
