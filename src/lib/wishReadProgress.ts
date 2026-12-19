const STORAGE_KEY = 'noel_wish_progress_v1';
const MAX_STORED_IDS = 120;

interface StoredProgress {
  readWishIds: string[];
  fireworksRooms: string[];
  completedTours: string[];
}

function readProgressStore(): StoredProgress {
  if (typeof window === 'undefined') {
    return { readWishIds: [], fireworksRooms: [], completedTours: [] };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { readWishIds: [], fireworksRooms: [], completedTours: [] };
    const parsed = JSON.parse(raw) as Partial<StoredProgress>;
    return {
      readWishIds: Array.isArray(parsed.readWishIds)
        ? parsed.readWishIds.filter((x): x is string => typeof x === 'string')
        : [],
      fireworksRooms: Array.isArray(parsed.fireworksRooms)
        ? parsed.fireworksRooms.filter((x): x is string => typeof x === 'string')
        : [],
      completedTours: Array.isArray(parsed.completedTours)
        ? parsed.completedTours.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return { readWishIds: [], fireworksRooms: [], completedTours: [] };
  }
}

function writeProgressStore(next: StoredProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        readWishIds: next.readWishIds.slice(-MAX_STORED_IDS),
        fireworksRooms: next.fireworksRooms.slice(-MAX_STORED_IDS),
        completedTours: next.completedTours.slice(-10),
      })
    );
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function hasReadWish(wishId: string): boolean {
  if (!wishId) return false;
  return readProgressStore().readWishIds.includes(wishId);
}

export function markWishRead(wishId: string): void {
  if (!wishId) return;
  const store = readProgressStore();
  if (store.readWishIds.includes(wishId)) return;
  store.readWishIds.push(wishId);
  writeProgressStore(store);
}

export function hasFiredFireworksForRoom(roomSlug: string): boolean {
  if (!roomSlug) return false;
  return readProgressStore().fireworksRooms.includes(roomSlug);
}

export function markFireworksFiredForRoom(roomSlug: string): void {
  if (!roomSlug) return;
  const store = readProgressStore();
  if (store.fireworksRooms.includes(roomSlug)) return;
  store.fireworksRooms.push(roomSlug);
  writeProgressStore(store);
}

export type TourScope = 'public' | 'couple' | 'wishForm' | 'coupleForm';

export function hasCompletedTour(scope: TourScope): boolean {
  return readProgressStore().completedTours.includes(scope);
}

export function markTourCompleted(scope: TourScope): void {
  const store = readProgressStore();
  if (store.completedTours.includes(scope)) return;
  store.completedTours.push(scope);
  writeProgressStore(store);
}
