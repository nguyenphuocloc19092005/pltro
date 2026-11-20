import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HouseDetail } from '@/components/landlord/HouseDetail';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Quản lý dãy trọ - PLtro' };

export default async function HouseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const houseId = Number(id);
  if (!Number.isInteger(houseId) || houseId <= 0) {
    notFound();
  }
  return (
    <LandlordShell activeHref="/chu-tro/day-tro">
      <HouseDetail houseId={houseId} />
    </LandlordShell>
  );
}
