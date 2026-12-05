import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MessagesView } from '@/components/messages/MessagesView';

export const metadata: Metadata = { title: 'Tin nhắn - PLtro' };

type SearchParams = Promise<{ c?: string | string[] }>;

async function TenantMessagesLoader({ searchParams }: { searchParams: SearchParams }) {
  const { c } = await searchParams;
  const id = typeof c === 'string' ? Number(c) : Number.NaN;
  return (
    <MessagesView
      initialConversationId={Number.isInteger(id) && id > 0 ? id : null}
      basePath="/toi/tin-nhan"
      className="mx-auto h-[calc(100dvh-4rem)] max-w-6xl border-x border-line"
    />
  );
}

/** Suspense is required by Next 16 Cache Components because searchParams are request data. */
export default function TenantMessagesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="h-[calc(100dvh-4rem)] animate-pulse bg-surface" />}>
      <TenantMessagesLoader searchParams={searchParams} />
    </Suspense>
  );
}
