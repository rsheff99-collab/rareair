-- Rare Air: shared answers for live rarity.
-- Paste this whole file into Supabase > SQL Editor > New query, then click Run.

create table if not exists public.plays (
  id  uuid primary key,
  a   jsonb not null default '{}'::jsonb,   -- prompt id -> answer key
  ds  jsonb,                                -- {d: 'YYYY-MM-DD', s: score} for the daily game
  t   timestamptz not null default now(),
  constraint a_is_object  check (jsonb_typeof(a) = 'object'),
  constraint a_size_limit check (pg_column_size(a) < 200000),
  constraint ds_shape     check (ds is null or (jsonb_typeof(ds->'d') = 'string' and jsonb_typeof(ds->'s') = 'number'))
);

-- Lock the table: visitors can only go through the two functions below.
alter table public.plays enable row level security;
revoke all on public.plays from anon, authenticated;

-- Save (or update) one player's answers. Player ids are random and never handed out,
-- so nobody can overwrite anyone else's row.
create or replace function public.save_play(pid uuid, pa jsonb, pds jsonb default null)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.plays (id, a, ds, t)
  values (pid, coalesce(pa, '{}'::jsonb), pds, now())
  on conflict (id) do update
    set a = excluded.a, ds = excluded.ds, t = now();
$$;

-- Everyone else's answers, newest first, without their ids.
create or replace function public.crowd_plays(pid uuid default null)
returns table (a jsonb, ds jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select p.a, p.ds
  from public.plays p
  where pid is null or p.id <> pid
  order by p.t desc
  limit 1000;
$$;

revoke all on function public.save_play(uuid, jsonb, jsonb) from public;
revoke all on function public.crowd_plays(uuid) from public;
grant execute on function public.save_play(uuid, jsonb, jsonb) to anon, authenticated;
grant execute on function public.crowd_plays(uuid) to anon, authenticated;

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

-- =====================================================================
-- Head-to-head matches: same five questions, live scores
-- =====================================================================
create table if not exists public.matches (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  seed        text not null,
  host        uuid not null references auth.users(id) on delete cascade,
  guest       uuid references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  constraint not_self check (guest is null or guest <> host)
);
create index if not exists matches_host on public.matches (host, created_at desc);
create index if not exists matches_guest on public.matches (guest, created_at desc);
alter table public.matches enable row level security;
drop policy if exists "players see match" on public.matches;
drop policy if exists "host creates match" on public.matches;
create policy "players see match" on public.matches for select using (auth.uid() in (host, guest));
create policy "host creates match" on public.matches for insert with check (auth.uid() = host and guest is null);

create table if not exists public.match_rounds (
  match_id    uuid not null references public.matches(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  round       int  not null check (round between 0 and 4),
  pts         int  not null check (pts in (0,10,25,40,60,80,100)),
  tier        int  not null check (tier between 0 and 6),
  answer      text check (char_length(answer) <= 80),
  created_at  timestamptz not null default now(),
  primary key (match_id, user_id, round)
);
alter table public.match_rounds enable row level security;
drop policy if exists "players see rounds" on public.match_rounds;
drop policy if exists "player adds own round" on public.match_rounds;
create policy "players see rounds" on public.match_rounds for select using (
  exists (select 1 from public.matches m where m.id = match_id and auth.uid() in (m.host, m.guest)));
create policy "player adds own round" on public.match_rounds for insert with check (
  auth.uid() = user_id and exists (select 1 from public.matches m where m.id = match_id and auth.uid() in (m.host, m.guest)));
revoke update, delete on public.match_rounds from anon, authenticated;

-- Look up a match by its code (anyone signed in with the link can see who's playing)
create or replace function public.match_info(p_code text)
returns table (id uuid, code text, seed text, host uuid, guest uuid, host_name text, guest_name text, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select m.id, m.code, m.seed, m.host, m.guest, hp.username, gp.username, m.created_at
  from public.matches m
  left join public.profiles hp on hp.id = m.host
  left join public.profiles gp on gp.id = m.guest
  where m.code = upper(p_code) and auth.uid() is not null;
$$;

-- Take the open seat in a match
create or replace function public.join_match(p_code text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare mid uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  update public.matches set guest = auth.uid()
   where code = upper(p_code) and guest is null and host <> auth.uid()
   returning id into mid;
  if mid is null then
    select id into mid from public.matches where code = upper(p_code) and auth.uid() in (host, guest);
  end if;
  if mid is null then raise exception 'match full or not found'; end if;
  return mid;
end;
$$;

-- Your recent matches with both scores
create or replace function public.my_matches(p_limit int default 8)
returns table (code text, created_at timestamptz, opp_name text, my_pts int, my_rounds int, opp_pts int, opp_rounds int)
language sql stable security definer set search_path = public
as $$
  select m.code, m.created_at,
         op.username,
         coalesce((select sum(r.pts) from public.match_rounds r where r.match_id = m.id and r.user_id = auth.uid()),0)::int,
         (select count(*) from public.match_rounds r where r.match_id = m.id and r.user_id = auth.uid())::int,
         coalesce((select sum(r.pts) from public.match_rounds r where r.match_id = m.id and r.user_id = case when m.host = auth.uid() then m.guest else m.host end),0)::int,
         (select count(*) from public.match_rounds r where r.match_id = m.id and r.user_id = case when m.host = auth.uid() then m.guest else m.host end)::int
  from public.matches m
  left join public.profiles op on op.id = case when m.host = auth.uid() then m.guest else m.host end
  where auth.uid() in (m.host, m.guest)
  order by m.created_at desc
  limit least(greatest(p_limit,1),30);
$$;

grant execute on function public.match_info(text) to authenticated;
grant execute on function public.join_match(text) to authenticated;
grant execute on function public.my_matches(int) to authenticated;

-- Live updates
do $$ begin
  begin alter publication supabase_realtime add table public.matches; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.match_rounds; exception when duplicate_object then null; end;
end $$;
