import type { Metadata } from 'next';
import { ChatWidget } from '@/components/chat/ChatWidget';
import { RoomSearchView } from '@/components/search/RoomSearchView';
import { MOCK_ROOMS, REFERENCE_POINT } from '@/lib/mock/rooms';

export const metadata: Metadata = {
  title: 'Tìm phòng trọ - PLtro',
};

export default function RoomSearchPage() {
  return (
    <>
      <RoomSearchView mockRooms={MOCK_ROOMS} reference={REFERENCE_POINT} />
      <ChatWidget />
    </>
  );
}
