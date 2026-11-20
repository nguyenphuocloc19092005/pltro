import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { RoomDetailView } from '@/components/room/RoomDetailView';

export const metadata: Metadata = { title: 'Chi tiết phòng - PLtro' };

async function RoomDetailLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const roomId = Number(id);
  if (!Number.isInteger(roomId) || roomId <= 0) {
    notFound();
  }
  return <RoomDetailView roomId={roomId} />;
}

/** Suspense is required by Next 16 Cache Components because the params are request data. */
export default function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-dvh animate-pulse bg-surface" />}>
      <RoomDetailLoader params={params} />
    </Suspense>
  );
}
