'use client';

import { Copy, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { IdentityPhoto } from '@/components/identity/IdentityPhoto';
import { ApiError } from '@/lib/api/client';
import { formatCitizenId, landlordIdentityApi, SIDE_LABEL, type TenantIdentity } from '@/lib/api/identity';

/** Contract page: the tenant's CCCD, for the paper contract and residence registration. */
export function TenantIdentityPanel({ contractId }: { contractId: number }) {
  const [identity, setIdentity] = useState<TenantIdentity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    landlordIdentityApi
      .forContract(contractId)
      .then(setIdentity)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được CCCD người thuê'));
  }, [contractId]);

  const copy = async (value: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="rounded-[var(--radius-card)] border border-line p-5">
      <h2 className="mb-1 font-semibold">Căn cước công dân người thuê</h2>
      <p className="mb-4 text-sm text-ink-soft">Dùng cho hợp đồng và đăng ký tạm trú. Không chia sẻ ra ngoài.</p>

      {error !== null && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      {identity === null && error === null && <div className="h-32 animate-pulse rounded-lg bg-surface" />}

      {identity !== null && identity.citizenId === null && (
        <p className="flex items-start gap-2 rounded-lg bg-amber/10 px-3 py-2 text-sm">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden />
          Người thuê chưa cập nhật CCCD.
        </p>
      )}

      {identity !== null && identity.citizenId !== null && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span className="tabular text-lg font-semibold tracking-wider">
              {revealed ? formatCitizenId(identity.citizenId) : `${identity.citizenId.slice(0, 4)} •••• ${identity.citizenId.slice(-4)}`}
            </span>
            <button
              type="button"
              onClick={() => setRevealed((value) => !value)}
              className="rounded-full border border-line px-3 py-1 text-xs font-medium hover:border-ink"
            >
              {revealed ? 'Ẩn' : 'Hiện số'}
            </button>
            {revealed && (
              <button
                type="button"
                onClick={() => void copy(identity.citizenId ?? '')}
                className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs font-medium hover:border-ink"
              >
                <Copy className="size-3.5" aria-hidden />
                {copied ? 'Đã chép' : 'Chép'}
              </button>
            )}
          </div>
          <div className="mt-4 grid max-w-md grid-cols-2 gap-3">
            {identity.hasFront && (
              <IdentityPhoto
                label={SIDE_LABEL.front}
                load={() => landlordIdentityApi.photo(contractId, 'front')}
                version={identity.updatedAt}
              />
            )}
            {identity.hasBack && (
              <IdentityPhoto
                label={SIDE_LABEL.back}
                load={() => landlordIdentityApi.photo(contractId, 'back')}
                version={identity.updatedAt}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}
