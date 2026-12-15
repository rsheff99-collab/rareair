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
