'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { favoritesApi } from './api/favorites';
import { useAuth } from './auth/AuthProvider';

/**
 * Saved room ids shared by every heart button on the page: loaded once per tenant session,
 * updated optimistically and rolled back if the API call fails.
 */
let favoriteIds: ReadonlySet<number> = new Set();
let loadedForUser: number | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function setIds(next: ReadonlySet<number>): void {
  favoriteIds = next;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const EMPTY: ReadonlySet<number> = new Set();

function ensureLoaded(userId: number): void {
  if (loadedForUser === userId || loading !== null) {
    return;
  }
  loading = favoritesApi
    .ids()
    .then((ids) => {
      loadedForUser = userId;
      setIds(new Set(ids));
    })
    .catch(() => {
      // Leave the hearts empty; the next mount retries.
    })
    .finally(() => {
      loading = null;
    });
}

export interface FavoritesState {
  /** Only tenants can save rooms; guests are sent to the login page. */
  enabled: boolean;
  isGuest: boolean;
  isSaved: (roomId: number) => boolean;
  toggle: (roomId: number) => Promise<void>;
}

export function useFavorites(): FavoritesState {
  const { user, status } = useAuth();
  const ids = useSyncExternalStore(subscribe, () => favoriteIds, () => EMPTY);
  const isTenant = user?.role === 'TENANT';

  useEffect(() => {
    if (user === null) {
      loadedForUser = null;
      if (favoriteIds.size > 0) setIds(new Set());
      return;
    }
    if (user.role === 'TENANT') {
      ensureLoaded(user.id);
    }
  }, [user]);

  const toggle = async (roomId: number): Promise<void> => {
    if (!isTenant) {
      return;
    }
    const wasSaved = favoriteIds.has(roomId);
    const next = new Set(favoriteIds);
    if (wasSaved) next.delete(roomId);
    else next.add(roomId);
    setIds(next);
    try {
      await (wasSaved ? favoritesApi.remove(roomId) : favoritesApi.add(roomId));
    } catch (error) {
      const rollback = new Set(favoriteIds);
      if (wasSaved) rollback.add(roomId);
      else rollback.delete(roomId);
      setIds(rollback);
      throw error;
    }
  };

  return {
    enabled: isTenant,
    isGuest: status !== 'loading' && user === null,
    isSaved: (roomId: number) => isTenant && ids.has(roomId),
    toggle,
  };
}
