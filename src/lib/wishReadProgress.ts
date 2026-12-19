const STORAGE_KEY = 'noel_wish_progress_v1';
const MAX_STORED_IDS = 120;

interface StoredProgress {
  readWishIds: string[];
  fireworksRooms: string[];
}

function readProgressStore(): StoredProgress {
  if (typeof window === 'undefined') {
    return { readWishIds: [], fireworksRooms: [] };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { readWishIds: [], fireworksRooms: [] };
    const parsed = JSON.parse(raw) as Partial<StoredProgress>;
    return {
      readWishIds: Array.isArray(parsed.readWishIds)
        ? parsed.readWishIds.filter((x): x is string => typeof x === 'string')
        : [],
      fireworksRooms: Array.isArray(parsed.fireworksRooms)
        ? parsed.fireworksRooms.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return { readWishIds: [], fireworksRooms: [] };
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
