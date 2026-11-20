import type { Metadata } from 'next';
import { UserManagement } from '@/components/admin/UserManagement';

export const metadata: Metadata = { title: 'Người dùng - Quản trị - PLtro' };

export default function AdminUsersPage() {
  return <UserManagement />;
}
