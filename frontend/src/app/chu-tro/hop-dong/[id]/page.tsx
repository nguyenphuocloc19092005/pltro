import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContractDetail } from '@/components/landlord/contracts/ContractDetail';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Chi tiết hợp đồng - PLtro' };

export default async function ContractDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const contractId = Number(id);
  if (!Number.isInteger(contractId) || contractId <= 0) {
    notFound();
  }
  return (
    <LandlordShell activeHref="/chu-tro/hop-dong">
      <ContractDetail contractId={contractId} />
    </LandlordShell>
  );
}
