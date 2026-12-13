-- Run this SQL in your Supabase project's SQL Editor to set up
-- the profiles and generation_history tables with per-user Row Level Security.

create extension if not exists pgcrypto;

-- 1. User Profiles Table
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Automatically create a profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute procedure public.handle_new_user();

-- 2. Generation History Table
create table if not exists public.generation_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('chat', 'research', 'architect', 'editorial')),
  option_label text,
  prompt text not null,
  title text not null,
  output_content text not null,
  output_json jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_generation_history_user_created
  on public.generation_history (user_id, created_at desc);

alter table public.generation_history enable row level security;

drop policy if exists "Users can view own generation history" on public.generation_history;
create policy "Users can view own generation history"
  on public.generation_history
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own generation history" on public.generation_history;
create policy "Users can insert own generation history"
  on public.generation_history
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own generation history" on public.generation_history;
create policy "Users can delete own generation history"
  on public.generation_history
  for delete
  to authenticated
  using (auth.uid() = user_id);
