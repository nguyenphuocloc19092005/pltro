import type { Metadata } from 'next';
import { CreateHouseView } from '@/components/landlord/CreateHouseView';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Thêm dãy trọ - PLtro' };

export default function NewHousePage() {
  return (
    <LandlordShell activeHref="/chu-tro/day-tro/moi">
      <CreateHouseView />
    </LandlordShell>
  );
}
