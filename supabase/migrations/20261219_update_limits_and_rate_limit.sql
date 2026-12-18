-- ============================================================================
-- Incremental Migration: Expand text limits & add persistent rate_limit_events
-- Safe to run on an existing Supabase database where tables already exist.
-- ============================================================================

-- 1. Expand couple_rooms.title limit (80 -> 120 chars)
alter table public.couple_rooms
  drop constraint if exists couple_rooms_title_check;
alter table public.couple_rooms
  add constraint couple_rooms_title_check
  check (title is null or char_length(title) <= 120);

-- 2. Expand wishes.message limit (280 -> 2000 chars)
alter table public.wishes
  drop constraint if exists wishes_message_check;
alter table public.wishes
  add constraint wishes_message_check
  check (char_length(message) between 1 and 2000);
