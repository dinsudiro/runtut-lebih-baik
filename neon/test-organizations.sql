-- Run as database owner on an isolated verification database after organizations.sql.
begin;
insert into neon_auth."user" (id,name,email,"emailVerified","createdAt","updatedAt") values
 ('runtut-test-admin','Admin','admin-org@example.test',true,now(),now()),
 ('runtut-test-pic-a','PIC A','pic-a-org@example.test',true,now(),now()),
 ('runtut-test-pic-b','PIC B','pic-b-org@example.test',true,now(),now()),
 ('runtut-test-viewer','Viewer','viewer-org@example.test',true,now(),now()),
 ('runtut-test-unverified','Unverified','unverified-org@example.test',false,now(),now());
insert into runtut_private.superadmin values(true,'runtut-test-admin');
set local role authenticated;
do $$
declare a jsonb;
declare b jsonb;
declare first_id uuid;
declare other_id uuid;
declare result jsonb;
declare changed integer;
begin
  perform set_config('request.jwt.claims','{"sub":"runtut-test-admin","role":"authenticated"}',true);
  a := public.runtut_org_register('Org A','PIC A','pic-a-org@example.test');
  b := public.runtut_org_register('Org B','PIC B','pic-b-org@example.test');
  first_id := (a->>'id')::uuid;
  other_id := (b->>'id')::uuid;
  if a->>'code' !~ '^[0-9]{6}$' or a->>'code' = b->>'code' then raise exception 'Code generation'; end if;
  if exists(select 1 from public.runtut_org_workspace) then raise exception 'Superadmin sees tenant data'; end if;

  perform set_config('request.jwt.claims','{"sub":"runtut-test-pic-a","role":"authenticated"}',true);
  result := public.runtut_org_enter(a->>'code');
  if result#>>'{organization,pic}' is distinct from 'true' then raise exception 'PIC did not claim workspace'; end if;
  result := public.runtut_org_manage(first_id,'settings','{"address":"Jl. A","phone":"0800"}');
  if result#>>'{organization,address}' is distinct from 'Jl. A' then raise exception 'PIC settings failed'; end if;
  update public.runtut_org_workspace set state = jsonb_set(state,'{next}','9') where organization_id = first_id;
  get diagnostics changed = row_count;
  if changed <> 1 or (select revision from public.runtut_org_workspace where organization_id = first_id) <> 1 then
    raise exception 'PIC update/revision failed';
  end if;
  if exists(select 1 from public.runtut_org_workspace where organization_id = other_id) then raise exception 'Workspace B leaked'; end if;

  perform set_config('request.jwt.claims','{"sub":"runtut-test-viewer","role":"authenticated"}',true);
  result := public.runtut_org_enter(a->>'code');
  if result#>>'{organization,role}' is distinct from 'viewer' then raise exception 'New member not viewer'; end if;
  if (select count(*) from public.runtut_org_workspace) <> 1 then raise exception 'Wrong visible workspaces'; end if;
  update public.runtut_org_workspace set state = jsonb_set(state,'{next}','99') where organization_id = first_id;
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Viewer can write'; end if;
  begin
    perform public.runtut_org_manage(first_id,'read','{}');
    raise exception 'Viewer can access PIC page';
  exception when insufficient_privilege then null; end;
  begin
    perform public.runtut_org_register('Wrong','Person','pic-a-org@example.test');
    raise exception 'Viewer can register organizations';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims','{"sub":"runtut-test-pic-b","role":"authenticated"}',true);
  result := public.runtut_org_enter(b->>'code');
  if result#>>'{organization,pic}' is distinct from 'true' then raise exception 'PIC B missing'; end if;
  update public.runtut_org_workspace set state = jsonb_set(state,'{next}','99') where organization_id = first_id;
  get diagnostics changed = row_count;
  if changed <> 0 or exists(select 1 from public.runtut_org_workspace where organization_id = first_id) then
    raise exception 'Cross-tenant access';
  end if;
  begin
    perform public.runtut_org_manage(first_id,'read','{}');
    raise exception 'Cross-tenant management';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims','{"sub":"runtut-test-unverified","role":"authenticated"}',true);
  if public.runtut_org_enter(a->>'code')->>'error' is distinct from 'verify' then raise exception 'Unverified account joined'; end if;

  perform set_config('request.jwt.claims','{"sub":"runtut-test-viewer","role":"authenticated"}',true);
  for i in 1..7 loop perform public.runtut_org_enter(a->>'code'); end loop;
  if public.runtut_org_enter(b->>'code')->>'error' is distinct from 'rate' then raise exception 'Missing attempt limit'; end if;
end $$;
rollback;
