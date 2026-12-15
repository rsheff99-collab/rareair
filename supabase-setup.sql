-- Rare Air database setup (Supabase). Matches what's live on the project.
-- Paste into Supabase > SQL Editor and click Run. Safe to run again.

-- =====================================================================
-- Shared game data (live rarity + online "Play a friend" rooms)
-- Each device has a private random key. The table stores only a hash of it,
-- so nobody can read or overwrite another player's record.
-- =====================================================================
create table if not exists public.docs (
  coll  text not null check (coll in ('plays','duel')),
  id    text not null,
  room  text,
  data  jsonb not null,
  t     timestamptz not null default now(),
  primary key (coll, id),
  constraint docs_size check (pg_column_size(data) < 200000),
  constraint duel_has_room check (coll <> 'duel' or room ~ '^[A-Z0-9]{4,8}$')
);
create index if not exists docs_room on public.docs (coll, room, t desc);
create index if not exists docs_recent on public.docs (coll, t desc);
alter table public.docs enable row level security;
revoke all on public.docs from anon, authenticated;

create or replace function public.put_doc(p_coll text, p_key uuid, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_coll not in ('plays','duel') then raise exception 'bad collection'; end if;
  insert into public.docs (coll, id, room, data, t)
  values (p_coll, encode(extensions.digest(p_key::text, 'sha256'), 'hex'),
          case when p_coll = 'duel' then upper(p_data->>'room') end, p_data, now())
  on conflict (coll, id) do update set data = excluded.data, room = excluded.room, t = now();
  -- tidy finished duel rooms after two days
  if p_coll = 'duel' and random() < 0.05 then
    delete from public.docs where coll = 'duel' and t < now() - interval '2 days';
  end if;
end $$;

create or replace function public.get_docs(p_coll text, p_key uuid default null, p_room text default null, p_limit int default 1000)
returns table (id text, data jsonb) language sql stable security definer set search_path = public as $$
  select case when p_key is not null and d.id = encode(extensions.digest(p_key::text, 'sha256'), 'hex')
              then p_key::text else d.id end,
         d.data
  from public.docs d
  where d.coll = p_coll
    and (p_coll <> 'duel' or (p_room is not null and d.room = upper(p_room)))
    and (p_room is null or d.room = upper(p_room))
  order by d.t desc
  limit least(greatest(p_limit, 1), 1000);
$$;

revoke all on function public.put_doc(text, uuid, jsonb) from public;
revoke all on function public.get_docs(text, uuid, text, int) from public;
grant execute on function public.put_doc(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.get_docs(text, uuid, text, int) to anon, authenticated;

-- =====================================================================
-- Accounts: usernames, synced stats, daily leaderboard
-- =====================================================================

-- Public usernames (one per account)
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text not null,
  created_at  timestamptz not null default now(),
  constraint username_format check (username ~ '^[A-Za-z0-9_]{3,20}$')
);
create unique index if not exists profiles_username_lower on public.profiles (lower(username));
alter table public.profiles enable row level security;
drop policy if exists "profiles readable" on public.profiles;
drop policy if exists "own profile insert" on public.profiles;
drop policy if exists "own profile update" on public.profiles;
create policy "profiles readable"  on public.profiles for select using (true);
create policy "own profile insert" on public.profiles for insert with check (auth.uid() = id);
create policy "own profile update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Each player's stats, private to them, so progress follows them across devices
create table if not exists public.player_stats (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  constraint stats_size check (pg_column_size(data) < 500000)
);
alter table public.player_stats enable row level security;
drop policy if exists "own stats" on public.player_stats;
create policy "own stats" on public.player_stats for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Daily game scores: first finished game of the day counts, no edits
create table if not exists public.daily_scores (
  user_id     uuid not null references auth.users(id) on delete cascade,
  day         date not null,
  score       int  not null check (score between 0 and 500),
  created_at  timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.daily_scores enable row level security;
drop policy if exists "own score insert" on public.daily_scores;
create policy "own score insert" on public.daily_scores for insert
  with check (auth.uid() = user_id and day between current_date - 1 and current_date + 1);
revoke update, delete on public.daily_scores from anon, authenticated;

-- Top scores for a day, with usernames (players without a username are left off)
create or replace function public.leaderboard(p_day date, p_limit int default 10)
returns table (rank bigint, username text, score int, is_me boolean)
language sql stable security definer set search_path = public
as $$
  with ranked as (
    select rank() over (order by s.score desc) as rank, p.username, s.score,
           (s.user_id = auth.uid()) as is_me, s.created_at
    from public.daily_scores s
    join public.profiles p on p.id = s.user_id
    where s.day = p_day
  )
  select rank, username, score, is_me from ranked
  where rank <= least(greatest(p_limit, 1), 100) or is_me
  order by rank, created_at;
$$;
grant execute on function public.leaderboard(date, int) to anon, authenticated;


-- ===== Unlimited purchases (written only by the stripe-webhook Edge Function) =====
create table if not exists public.entitlements (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  product text not null check (product in ('all','fb','bb','bk','soc')),
  stripe_session text unique,
  amount_cents int,
  livemode boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists entitlements_user on public.entitlements (user_id);
alter table public.entitlements enable row level security;
revoke all on public.entitlements from anon, authenticated;
grant select on public.entitlements to authenticated;
drop policy if exists "see own unlocks" on public.entitlements;
create policy "see own unlocks" on public.entitlements for select using (auth.uid() = user_id);
