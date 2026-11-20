import type { Metadata } from 'next';
import { MeterClosing } from '@/components/landlord/billing/MeterClosing';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Chốt điện nước - PLtro' };

export default function MeterClosingPage() {
  return (
    <LandlordShell activeHref="/chu-tro/chot-so">
      <MeterClosing />
    </LandlordShell>
  );
}
