import type { Metadata } from 'next';
import { TenantIncidents } from '@/components/tenant/TenantIncidents';

export const metadata: Metadata = { title: 'Sự cố - PLtro' };

export default function TenantIncidentsPage() {
  return <TenantIncidents />;
}
