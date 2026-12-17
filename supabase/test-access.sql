-- Jalankan setelah setup.sql, di proyek uji kosong. Semua perubahan di-rollback.
begin;

insert into auth.users(id, email) values
  ('33fc09cb-e084-4dc0-a373-09adc25f28b1', 'runtut-editor@example.invalid'),
  ('33fc09cb-e084-4dc0-a373-09adc25f28b2', 'runtut-viewer@example.invalid'),
  ('33fc09cb-e084-4dc0-a373-09adc25f28b3', 'runtut-nonmember@example.invalid');
insert into public.runtut_members(user_id, role) values
  ('33fc09cb-e084-4dc0-a373-09adc25f28b1','editor'),
  ('33fc09cb-e084-4dc0-a373-09adc25f28b2','viewer');

set local role anon;
do $$
begin
  begin
    perform 1 from public.runtut_workspace;
    raise exception 'Tamu mendapatkan akses baca';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','33fc09cb-e084-4dc0-a373-09adc25f28b3',true);
do $$
begin
  if exists(select 1 from public.runtut_workspace) then
    raise exception 'Akun nonanggota dapat membaca ruang kerja';
  end if;
  begin
    insert into public.runtut_members(user_id, role)
    values ('33fc09cb-e084-4dc0-a373-09adc25f28b3', 'editor');
    raise exception 'Akun nonanggota dapat mengangkat dirinya sendiri';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub','33fc09cb-e084-4dc0-a373-09adc25f28b2',true);
do $$
begin
  if not exists(select 1 from public.runtut_workspace) then
    raise exception 'Viewer tidak dapat membaca ruang kerja';
  end if;
  update public.runtut_workspace set state = state where id = 1;
  if found then raise exception 'Viewer dapat menulis'; end if;
end;
$$;

select set_config('request.jwt.claim.sub','33fc09cb-e084-4dc0-a373-09adc25f28b1',true);
do $$
declare
  old_revision integer;
begin
  select revision into strict old_revision from public.runtut_workspace where id = 1;
  update public.runtut_workspace set state = state where id = 1 and revision = old_revision;
  if not found then raise exception 'Editor tidak dapat menulis'; end if;
  update public.runtut_workspace set state = state where id = 1 and revision = old_revision;
  if found then raise exception 'Revisi lama dapat ditulis'; end if;
end;
$$;

reset role;
rollback;
