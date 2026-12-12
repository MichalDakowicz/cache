-- Dry run of 20261119100000_workspaces.sql. Run it AFTER the migration, on the Cache database only:
--
--   psql -U postgres -d postgres -v ON_ERROR_STOP=1 -1 -f supabase/tests/workspaces_dryrun.sql
--
-- Everything happens inside one transaction that ends in a rollback, so nothing stays. It borrows the
-- instance's owner id (the one row in auth.users) to act as the owner, and a random uuid as "someone
-- else". Any failed check raises 'FAIL: ...' and stops the script (ON_ERROR_STOP).

begin;

select set_config('t.owner', (select id::text from auth.users), true);
select set_config('t.main', public.workspace_main()::text, true);

do $$
begin
  if (select count(*) from auth.users) <> 1 then
    raise exception 'FAIL: expected exactly one owner in auth.users';
  end if;
  if (select count(*) from public.workspaces where is_main and deleted_at is null) <> 1 then
    raise exception 'FAIL: expected exactly one live Main';
  end if;
  if exists (select 1 from public.notes where workspace_id is null)
     or exists (select 1 from public.docs where workspace_id is null) then
    raise exception 'FAIL: a note or doc has no workspace';
  end if;
end $$;

-- Fixtures as postgres: two workspaces and one word that only the probes contain.
insert into public.workspaces (id, name, position) values
  ('00000000-0000-0000-0000-0000000000a1', 'Alpha', 1),
  ('00000000-0000-0000-0000-0000000000a2', 'Beta', 2),
  ('00000000-0000-0000-0000-0000000000a3', 'Gamma', 3);
select set_config('t.ws_total', (select count(*)::text from public.workspaces), true);

-- Two notes with one embedded piece each, in Alpha and in Main, for the scoped ai_pieces check.
with n as (
  insert into public.notes (title, body, workspace_id)
    values ('e', 'zzwsembed alpha', '00000000-0000-0000-0000-0000000000a1') returning id)
select set_config('t.embed_alpha', n.id::text, true) from n;
with n as (insert into public.notes (title, body) values ('e', 'zzwsembed main') returning id)
select set_config('t.embed_main', n.id::text, true) from n;
-- and one in Main that is later moved into a workspace deleted with 'trash' (ai_forget must fire)
with n as (insert into public.notes (title, body) values ('f', 'zzwsforget') returning id)
select set_config('t.forget', n.id::text, true) from n;
insert into public.embeddings (note_id, chunk, content_hash, model, embedding, content)
select x.id, 0, 'dryrun', a.search_model,
       array_fill(0.1::real, array[768])::extensions.vector(768), x.content
  from (values (current_setting('t.embed_alpha')::uuid, 'zzwsembed'),
               (current_setting('t.embed_main')::uuid, 'zzwsembed'),
               (current_setting('t.forget')::uuid, 'zzwsforget')) x(id, content),
       public.ai_settings a;

do $$
declare
  r text;
  p text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    foreach p in array array['TRUNCATE', 'TRIGGER', 'REFERENCES'] loop
      if has_table_privilege(r, 'public.workspaces', p) then
        raise exception 'FAIL: % has % on workspaces', r, p;
      end if;
    end loop;
  end loop;
end $$;

-- Anyone who is not the owner (a random user id) ----------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', gen_random_uuid(), 'role', 'authenticated', 'is_anonymous', false)::text, true);

do $$
begin
  if (select count(*) from public.workspaces) <> 0 then
    raise exception 'FAIL: a non-owner sees workspaces';
  end if;
  begin
    insert into public.workspaces (name) values ('Sneaky');
    raise exception 'FAIL: a non-owner created a workspace';
  exception when insufficient_privilege or check_violation then null;
  end;
end $$;

