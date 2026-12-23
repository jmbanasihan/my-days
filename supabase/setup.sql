-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- One row per bullet. "period" is a day (2026-12-24), a month (2026-12) or a year (2026).
create table public.bullets (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  period text not null check (period ~ '^[0-9]{4}(-[0-9]{2}){0,2}$'),
  text text not null check (text <> ''),
  star boolean not null default false,
  pos bigint not null,
  primary key (user_id, id)
);

-- Signed-in people can reach only their own rows. Everyone else gets nothing.
alter table public.bullets enable row level security;

create policy "Own bullets only" on public.bullets
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.bullets from anon;
grant select, insert, update, delete on public.bullets to authenticated;
