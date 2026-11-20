import type { Metadata } from 'next';
import { TenantInvoices } from '@/components/tenant/TenantInvoices';

export const metadata: Metadata = { title: 'Hóa đơn của tôi - PLtro' };

export default function TenantInvoicesPage() {
  return <TenantInvoices />;
}
