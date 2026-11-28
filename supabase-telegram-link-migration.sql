-- ORBITUM: secure one-time Telegram account linking
-- Run once in Supabase SQL Editor before deploying the application changes.
alter table public.profiles
  add column if not exists tg_link_token_hash text,
  add column if not exists tg_link_expires_at timestamptz;

create index if not exists profiles_tg_link_token_hash_idx
  on public.profiles (tg_link_token_hash)
  where tg_link_token_hash is not null;
