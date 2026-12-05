import type { Metadata } from 'next';
import { SavedRooms } from '@/components/tenant/SavedRooms';

export const metadata: Metadata = { title: 'Phòng đã lưu - PLtro' };

export default function SavedRoomsPage() {
  return <SavedRooms />;
}
