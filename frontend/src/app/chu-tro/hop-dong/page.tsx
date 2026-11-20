import type { Metadata } from 'next';
import { ContractList } from '@/components/landlord/contracts/ContractList';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Hợp đồng - PLtro' };

export default function ContractsPage() {
  return (
    <LandlordShell activeHref="/chu-tro/hop-dong">
      <ContractList />
    </LandlordShell>
  );
}