-- Anon ------------------------------------------------------------------------------------------

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin
    perform count(*) from public.workspaces;
    raise exception 'FAIL: anon can read workspaces';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.search_all('zzwsprobe', 10);
    raise exception 'FAIL: anon can call search_all';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.delete_workspace('00000000-0000-0000-0000-0000000000a1', 'move');
    raise exception 'FAIL: anon can call delete_workspace';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The owner --------------------------------------------------------------------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('t.owner'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
select set_config('request.jwt.claim.sub', current_setting('t.owner'), true);

do $$
declare
  main uuid := current_setting('t.main')::uuid;
begin
  if (select count(*) from public.workspaces)::text <> current_setting('t.ws_total') then
    raise exception 'FAIL: the owner does not see every workspace';
  end if;

  -- Main cannot be deleted, soft-deleted, demoted or made by a client
  begin
    update public.workspaces set deleted_at = now() where id = main;
    raise exception 'FAIL: Main soft-deleted';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.workspaces where id = main;
    raise exception 'FAIL: Main deleted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.delete_workspace(main, 'move');
    raise exception 'FAIL: Main deleted through the RPC';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.workspaces set is_main = false where id = main;
    raise exception 'FAIL: Main demoted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.workspaces (name, is_main) values ('Second main', true);
    raise exception 'FAIL: a client made a Main';
  exception when insufficient_privilege then null;
  end;

  -- Main can be renamed, to nothing too
  update public.workspaces set name = '' where id = main;
  if (select name from public.workspaces where id = main) <> '' then
    raise exception 'FAIL: Main did not take an empty name';
  end if;
  update public.workspaces set name = 'Main' where id = main;

  -- a client can create a workspace with an empty name
  insert into public.workspaces (id, name) values ('00000000-0000-0000-0000-0000000000a4', '');
  -- and one that was deleted before its create reached the server: the server stamps the time
  insert into public.workspaces (id, name, deleted_at)
    values ('00000000-0000-0000-0000-0000000000a5', 'gone', '2000-01-01');
  if (select deleted_at <> now() or deleted_contents <> 'move'
        from public.workspaces where id = '00000000-0000-0000-0000-0000000000a5') then
    raise exception 'FAIL: an insert kept the client''s deleted_at or no deleted_contents';
  end if;
end $$;

-- Rows without a workspace_id land in Main (what an old client does) ------------------------------

do $$
declare
  main uuid := current_setting('t.main')::uuid;
  n uuid;
  d uuid;
begin
  insert into public.notes (title, body) values ('probe', 'zzwsprobe in main') returning id into n;
  insert into public.docs (title, body) values ('probe', 'zzwsprobe doc in main') returning id into d;
  if (select workspace_id from public.notes where id = n) <> main
     or (select workspace_id from public.docs where id = d) <> main then
    raise exception 'FAIL: an insert without workspace_id did not land in Main';
  end if;

  -- a workspace that does not exist is refused (nobody else's workspace is reachable either)
  begin
    insert into public.notes (title, body, workspace_id)
      values ('x', 'y', '00000000-0000-0000-0000-0000000000ff');
    raise exception 'FAIL: a note was put in a workspace that does not exist';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Search scope ----------------------------------------------------------------------------------------

do $$
declare
  gamma constant uuid := '00000000-0000-0000-0000-0000000000a3';
begin
  insert into public.notes (title, body, workspace_id) values ('g', 'zzwsprobe in gamma', gamma);
  insert into public.docs (title, body, workspace_id) values ('g', 'zzwsprobe doc in gamma', gamma);

  if (select count(*) from public.search_all('zzwsprobe', 10)) <> 4 then
    raise exception 'FAIL: search_all (old call shape) should find all four';
  end if;
  if (select count(*) from public.search_all('zzwsprobe', 10, null, null)) <> 4 then
    raise exception 'FAIL: search_all without scope should find all four';
  end if;
  if (select count(*) from public.search_all('zzwsprobe', 10, null, gamma)) <> 2 then
    raise exception 'FAIL: search_all scoped to Gamma should find two';
  end if;
  if (select count(*) from public.search_all('zzwsprobe', 10, null, current_setting('t.main')::uuid)) <> 2 then
    raise exception 'FAIL: search_all scoped to Main should find the two probes in Main';
  end if;
  if public.ai_index_total(gamma) <> 2 or public.ai_index_total() < public.ai_index_total(gamma) then
    raise exception 'FAIL: ai_index_total scope';
  end if;
  perform * from public.ai_pieces('zzwsprobe', null, 8, null, null, gamma);

  -- deployed clients and the ai function call these with named arguments and no scope
  if (select count(*) from public.search_all(q => 'zzwsprobe', lim => 10)) <> 4
     or (select count(*) from public.search_all(q => 'zzwsprobe', lim => 10, qvec => null)) <> 4 then
    raise exception 'FAIL: search_all with named arguments';
  end if;
  if (select count(*) from public.ai_pieces(q => 'zzwsembed', qvec => null, lim => 8,
                                             prefer_kind => null, prefer_id => null)) <> 2 then
    raise exception 'FAIL: ai_pieces with named arguments should find both embedded pieces';
  end if;
  if public.ai_index_total() < 6 then
    raise exception 'FAIL: ai_index_total() without arguments';
  end if;
end $$;

do $$
declare
  alpha constant uuid := '00000000-0000-0000-0000-0000000000a1';
begin
  if (select array_agg(distinct id) from public.ai_pieces(q => 'zzwsembed', p_workspace => alpha))
     is distinct from array[current_setting('t.embed_alpha')::uuid] then
    raise exception 'FAIL: ai_pieces scoped to Alpha should return exactly Alpha''s piece';
  end if;
  if (select array_agg(distinct id) from public.ai_pieces('zzwsembed', null, 8, null, null,
                                                         current_setting('t.main')::uuid))
     is distinct from array[current_setting('t.embed_main')::uuid] then
    raise exception 'FAIL: ai_pieces scoped to Main should return exactly Main''s piece';
  end if;
end $$;

-- delete_workspace: move ---------------------------------------------------------------------------------

do $$
declare
  alpha constant uuid := '00000000-0000-0000-0000-0000000000a1';
  main uuid := current_setting('t.main')::uuid;
  n uuid;
  d uuid;
  t uuid;
begin
  insert into public.notes (title, body, workspace_id) values ('a', 'in alpha', alpha) returning id into n;
  insert into public.docs (title, body, workspace_id) values ('a', 'in alpha', alpha) returning id into d;
  insert into public.notes (title, body, workspace_id, trashed_at)
    values ('t', 'trashed in alpha', alpha, now()) returning id into t;
  perform public.delete_workspace(alpha, 'move');
  if (select workspace_id from public.notes where id = t) <> alpha
     or (select trashed_at from public.notes where id = t) is null then
    raise exception 'FAIL: delete_workspace(move) moved an item out of the trash';
  end if;
  if (select deleted_at from public.workspaces where id = alpha) is null then
    raise exception 'FAIL: Alpha was not soft-deleted';
  end if;
  if (select workspace_id from public.notes where id = n) <> main
     or (select workspace_id from public.docs where id = d) <> main then
    raise exception 'FAIL: delete_workspace(move) did not move the contents to Main';
  end if;
  if (select trashed_at from public.notes where id = n) is not null then
    raise exception 'FAIL: delete_workspace(move) trashed a note';
  end if;
  -- moving into a deleted workspace lands in Main
  update public.notes set workspace_id = alpha where id = n;
  if (select workspace_id from public.notes where id = n) <> main then
    raise exception 'FAIL: a note was moved into a deleted workspace';
  end if;
  -- undo: only the workspace comes back, its old contents stay in Main
  perform public.restore_workspace(alpha);
  if (select deleted_at from public.workspaces where id = alpha) is not null then
    raise exception 'FAIL: restore_workspace left Alpha deleted';
  end if;
  begin
    perform public.delete_workspace(alpha, 'banana');
    raise exception 'FAIL: delete_workspace accepted a bad mode';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- delete_workspace: trash ----------------------------------------------------------------------------------

do $$
declare
  beta constant uuid := '00000000-0000-0000-0000-0000000000a2';
  main uuid := current_setting('t.main')::uuid;
  n uuid;
  d uuid;
  k uuid;
  late uuid;
  m uuid;
begin
  insert into public.notes (title, body, workspace_id) values ('b', 'in beta', beta) returning id into n;
  insert into public.docs (title, body, workspace_id) values ('b', 'in beta', beta) returning id into d;
  insert into public.notes (title, body, workspace_id) values ('k', 'kept in beta', beta) returning id into k;
  insert into public.notes (title, body) values ('m', 'moves to beta') returning id into m;
  perform public.delete_workspace(beta, 'trash');
  -- an insert or a move into it after the delete goes to the trash too, still naming Beta
  insert into public.notes (title, body, workspace_id) values ('l', 'late', beta) returning id into late;
  update public.notes set workspace_id = beta where id = m;
  update public.notes set workspace_id = beta where id = current_setting('t.forget')::uuid;
  if (select count(*) from public.notes
       where id in (late, m) and workspace_id = beta and trashed_at is not null) <> 2 then
    raise exception 'FAIL: an insert or move into a workspace deleted with trash was not trashed';
  end if;
  if (select trashed_at from public.notes where id = n) is null
     or (select trashed_at from public.docs where id = d) is null then
    raise exception 'FAIL: delete_workspace(trash) did not trash the contents';
  end if;
  if (select workspace_id from public.notes where id = n) <> beta then
    raise exception 'FAIL: a trashed item lost the name of its workspace';
  end if;
  -- Restore from the trash while the workspace is gone: Main
  update public.notes set trashed_at = null where id = n;
  update public.docs set trashed_at = null where id = d;
  if (select workspace_id from public.notes where id = n) <> main
     or (select workspace_id from public.docs where id = d) <> main then
    raise exception 'FAIL: restoring from the trash did not land in Main';
  end if;
  -- once the workspace is back, an item restored from the trash returns to it
  perform public.restore_workspace(beta);
  update public.notes set trashed_at = null where id = k;
  if (select workspace_id from public.notes where id = k) <> beta
     or (select trashed_at from public.notes where id = k) is not null then
    raise exception 'FAIL: an item restored after its workspace did not land back in it';
  end if;
end $$;

-- Raw guard as postgres: even a superuser cannot delete or demote Main --------------------------------------

reset role;
do $$
declare
  main uuid := current_setting('t.main')::uuid;
begin
  if (select trashed_at from public.notes where id = current_setting('t.forget')::uuid) is null
     or exists (select 1 from public.embeddings where note_id = current_setting('t.forget')::uuid) then
    raise exception 'FAIL: a move into a workspace deleted with trash kept the note''s embeddings';
  end if;
  begin
    delete from public.workspaces where id = main;
    raise exception 'FAIL: postgres deleted Main';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.workspaces set is_main = false where id = main;
    raise exception 'FAIL: postgres demoted Main';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
