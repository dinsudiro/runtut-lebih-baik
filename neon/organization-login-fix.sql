-- Apply after organizations.sql on Neon. Existing rows and function grants are preserved.
begin;

create or replace function runtut_private.org_subject()
returns text language sql stable set search_path = '' as $$
  select coalesce(
    auth.user_id(),
    case when current_setting('role', true) = 'authenticated' then
      -- The Data API injects validated JWT claims before switching to authenticated.
      -- SECURITY DEFINER can lose the extension's identity after switching owner.
      (select nullif(claims->>'sub', '') from (
        select nullif(current_setting('request.jwt.claims', true), '')::jsonb as claims
      ) request where claims->>'role' = 'authenticated')
    end
  )
$$;
revoke all on function runtut_private.org_subject() from public, anonymous, authenticated;

do $fix$
declare signature text;
declare original text;
declare updated text;
begin
  foreach signature in array array[
    'public.runtut_org_session(uuid)',
    'public.runtut_org_enter(text)',
    'public.runtut_org_register(text,text,text)',
    'public.runtut_org_manage(uuid,text,jsonb)'
  ] loop
    select pg_get_functiondef(signature::regprocedure) into strict original;
    updated := replace(original, 'uid text := auth.user_id();',
      'uid text := runtut_private.org_subject();');
    if signature = 'public.runtut_org_enter(text)' then
      updated := replace(updated,
        'if uid is null or code is null or code !~',
        'if uid is null then raise insufficient_privilege using message = ''Authenticated identity required''; end if; if code is null or code !~');
    end if;
    if position('uid text := runtut_private.org_subject();' in updated) = 0 then
      raise exception 'Unexpected organization function definition: %', signature;
    end if;
    if updated <> original then execute updated; end if;
  end loop;
end
$fix$;
commit;
