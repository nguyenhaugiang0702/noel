-- ============================================================================
-- Noel 3D — Incremental Migration (Run in Supabase SQL Editor on existing DB)
-- Adds: custom song URL, voice message URL, anniversary date & couple-media bucket
-- Note: Photo captions are stored inside existing couple_rooms.photo_urls (jsonb)
-- ============================================================================

-- 1. Add new optional columns to public.couple_rooms
alter table public.couple_rooms
  add column if not exists audio_url text,
  add column if not exists voice_url text,
  add column if not exists anniversary_date date;

-- 2. Storage bucket for custom couple songs (.mp3/.m4a) & voice recordings (.webm/.mp4/.ogg)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'couple-media',
  'couple-media',
  true,
  10485760,
  array[
    'audio/mpeg',
    'audio/mp3',
    'audio/mp4',
    'audio/x-m4a',
    'audio/m4a',
    'audio/aac',
    'audio/wav',
    'audio/x-wav',
    'audio/webm',
    'audio/ogg'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 3. Allow browsers to play uploaded couple audio & voice recordings by URL
drop policy if exists "Public read couple media" on storage.objects;
create policy "Public read couple media"
  on storage.objects for select
  to public
  using (bucket_id = 'couple-media');
