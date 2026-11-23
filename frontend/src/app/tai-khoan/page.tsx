import type { Metadata } from 'next';
import { AccountSettings } from '@/components/account/AccountSettings';

export const metadata: Metadata = { title: 'Tài khoản - PLtro' };

export default function AccountPage() {
  return <AccountSettings />;
}
