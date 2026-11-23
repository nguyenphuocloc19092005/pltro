import type { Metadata } from 'next';
import { TenantContracts } from '@/components/tenant/TenantContracts';

export const metadata: Metadata = { title: 'Hợp đồng của tôi - PLtro' };

export default function TenantContractsPage() {
  return <TenantContracts />;
}
