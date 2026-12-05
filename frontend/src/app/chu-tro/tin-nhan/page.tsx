import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LandlordShell } from '@/components/landlord/LandlordShell';
import { MessagesView } from '@/components/messages/MessagesView';

export const metadata: Metadata = { title: 'Tin nhắn - PLtro' };

type SearchParams = Promise<{ c?: string | string[] }>;

async function LandlordMessagesLoader({ searchParams }: { searchParams: SearchParams }) {
  const { c } = await searchParams;
  const id = typeof c === 'string' ? Number(c) : Number.NaN;
  return (
    <MessagesView
      initialConversationId={Number.isInteger(id) && id > 0 ? id : null}
      basePath="/chu-tro/tin-nhan"
      className="h-dvh"
    />
  );
}

export default function LandlordMessagesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <LandlordShell activeHref="/chu-tro/tin-nhan">
      <Suspense fallback={<div className="h-dvh animate-pulse bg-surface" />}>
        <LandlordMessagesLoader searchParams={searchParams} />
      </Suspense>
    </LandlordShell>
  );
}
