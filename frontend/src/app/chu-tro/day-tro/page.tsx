import type { Metadata } from 'next';
import { HouseList } from '@/components/landlord/HouseList';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Dãy trọ & phòng - PLtro' };

export default function HousesPage() {
  return (
    <LandlordShell activeHref="/chu-tro/day-tro">
      <HouseList />
    </LandlordShell>
  );
}
