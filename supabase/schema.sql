-- ============================================================================
-- Noel 3D — Couple Wishes & Private Christmas Rooms Schema (Run ONCE in Supabase SQL Editor)
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Private Couple Rooms (each couple gets a unique unguessable slug /c/[slug])
create table if not exists public.couple_rooms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  sender_name text not null check (char_length(sender_name) between 1 and 40),
  receiver_name text not null check (char_length(receiver_name) between 1 and 40),
  title text check (title is null or char_length(title) <= 80),
  passcode_hash text,
  unlock_at timestamptz,
  photo_urls jsonb not null default '[]'::jsonb,
  audio_url text,
  voice_url text,
  anniversary_date date,
  created_at timestamptz not null default now()
);

-- 2. Wishes (belongs either to a couple room via room_id, or public sky when is_public = true)
create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.couple_rooms(id) on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 40),
  recipient_name text check (recipient_name is null or char_length(recipient_name) <= 40),
  message text not null check (char_length(message) between 1 and 280),
  star_color text not null default 'gold'
    check (star_color in ('gold', 'red', 'rose', 'amber', 'emerald', 'ice', 'lavender', 'pearl')),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Indexes for fast lookups
create index if not exists idx_couple_rooms_slug
  on public.couple_rooms (slug);

create index if not exists idx_wishes_room_created
  on public.wishes (room_id, created_at desc);

create index if not exists idx_wishes_public_created
  on public.wishes (created_at desc)
  where is_public = true;

-- 4. Row Level Security (Locked down from direct client anon access;
--    Next.js server Route Handlers access safely via SUPABASE_SERVICE_ROLE_KEY)
alter table public.couple_rooms enable row level security;
alter table public.wishes enable row level security;

-- 5. Storage bucket for compressed couple photos displayed on the 3D tree
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'couple-photos',
  'couple-photos',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Allow browsers / Three.js WebGL to read uploaded couple photos by public URL
drop policy if exists "Public read couple photos" on storage.objects;
create policy "Public read couple photos"
  on storage.objects for select
  to public
  using (bucket_id = 'couple-photos');

-- 5b. Storage bucket for custom couple songs & voice recordings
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

drop policy if exists "Public read couple media" on storage.objects;
create policy "Public read couple media"
  on storage.objects for select
  to public
  using (bucket_id = 'couple-media');

-- 6. Persistent sliding-window rate-limit events (anti-spam across serverless instances)
create table if not exists public.rate_limit_events (
  id bigint generated always as identity primary key,
  bucket_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_rate_limit_bucket_created
  on public.rate_limit_events (bucket_key, created_at desc);

alter table public.rate_limit_events enable row level security;

