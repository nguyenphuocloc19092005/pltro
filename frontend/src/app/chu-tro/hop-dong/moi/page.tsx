import type { Metadata } from 'next';
import { CreateContractForm } from '@/components/landlord/contracts/CreateContractForm';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Tạo hợp đồng - PLtro' };

// useSearchParams (?houseId=&roomId=) is covered by the Suspense boundary in app/chu-tro/layout.tsx.
export default function NewContractPage() {
  return (
    <LandlordShell activeHref="/chu-tro/hop-dong">
      <CreateContractForm />
    </LandlordShell>
  );
}
