-- Apply after setup.sql. Legacy tables stay intact until a deliberate cutover.
begin;

create table public.runtut_organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  access_code text not null unique check (access_code ~ '^[0-9]{6}$'),
  pic_name text not null check (char_length(btrim(pic_name)) between 1 and 100),
  pic_email text not null check (char_length(pic_email) between 3 and 254),
  pic_id text,
  address text not null default '' check (char_length(address) <= 500),
  phone text not null default '' check (char_length(phone) <= 50),
  logo text not null default '' check (char_length(logo) <= 180000 and
    (logo = '' or logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'))
);

create table public.runtut_org_members (
  organization_id uuid not null references public.runtut_organizations(id),
  user_id text not null,
  role text not null default 'viewer' check (role in ('editor','viewer')),
  display_name text not null default '' check (char_length(display_name) <= 100),
  job_title text not null default '' check (char_length(job_title) <= 100),
  directorate text not null default '' check (char_length(directorate) <= 100),
  primary key (organization_id, user_id)
);

create table public.runtut_org_workspace (
  organization_id uuid primary key references public.runtut_organizations(id),
  revision integer not null default 0 check (revision >= 0),
  state jsonb not null default '{"next":1,"projects":[],"priorities":[],"problems":[],"targets":[],"roots":[],"sources":[]}'
    check (octet_length(state::text) <= 1000000 and jsonb_typeof(state) = 'object'
      and state ?& array['next','projects','priorities','problems','targets','roots','sources']
      and jsonb_typeof(state->'next') = 'number'
      and jsonb_typeof(state->'projects') = 'array' and jsonb_typeof(state->'priorities') = 'array'
      and jsonb_typeof(state->'problems') = 'array' and jsonb_typeof(state->'targets') = 'array'
      and jsonb_typeof(state->'roots') = 'array' and jsonb_typeof(state->'sources') = 'array'),
  updated_at timestamptz not null default now(),
  updated_by text
);
create trigger runtut_org_workspace_revision before update of state on public.runtut_org_workspace
for each row execute function runtut_private.set_revision();

create table runtut_private.superadmin (
  singleton boolean primary key check (singleton),
  user_id text not null
);
create table runtut_private.org_code_attempts (
  user_id text primary key,
  window_start timestamptz not null,
  attempts integer not null
);

alter table public.runtut_organizations enable row level security;
alter table public.runtut_org_members enable row level security;
alter table public.runtut_org_workspace enable row level security;

revoke all on public.runtut_organizations, public.runtut_org_members, public.runtut_org_workspace from public, anonymous, authenticated;
grant select on public.runtut_org_members, public.runtut_org_workspace to authenticated;
grant update (display_name, job_title, directorate) on public.runtut_org_members to authenticated;
grant update (state) on public.runtut_org_workspace to authenticated;

create policy own_org_membership on public.runtut_org_members for select to authenticated
using (user_id = (select auth.user_id()));
create policy own_org_profile on public.runtut_org_members for update to authenticated
using (user_id = (select auth.user_id())) with check (user_id = (select auth.user_id()));
create policy org_workspace_read on public.runtut_org_workspace for select to authenticated
using (exists (select 1 from public.runtut_org_members m
  where m.organization_id = runtut_org_workspace.organization_id and m.user_id = (select auth.user_id())));
create policy org_workspace_write on public.runtut_org_workspace for update to authenticated
using (exists (select 1 from public.runtut_org_members m where m.organization_id = runtut_org_workspace.organization_id
  and m.user_id = (select auth.user_id()) and m.role = 'editor'))
with check (exists (select 1 from public.runtut_org_members m where m.organization_id = runtut_org_workspace.organization_id
  and m.user_id = (select auth.user_id()) and m.role = 'editor'));

create function public.runtut_org_session(org uuid)
returns jsonb language plpgsql security definer stable set search_path = '' as $$
declare uid text := auth.user_id();
declare admin boolean;
declare result jsonb;
begin
  if uid is null then return '{}'::jsonb; end if;
  select exists(select 1 from runtut_private.superadmin where user_id = uid) into admin;
  select jsonb_build_object('id', o.id, 'name', o.name, 'role', m.role, 'pic', o.pic_id is not distinct from uid)
  into result from public.runtut_organizations o
  join public.runtut_org_members m on m.organization_id = o.id and m.user_id = uid
  where o.id = org;
  return jsonb_build_object('superadmin', admin, 'organization', result);
end $$;

create function public.runtut_org_enter(code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid text := auth.user_id();
declare email text;
declare attempts_now integer;
declare organization public.runtut_organizations;
begin
  if uid is null or code is null or code !~ '^[0-9]{6}$' then return '{"error":"code"}'::jsonb; end if;
  select lower(u.email) into email from neon_auth."user" u
    where u.id::text = uid and u."emailVerified" is true;
  if email is null then return '{"error":"verify"}'::jsonb; end if;
  insert into runtut_private.org_code_attempts as a values (uid, now(), 1)
  on conflict (user_id) do update set
    attempts = case when a.window_start < now() - interval '15 minutes' then 1 else least(a.attempts + 1, 9) end,
    window_start = case when a.window_start < now() - interval '15 minutes' then now() else a.window_start end
  returning attempts into attempts_now;
  if attempts_now > 8 then return '{"error":"rate"}'::jsonb; end if;
  select * into organization from public.runtut_organizations where access_code = code for update;
  if not found then return '{"error":"code"}'::jsonb; end if;
  if organization.pic_id is null and organization.pic_email = email then
    update public.runtut_organizations set pic_id = uid where id = organization.id;
    organization.pic_id := uid;
  end if;
  insert into public.runtut_org_members (organization_id, user_id, role, display_name)
  values (organization.id, uid, case when organization.pic_id = uid then 'editor' else 'viewer' end,
    case when organization.pic_id = uid then organization.pic_name else '' end)
  on conflict (organization_id, user_id) do nothing;
  if organization.pic_id = uid then
    update public.runtut_org_members set role = 'editor' where organization_id = organization.id and user_id = uid;
  end if;
  return public.runtut_org_session(organization.id);
end $$;

create function public.runtut_org_register(org_name text, person_name text, person_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid text := auth.user_id();
declare new_id uuid;
declare candidate text;
begin
  if uid is null or not exists(select 1 from runtut_private.superadmin where user_id = uid) then
    raise insufficient_privilege using message = 'Superadmin required';
  end if;
  if person_email is null or person_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise invalid_parameter_value using message = 'Invalid PIC email';
  end if;
  for attempt in 1..32 loop
    candidate := lpad(((('x' || substr(replace(gen_random_uuid()::text,'-',''),1,8))::bit(32)::bigint) % 1000000)::text,6,'0');
    insert into public.runtut_organizations (name, access_code, pic_name, pic_email)
    values (btrim(org_name), candidate, btrim(person_name), lower(btrim(person_email)))
    on conflict (access_code) do nothing returning id into new_id;
    if new_id is not null then
      insert into public.runtut_org_workspace (organization_id) values (new_id);
      return jsonb_build_object('id',new_id,'name',btrim(org_name),'code',candidate);
    end if;
  end loop;
  raise exception 'Could not allocate an organization code';
end $$;

create function public.runtut_org_manage(org uuid, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid text := auth.user_id();
declare owner text;
declare target_id text;
begin
  select pic_id into owner from public.runtut_organizations where id = org;
  if uid is null or owner is distinct from uid then
    raise insufficient_privilege using message = 'Organization PIC required';
  end if;

  if operation = 'settings' then
    update public.runtut_organizations set address = coalesce(payload->>'address',''),
      phone = coalesce(payload->>'phone',''), logo = coalesce(payload->>'logo','') where id = org;
  elsif operation = 'member' then
    select u.id::text into target_id from neon_auth."user" u
     where lower(u.email) = lower(btrim(payload->>'email')) and u."emailVerified" is true;
    if target_id is null then return '{"error":"account"}'::jsonb; end if;
    insert into public.runtut_org_members (organization_id,user_id,role,display_name,job_title,directorate)
      values (org,target_id,case when target_id = uid then 'editor' else payload->>'role' end,
        coalesce(payload->>'display_name',''),coalesce(payload->>'job_title',''),coalesce(payload->>'directorate',''))
      on conflict (organization_id,user_id) do update set role = excluded.role,
        display_name = excluded.display_name, job_title = excluded.job_title, directorate = excluded.directorate;
  elsif operation <> 'read' then
    raise invalid_parameter_value using message = 'Invalid operation';
  end if;

  return jsonb_build_object('organization', (
    select jsonb_build_object('name',o.name,'code',o.access_code,'phone',o.phone,'address',o.address,'logo',o.logo)
    from public.runtut_organizations o where o.id = org
  ), 'members', coalesce((
    select jsonb_agg(jsonb_build_object('email',u.email,'name',m.display_name,'job',m.job_title,'department',m.directorate,
      'role',m.role,'pic',m.user_id = uid) order by u.email)
    from public.runtut_org_members m join neon_auth."user" u on u.id::text = m.user_id where m.organization_id = org
  ),'[]'::jsonb));
end $$;

revoke all on function public.runtut_org_session(uuid), public.runtut_org_enter(text),
  public.runtut_org_register(text,text,text), public.runtut_org_manage(uuid,text,jsonb) from public, anonymous, authenticated;
grant execute on function public.runtut_org_session(uuid), public.runtut_org_enter(text),
  public.runtut_org_register(text,text,text), public.runtut_org_manage(uuid,text,jsonb) to authenticated;
commit;
