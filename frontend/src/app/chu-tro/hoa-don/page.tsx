import type { Metadata } from 'next';
import { InvoiceList } from '@/components/landlord/invoices/InvoiceList';
import { LandlordShell } from '@/components/landlord/LandlordShell';

export const metadata: Metadata = { title: 'Hóa đơn - PLtro' };

export default function InvoicesPage() {
  return (
    <LandlordShell activeHref="/chu-tro/hoa-don">
      <InvoiceList />
    </LandlordShell>
  );
}
