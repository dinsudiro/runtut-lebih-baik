-- Pilih branch dan database yang sama dengan Auth dan Data API di Neon.
begin;

create table if not exists public.runtut_members (
  user_id text primary key,
  role text not null check (role in ('editor', 'viewer'))
);

create table if not exists public.runtut_workspace (
  id smallint primary key check (id = 1),
  revision integer not null default 0 check (revision >= 0),
  state jsonb not null check (
    jsonb_typeof(state) = 'object'
    and state ?& array['next','projects','priorities','problems','targets','roots','sources']
    and jsonb_typeof(state->'next') = 'number'
    and jsonb_typeof(state->'projects') = 'array'
    and jsonb_typeof(state->'priorities') = 'array'
    and jsonb_typeof(state->'problems') = 'array'
    and jsonb_typeof(state->'targets') = 'array'
    and jsonb_typeof(state->'roots') = 'array'
    and jsonb_typeof(state->'sources') = 'array'
    and octet_length(state::text) <= 1000000
  ),
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into public.runtut_workspace (id, state)
values (1, '{"next":1,"projects":[],"priorities":[],"problems":[],"targets":[],"roots":[],"sources":[]}')
on conflict (id) do nothing;

alter table public.runtut_members
  add column if not exists display_name text not null default '' check (char_length(display_name) <= 100),
  add column if not exists job_title text not null default '' check (char_length(job_title) <= 100),
  add column if not exists directorate text not null default '' check (char_length(directorate) <= 100);

alter table public.runtut_members enable row level security;
alter table public.runtut_workspace enable row level security;

revoke all on public.runtut_members, public.runtut_workspace from public, anonymous, authenticated;
grant usage on schema public to authenticated;
grant select on public.runtut_members, public.runtut_workspace to authenticated;
grant update (state) on public.runtut_workspace to authenticated;
grant update (display_name, job_title, directorate) on public.runtut_members to authenticated;

drop policy if exists runtut_members_self on public.runtut_members;
create policy runtut_members_self on public.runtut_members for select to authenticated
using (user_id = (select auth.user_id()));

drop policy if exists runtut_members_update_profile on public.runtut_members;
create policy runtut_members_update_profile on public.runtut_members for update to authenticated
using (user_id = (select auth.user_id()))
with check (user_id = (select auth.user_id()));

drop policy if exists runtut_workspace_read on public.runtut_workspace;
create policy runtut_workspace_read on public.runtut_workspace for select to authenticated
using (exists (select 1 from public.runtut_members where user_id = (select auth.user_id())));

drop policy if exists runtut_workspace_write on public.runtut_workspace;
create policy runtut_workspace_write on public.runtut_workspace for update to authenticated
using (exists (select 1 from public.runtut_members where user_id = (select auth.user_id()) and role = 'editor'))
with check (exists (select 1 from public.runtut_members where user_id = (select auth.user_id()) and role = 'editor'));

create schema if not exists runtut_private;
revoke all on schema runtut_private from public, anonymous, authenticated;

create or replace function runtut_private.set_revision()
returns trigger
language plpgsql
-- The Data API role cannot resolve the Neon-managed auth schema inside the trigger.
-- The owner only resolves the session identity and sets metadata on the row being updated.
security definer
set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  new.updated_by := auth.user_id();
  return new;
end;
$$;

revoke all on function runtut_private.set_revision() from public, anonymous, authenticated;
drop trigger if exists track_runtut_revision on public.runtut_workspace;
create trigger track_runtut_revision before update of state on public.runtut_workspace
for each row execute function runtut_private.set_revision();

commit;
