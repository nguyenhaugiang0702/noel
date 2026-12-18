import type { SupabaseClient } from '@supabase/supabase-js';
import { parsePhotoUrls } from './roomDb';

const COUPLE_PHOTOS_BUCKET = 'couple-photos';
const PUBLIC_STORAGE_MARKER = `/storage/v1/object/public/${COUPLE_PHOTOS_BUCKET}/`;

export function extractCouplePhotoPaths(photoUrlsRaw: unknown): string[] {
  const photos = parsePhotoUrls(photoUrlsRaw);
  const paths: string[] = [];

  for (const item of photos) {
    const idx = item.url.indexOf(PUBLIC_STORAGE_MARKER);
    if (idx === -1) continue;
    const rawPath = item.url.slice(idx + PUBLIC_STORAGE_MARKER.length).split('?')[0];
    if (!rawPath) continue;
    try {
      paths.push(decodeURIComponent(rawPath));
    } catch {
      paths.push(rawPath);
    }
  }

  return paths;
}

export async function removeCouplePhotosFromStorage(
  supabase: SupabaseClient,
  paths: string[]
): Promise<void> {
  const uniquePaths = Array.from(new Set(paths.filter(Boolean)));
  if (uniquePaths.length === 0) return;

  const CHUNK_SIZE = 100;
  for (let i = 0; i < uniquePaths.length; i += CHUNK_SIZE) {
    const batch = uniquePaths.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase.storage
      .from(COUPLE_PHOTOS_BUCKET)
      .remove(batch);
    if (error) {
      console.warn('[adminCleanup] storage photo removal warning:', error.message);
    }
  }
}

/**
 * Deletes any couple_rooms in candidateRoomIds that no longer have any wishes,
 * cleaning up their uploaded photos in Supabase Storage as well.
 */
export async function cleanupOrphanedCoupleRooms(
  supabase: SupabaseClient,
  candidateRoomIds: string[]
): Promise<number> {
  const uniqueRoomIds = Array.from(new Set(candidateRoomIds.filter(Boolean)));
  if (uniqueRoomIds.length === 0) return 0;

  const occupiedRoomIds = new Set<string>();
  const CHUNK_SIZE = 100;

  for (let i = 0; i < uniqueRoomIds.length; i += CHUNK_SIZE) {
    const batch = uniqueRoomIds.slice(i, i + CHUNK_SIZE);
    const { data: remaining } = await supabase
      .from('wishes')
      .select('room_id')
      .in('room_id', batch);

    if (Array.isArray(remaining)) {
      for (const row of remaining as Array<{ room_id: string | null }>) {
        if (row.room_id) occupiedRoomIds.add(row.room_id);
      }
    }
  }

  const emptyRoomIds = uniqueRoomIds.filter((id) => !occupiedRoomIds.has(id));
  if (emptyRoomIds.length === 0) return 0;

  const photoPaths: string[] = [];
  for (let i = 0; i < emptyRoomIds.length; i += CHUNK_SIZE) {
    const batch = emptyRoomIds.slice(i, i + CHUNK_SIZE);
    const { data: rooms } = await supabase
      .from('couple_rooms')
      .select('id, photo_urls')
      .in('id', batch);

    if (Array.isArray(rooms)) {
      for (const r of rooms as Array<{ id: string; photo_urls: unknown }>) {
        photoPaths.push(...extractCouplePhotoPaths(r.photo_urls));
      }
    }
  }

  await removeCouplePhotosFromStorage(supabase, photoPaths);

  let deletedRooms = 0;
  for (let i = 0; i < emptyRoomIds.length; i += CHUNK_SIZE) {
    const batch = emptyRoomIds.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase
      .from('couple_rooms')
      .delete()
      .in('id', batch);
    if (error) {
      console.error('[adminCleanup] delete empty couple_rooms failed:', error.message);
    } else {
      deletedRooms += batch.length;
    }
  }

  return deletedRooms;
}

/**
 * Deletes ALL couple_rooms, their Storage photos, and all non-public couple wishes.
 */
export async function deleteAllCoupleRoomsAndWishes(
  supabase: SupabaseClient
): Promise<{ deletedRooms: number; error?: string }> {
  const { data: rooms, error: fetchErr } = await supabase
    .from('couple_rooms')
    .select('id, photo_urls');

  if (fetchErr) {
    return { deletedRooms: 0, error: fetchErr.message };
  }

  const roomRows = (rooms ?? []) as Array<{ id: string; photo_urls: unknown }>;
  const allPhotoPaths: string[] = [];
  for (const r of roomRows) {
    allPhotoPaths.push(...extractCouplePhotoPaths(r.photo_urls));
  }

  await removeCouplePhotosFromStorage(supabase, allPhotoPaths);

  // Delete all couple_rooms (ON DELETE CASCADE removes all linked couple wishes)
  if (roomRows.length > 0) {
    const { error: delRoomsErr } = await supabase
      .from('couple_rooms')
      .delete()
      .not('id', 'is', null);

    if (delRoomsErr) {
      return { deletedRooms: 0, error: delRoomsErr.message };
    }
  }

  // Also remove any non-public wishes without a room_id (defensive cleanup)
  const { error: delCoupleWishesErr } = await supabase
    .from('wishes')
    .delete()
    .eq('is_public', false);

  if (delCoupleWishesErr) {
    return { deletedRooms: roomRows.length, error: delCoupleWishesErr.message };
  }

  return { deletedRooms: roomRows.length };
}
