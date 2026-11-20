import type { Metadata } from 'next';
import { ListingReview } from '@/components/admin/ListingReview';

export const metadata: Metadata = { title: 'Duyệt tin đăng - Quản trị - PLtro' };

export default function AdminListingsPage() {
  return <ListingReview />;
}
