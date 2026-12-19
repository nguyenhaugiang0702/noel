import type { SupabaseClient } from '@supabase/supabase-js';
import { parsePhotoUrls } from './roomDb';

const COUPLE_PHOTOS_BUCKET = 'couple-photos';
const COUPLE_MEDIA_BUCKET = 'couple-media';
const PUBLIC_PHOTOS_MARKER = `/storage/v1/object/public/${COUPLE_PHOTOS_BUCKET}/`;
const PUBLIC_MEDIA_MARKER = `/storage/v1/object/public/${COUPLE_MEDIA_BUCKET}/`;

function extractPathByMarker(url: string, marker: string): string | null {
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + marker.length).split('?')[0];
  if (!rawPath) return null;
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}

export function extractCouplePhotoPaths(photoUrlsRaw: unknown): string[] {
  const photos = parsePhotoUrls(photoUrlsRaw);
  const paths: string[] = [];

  for (const item of photos) {
    const path = extractPathByMarker(item.url, PUBLIC_PHOTOS_MARKER);
    if (path) paths.push(path);
  }

  return paths;
}

export function extractCoupleMediaPaths(
  audioUrl: unknown,
  voiceUrl: unknown
): string[] {
  const paths: string[] = [];
  if (typeof audioUrl === 'string') {
    const p = extractPathByMarker(audioUrl, PUBLIC_MEDIA_MARKER);
    if (p) paths.push(p);
  }
  if (typeof voiceUrl === 'string') {
    const p = extractPathByMarker(voiceUrl, PUBLIC_MEDIA_MARKER);
    if (p) paths.push(p);
  }
  return paths;
}

async function removeStoragePaths(
  supabase: SupabaseClient,
  bucket: string,
  paths: string[]
): Promise<void> {
  const uniquePaths = Array.from(new Set(paths.filter(Boolean)));
  if (uniquePaths.length === 0) return;

  const CHUNK_SIZE = 100;
  for (let i = 0; i < uniquePaths.length; i += CHUNK_SIZE) {
    const batch = uniquePaths.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase.storage.from(bucket).remove(batch);
    if (error) {
      console.warn(
        `[adminCleanup] storage removal warning (${bucket}):`,
        error.message
      );
    }
  }
}

export async function removeCouplePhotosFromStorage(
  supabase: SupabaseClient,
  paths: string[]
): Promise<void> {
  await removeStoragePaths(supabase, COUPLE_PHOTOS_BUCKET, paths);
}

/**
 * Deletes any couple_rooms in candidateRoomIds that no longer have any wishes,
 * cleaning up their uploaded photos and audio/voice media in Supabase Storage.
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
  const mediaPaths: string[] = [];
  for (let i = 0; i < emptyRoomIds.length; i += CHUNK_SIZE) {
    const batch = emptyRoomIds.slice(i, i + CHUNK_SIZE);
    const { data: rooms } = await supabase
      .from('couple_rooms')
      .select('*')
      .in('id', batch);

    if (Array.isArray(rooms)) {
      for (const r of rooms as Array<{
        id: string;
        photo_urls: unknown;
        audio_url?: unknown;
        voice_url?: unknown;
      }>) {
        photoPaths.push(...extractCouplePhotoPaths(r.photo_urls));
        mediaPaths.push(...extractCoupleMediaPaths(r.audio_url, r.voice_url));
      }
    }
  }

  await Promise.all([
    removeStoragePaths(supabase, COUPLE_PHOTOS_BUCKET, photoPaths),
    removeStoragePaths(supabase, COUPLE_MEDIA_BUCKET, mediaPaths),
  ]);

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
 * Deletes ALL couple_rooms, their Storage photos/media, and all non-public couple wishes.
 */
export async function deleteAllCoupleRoomsAndWishes(
  supabase: SupabaseClient
): Promise<{ deletedRooms: number; error?: string }> {
  const { data: rooms, error: fetchErr } = await supabase
    .from('couple_rooms')
    .select('*');

  if (fetchErr) {
    return { deletedRooms: 0, error: fetchErr.message };
  }

  const roomRows = (rooms ?? []) as Array<{
    id: string;
    photo_urls: unknown;
    audio_url?: unknown;
    voice_url?: unknown;
  }>;
  const allPhotoPaths: string[] = [];
  const allMediaPaths: string[] = [];
  for (const r of roomRows) {
    allPhotoPaths.push(...extractCouplePhotoPaths(r.photo_urls));
    allMediaPaths.push(...extractCoupleMediaPaths(r.audio_url, r.voice_url));
  }

  await Promise.all([
    removeStoragePaths(supabase, COUPLE_PHOTOS_BUCKET, allPhotoPaths),
    removeStoragePaths(supabase, COUPLE_MEDIA_BUCKET, allMediaPaths),
  ]);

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
