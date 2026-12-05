import { apiFetch, apiFetchBlob } from './client';

export type IdentitySide = 'front' | 'back';

export interface IdentityStatus {
  complete: boolean;
  citizenIdMasked: string | null;
  hasFront: boolean;
  hasBack: boolean;
  updatedAt: string | null;
}

export interface TenantIdentity {
  tenantId: number;
  fullName: string;
  citizenId: string | null;
  hasFront: boolean;
  hasBack: boolean;
  updatedAt: string | null;
}

export const MAX_IDENTITY_PHOTO_BYTES = 5 * 1024 * 1024;
export const IDENTITY_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const SIDE_LABEL: Record<IdentitySide, string> = { front: 'Mặt trước', back: 'Mặt sau' };

/** "079204001234" -> "0792 0400 1234" for reading. */
export function formatCitizenId(value: string): string {
  return value.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export const identityApi = {
  status: () => apiFetch<IdentityStatus>('/api/tenant/identity'),
  update: (input: { citizenId?: string; front?: File; back?: File }) => {
    const form = new FormData();
    if (input.citizenId !== undefined) form.append('citizenId', input.citizenId);
    if (input.front !== undefined) form.append('front', input.front);
    if (input.back !== undefined) form.append('back', input.back);
    return apiFetch<IdentityStatus>('/api/tenant/identity', { method: 'PUT', formData: form });
  },
  photo: (side: IdentitySide) => apiFetchBlob(`/api/tenant/identity/images/${side}`),
};

export const landlordIdentityApi = {
  forContract: (contractId: number) => apiFetch<TenantIdentity>(`/api/landlord/contracts/${contractId}/tenant-identity`),
  photo: (contractId: number, side: IdentitySide) =>
    apiFetchBlob(`/api/landlord/contracts/${contractId}/tenant-identity/images/${side}`),
};
