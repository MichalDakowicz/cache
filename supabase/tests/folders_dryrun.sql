-- Dry run of 20261217120000_folders.sql. Run it AFTER every migration up to it (images
-- included), on the Cache database only:
--
--   psql -U postgres -d postgres -v ON_ERROR_STOP=1 -1 -f supabase/tests/folders_dryrun.sql
--
-- Everything happens inside one transaction that ends in a rollback, so nothing stays. It borrows the
-- instance's owner id (the one row in auth.users) to act as the owner, and a random uuid as "someone
-- else". Any failed check raises 'FAIL: ...' and stops the script (ON_ERROR_STOP).
-- One transaction means one now(): every delete here shares a deleted_at, so no check below relies
-- on two deletes having different times.

begin;

select set_config('t.owner', (select id::text from auth.users), true);
select set_config('t.main', public.workspace_main()::text, true);

do $$
begin
  if (select count(*) from auth.users) is distinct from 1 then
    raise exception 'FAIL: expected exactly one owner in auth.users';
  end if;
  if exists (select 1 from public.notes where folder_id is not null and workspace_id is null) then
    raise exception 'FAIL: a note has a folder but no workspace';
  end if;
end $$;

-- Fixtures as postgres. School (b1): Maths > Algebra, Physics. Other (b2): Elsewhere.
-- Moving (b3) and Trashing (b4) are deleted later, each with a folder tree.
insert into public.workspaces (id, name) values
  ('00000000-0000-0000-0000-0000000000b1', 'School'),
  ('00000000-0000-0000-0000-0000000000b2', 'Other'),
  ('00000000-0000-0000-0000-0000000000b3', 'Moving'),
  ('00000000-0000-0000-0000-0000000000b4', 'Trashing');
insert into public.folders (id, workspace_id, parent_id, name) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', null, 'Maths'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000b1',
   '00000000-0000-0000-0000-0000000000f1', 'Algebra'),
  ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000b1', null, 'Physics'),
  ('00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000b2', null, 'Elsewhere'),
  ('00000000-0000-0000-0000-0000000000f5', '00000000-0000-0000-0000-0000000000b3', null, 'Move top'),
  ('00000000-0000-0000-0000-0000000000f6', '00000000-0000-0000-0000-0000000000b3',
   '00000000-0000-0000-0000-0000000000f5', 'Move sub'),
  ('00000000-0000-0000-0000-0000000000f7', '00000000-0000-0000-0000-0000000000b4', null, 'Trash top'),
  ('00000000-0000-0000-0000-0000000000f8', '00000000-0000-0000-0000-0000000000b4',
   '00000000-0000-0000-0000-0000000000f7', 'Trash sub');
select set_config('t.folder_total', (select count(*)::text from public.folders), true);

-- Embedded pieces in Maths, in Algebra and at the top of School, for the scoped ai_pieces check.
with n as (
  insert into public.notes (title, body, folder_id)
    values ('e', 'zzfdembed maths', '00000000-0000-0000-0000-0000000000f1') returning id)
select set_config('t.embed_maths', n.id::text, true) from n;
with n as (
  insert into public.notes (title, body, folder_id)
    values ('e', 'zzfdembed algebra', '00000000-0000-0000-0000-0000000000f2') returning id)
select set_config('t.embed_algebra', n.id::text, true) from n;
with n as (
  insert into public.notes (title, body, workspace_id)
    values ('e', 'zzfdembed top', '00000000-0000-0000-0000-0000000000b1') returning id)
select set_config('t.embed_top', n.id::text, true) from n;
insert into public.embeddings (note_id, chunk, content_hash, model, embedding, content)
select x.id, 0, 'dryrun', a.search_model,
       array_fill(0.1::real, array[768])::extensions.vector(768), 'zzfdembed'
  from (values (current_setting('t.embed_maths')::uuid),
               (current_setting('t.embed_algebra')::uuid),
               (current_setting('t.embed_top')::uuid)) x(id),
       public.ai_settings a;

do $$
declare
  r text;
  p text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    foreach p in array array['TRUNCATE', 'TRIGGER', 'REFERENCES', 'DELETE'] loop
      if has_table_privilege(r, 'public.folders', p) then
        raise exception 'FAIL: % has % on folders', r, p;
      end if;
    end loop;
  end loop;
  if has_table_privilege('anon', 'public.folders', 'SELECT')
     or has_column_privilege('authenticated', 'public.folders', 'workspace_id', 'UPDATE') then
    raise exception 'FAIL: folders grants are too wide';
  end if;
  if has_function_privilege('anon', 'public.delete_folder(uuid, text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.folder_live(uuid)', 'EXECUTE') then
    raise exception 'FAIL: folders functions are too open';
  end if;
end $$;

-- Anyone who is not the owner (a random user id) ----------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', gen_random_uuid(), 'role', 'authenticated', 'is_anonymous', false)::text, true);

do $$
begin
  if (select count(*) from public.folders) is distinct from 0 then
    raise exception 'FAIL: a non-owner sees folders';
  end if;
  begin
    insert into public.folders (workspace_id, name) values (current_setting('t.main')::uuid, 'Sneaky');
    raise exception 'FAIL: a non-owner created a folder';
  exception when insufficient_privilege or check_violation then null;
  end;
  perform public.delete_folder('00000000-0000-0000-0000-0000000000f1', 'trash');
  raise exception 'FAIL: a non-owner deleted a folder it cannot see';
exception when no_data_found then null;
end $$;

-- Anon ------------------------------------------------------------------------------------------

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin
    perform count(*) from public.folders;
    raise exception 'FAIL: anon can read folders';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.search_all('zzfdprobe', 10, null, null, '00000000-0000-0000-0000-0000000000f1');
    raise exception 'FAIL: anon can call search_all';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.delete_folder('00000000-0000-0000-0000-0000000000f1', 'move');
    raise exception 'FAIL: anon can call delete_folder';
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
  school constant uuid := '00000000-0000-0000-0000-0000000000b1';
  other constant uuid := '00000000-0000-0000-0000-0000000000b2';
  maths constant uuid := '00000000-0000-0000-0000-0000000000f1';
  algebra constant uuid := '00000000-0000-0000-0000-0000000000f2';
  elsewhere constant uuid := '00000000-0000-0000-0000-0000000000f4';
  f uuid;
begin
  if (select count(*) from public.folders)::text is distinct from current_setting('t.folder_total') then
    raise exception 'FAIL: the owner does not see every folder';
  end if;

  -- a folder with an empty name; one deleted before its create was sent gets the server's time
  insert into public.folders (workspace_id, name) values (school, '') returning id into f;
  insert into public.folders (workspace_id, name, deleted_at) values (school, 'gone', '2000-01-01')
    returning id into f;
  if coalesce((select deleted_at is distinct from now() or deleted_contents is distinct from 'move' from public.folders where id = f), true) then
    raise exception 'FAIL: an insert kept the client''s deleted_at or no deleted_contents';
  end if;

  -- a subfolder takes its parent's workspace, whatever the client sent
  insert into public.folders (workspace_id, parent_id, name) values (other, maths, 'Geometry')
    returning id into f;
  if (select workspace_id from public.folders where id = f) is distinct from school then
    raise exception 'FAIL: a subfolder did not take its parent''s workspace';
  end if;

  -- no parent in another workspace
  begin
    update public.folders set parent_id = elsewhere where id = algebra;
    raise exception 'FAIL: a folder moved under a parent in another workspace';
  exception when foreign_key_violation then null;
  end;
  -- no cycles, not even onto itself
  begin
    update public.folders set parent_id = algebra where id = maths;
    raise exception 'FAIL: a folder moved inside its own subfolder';
  exception when check_violation then null;
  end;
  begin
    update public.folders set parent_id = maths where id = maths;
    raise exception 'FAIL: a folder moved inside itself';
  exception when check_violation then null;
  end;
  -- a folder keeps its workspace and is never hard-deleted by a client
  begin
    update public.folders set workspace_id = other where id = maths;
    raise exception 'FAIL: a client moved a folder to another workspace';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.folders where id = maths;
    raise exception 'FAIL: a client hard-deleted a folder';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.folders (workspace_id, parent_id, name)
      values (school, '00000000-0000-0000-0000-0000000000ff', 'orphan');
    raise exception 'FAIL: a folder was put under a parent that does not exist';
  exception when foreign_key_violation then null;
  end;
  begin
    perform public.delete_folder(maths, 'banana');
    raise exception 'FAIL: delete_folder accepted a bad mode';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Where an item lands --------------------------------------------------------------------------------

do $$
declare
  school constant uuid := '00000000-0000-0000-0000-0000000000b1';
  other constant uuid := '00000000-0000-0000-0000-0000000000b2';
  maths constant uuid := '00000000-0000-0000-0000-0000000000f1';
  algebra constant uuid := '00000000-0000-0000-0000-0000000000f2';
  elsewhere constant uuid := '00000000-0000-0000-0000-0000000000f4';
  n uuid;
  d uuid;
begin
  -- the folder names the workspace: no workspace sent, or another one sent
  insert into public.notes (title, body, folder_id) values ('p', 'zzfdprobe', algebra) returning id into n;
  insert into public.docs (title, body, workspace_id, folder_id)
    values ('p', 'zzfdprobe', other, maths) returning id into d;
  if (select workspace_id from public.notes where id = n) is distinct from school
     or (select workspace_id from public.docs where id = d) is distinct from school then
    raise exception 'FAIL: an item did not land in its folder''s workspace';
  end if;
  -- a move into a folder of another workspace takes the item there
  update public.notes set folder_id = elsewhere where id = n;
  if (select workspace_id from public.notes where id = n) is distinct from other then
    raise exception 'FAIL: a move into a folder did not move the workspace';
  end if;
  -- a move by workspace alone (an old client) leaves the folder behind
  update public.notes set workspace_id = school where id = n;
  if coalesce((select (workspace_id, folder_id) is distinct from (school, null::uuid) from public.notes where id = n), true) then
    raise exception 'FAIL: a move by workspace kept a folder of another workspace';
  end if;
  -- an edit that does not touch the place keeps the folder
  update public.docs set body = 'zzfdprobe edited' where id = d;
  if (select folder_id from public.docs where id = d) is distinct from maths then
    raise exception 'FAIL: an edit lost the folder';
  end if;
  begin
    insert into public.notes (title, body, folder_id) values ('x', 'y', '00000000-0000-0000-0000-0000000000ff');
    raise exception 'FAIL: a note was put in a folder that does not exist';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Search scope ----------------------------------------------------------------------------------------

do $$
declare
  school constant uuid := '00000000-0000-0000-0000-0000000000b1';
  maths constant uuid := '00000000-0000-0000-0000-0000000000f1';
  algebra constant uuid := '00000000-0000-0000-0000-0000000000f2';
  physics constant uuid := '00000000-0000-0000-0000-0000000000f3';
begin
  insert into public.notes (title, body, folder_id) values ('s', 'zzfdscope maths', maths);
  insert into public.docs (title, body, folder_id) values ('s', 'zzfdscope algebra', algebra);
  insert into public.notes (title, body, folder_id) values ('s', 'zzfdscope physics', physics);
  insert into public.notes (title, body, workspace_id) values ('s', 'zzfdscope top', school);
  insert into public.notes (title, body) values ('s', 'zzfdscope main');

  if (select count(*) from public.search_all('zzfdscope', 10)) is distinct from 5
     or (select count(*) from public.search_all('zzfdscope', 10, null, school)) is distinct from 4 then
    raise exception 'FAIL: search_all without a folder scope';
  end if;
  if (select count(*) from public.search_all('zzfdscope', 10, null, null, maths)) is distinct from 2 then
    raise exception 'FAIL: search_all scoped to Maths should find Maths and Algebra';
  end if;
  if (select count(*) from public.search_all(q => 'zzfdscope', lim => 10, p_folder => algebra)) is distinct from 1
     or (select count(*) from public.search_all('zzfdscope', 10, null, school, physics)) is distinct from 1 then
    raise exception 'FAIL: search_all scoped to one folder';
  end if;
  if (select count(*) from public.search_all(q => 'zzfdscope', lim => 10, qvec => null)) is distinct from 5 then
    raise exception 'FAIL: search_all with the old named arguments';
  end if;
  if public.ai_index_total(null, maths) is distinct from 5 or public.ai_index_total(p_folder => algebra) is distinct from 2
     or public.ai_index_total() < public.ai_index_total(school) then
    raise exception 'FAIL: ai_index_total folder scope (got %, %)',
      public.ai_index_total(null, maths), public.ai_index_total(p_folder => algebra);
  end if;
  if (select array_agg(distinct id order by id) from public.ai_pieces(q => 'zzfdembed', p_folder => maths))
     is distinct from (select array_agg(x order by x) from unnest(array[
       current_setting('t.embed_maths')::uuid, current_setting('t.embed_algebra')::uuid]) x) then
    raise exception 'FAIL: ai_pieces scoped to Maths should return Maths and Algebra';
  end if;
  if (select array_agg(distinct id) from public.ai_pieces('zzfdembed', null, 8, null, null, null, algebra))
     is distinct from array[current_setting('t.embed_algebra')::uuid] then
    raise exception 'FAIL: ai_pieces scoped to Algebra';
  end if;
  if (select count(distinct id) from public.ai_pieces(q => 'zzfdembed', qvec => null, lim => 8,
                                                      prefer_kind => null, prefer_id => null)) < 3 then
    raise exception 'FAIL: ai_pieces with the old named arguments';
  end if;
end $$;

-- delete_folder: move up -------------------------------------------------------------------------------

do $$
declare
  school constant uuid := '00000000-0000-0000-0000-0000000000b1';
  maths constant uuid := '00000000-0000-0000-0000-0000000000f1';
  algebra constant uuid := '00000000-0000-0000-0000-0000000000f2';
  n uuid;
  a uuid;
  t uuid;
  late uuid;
begin
  insert into public.notes (title, body, folder_id) values ('m', 'in maths', maths) returning id into n;
  insert into public.notes (title, body, folder_id) values ('m', 'in algebra', algebra) returning id into a;
  insert into public.notes (title, body, folder_id, trashed_at)
    values ('t', 'trashed in maths', maths, now()) returning id into t;
  update public.notes set archived_at = now() where id = n;
  perform public.delete_folder(maths, 'move');
  if (select deleted_at from public.folders where id = maths) is null then
    raise exception 'FAIL: Maths was not soft-deleted';
  end if;
  if not exists (select 1 from public.folders where id = algebra and parent_id is null) then
    raise exception 'FAIL: delete_folder(move) did not lift the subfolder to the top';
  end if;
  if coalesce((select (folder_id, workspace_id, archived_at is not null)
        is distinct from (null::uuid, school, true) from public.notes where id = n), true) then
    raise exception 'FAIL: delete_folder(move) did not lift the archived item to the top';
  end if;
  if (select folder_id from public.notes where id = a) is distinct from algebra then
    raise exception 'FAIL: an item in a subfolder left it';
  end if;
  if (select folder_id from public.notes where id = t) is distinct from maths then
    raise exception 'FAIL: the trash forgot the folder';
  end if;
  -- an item sent into it afterwards (offline) lands where its contents went
  insert into public.notes (title, body, folder_id) values ('l', 'late', maths) returning id into late;
  if coalesce((select (folder_id, trashed_at) is distinct from (null::uuid, null::timestamptz)
        from public.notes where id = late), true) then
    raise exception 'FAIL: an item sent into a folder deleted with move did not land a level up';
  end if;
  -- Restore from the trash: no live folder above Maths, so the top of School
  update public.notes set trashed_at = null where id = t;
  if coalesce((select (folder_id, workspace_id) is distinct from (null::uuid, school) from public.notes where id = t), true) then
    raise exception 'FAIL: restoring from a deleted top folder did not land at the workspace top';
  end if;
  -- a new subfolder sent under it lands a level up too
  insert into public.folders (workspace_id, parent_id, name) values (school, maths, 'Late') returning id into late;
  if not exists (select 1 from public.folders where id = late and parent_id is null) then
    raise exception 'FAIL: a folder created under a deleted parent kept it';
  end if;
  -- undo: only the folder comes back
  perform public.restore_folder(maths);
  if not exists (select 1 from public.folders where id = maths and deleted_at is null) then
    raise exception 'FAIL: restore_folder left Maths deleted';
  end if;
end $$;

-- Restore falls back up the tree ------------------------------------------------------------------------

do $$
declare
  school constant uuid := '00000000-0000-0000-0000-0000000000b1';
  a uuid;
  b uuid;
  c uuid;
  x uuid;
begin
  insert into public.folders (workspace_id, name) values (school, 'A') returning id into a;
  insert into public.folders (workspace_id, parent_id, name) values (school, a, 'B') returning id into b;
  insert into public.folders (workspace_id, parent_id, name) values (school, b, 'C') returning id into c;
  insert into public.notes (title, body, folder_id) values ('x', 'deep', c) returning id into x;
  update public.notes set trashed_at = now() where id = x;
  perform public.delete_folder(c, 'move');
  perform public.delete_folder(b, 'trash');
  update public.notes set trashed_at = null where id = x;
  if (select folder_id from public.notes where id = x) is distinct from a then
    raise exception 'FAIL: Restore did not fall back to the nearest live ancestor';
  end if;
end $$;

-- delete_folder: trash ------------------------------------------------------------------------------------

do $$
declare
  physics constant uuid := '00000000-0000-0000-0000-0000000000f3';
  quantum uuid;
  deep uuid;
  n uuid;
  q uuid;
  late uuid;
begin
  insert into public.folders (workspace_id, parent_id, name)
    values ('00000000-0000-0000-0000-0000000000b1', physics, 'Quantum') returning id into quantum;
  insert into public.folders (workspace_id, parent_id, name)
    values ('00000000-0000-0000-0000-0000000000b1', quantum, 'Deep') returning id into deep;
  insert into public.notes (title, body, folder_id) values ('p', 'in physics', physics) returning id into n;
  insert into public.docs (title, body, folder_id) values ('q', 'in deep', deep) returning id into q;
  perform public.delete_folder(physics, 'trash');
  if (select count(*) from public.folders
       where id in (physics, quantum, deep) and deleted_at is not null and deleted_contents = 'trash')
     is distinct from 3::bigint then
    raise exception 'FAIL: delete_folder(trash) left a subfolder';
  end if;
  if (select trashed_at from public.notes where id = n) is null
     or coalesce((select (trashed_at is null) or folder_id is distinct from deep from public.docs where id = q), true) then
    raise exception 'FAIL: delete_folder(trash) did not trash the contents, naming their folder';
  end if;
  -- an item sent into it afterwards (offline) goes to the trash too
  insert into public.notes (title, body, folder_id) values ('l', 'late', quantum) returning id into late;
  if coalesce((select (trashed_at is null) or folder_id is distinct from quantum from public.notes where id = late), true) then
    raise exception 'FAIL: an item sent into a folder deleted with trash was not trashed';
  end if;
  -- undo brings the whole tree back; a restored item returns to its folder
  perform public.restore_folder(physics);
  if (select count(*) from public.folders where id in (physics, quantum, deep) and deleted_at is null)
     is distinct from 3::bigint
     or (select parent_id from public.folders where id = deep) is distinct from quantum then
    raise exception 'FAIL: restore_folder did not bring the subfolders back in place';
  end if;
  update public.docs set trashed_at = null where id = q;
  if (select folder_id from public.docs where id = q) is distinct from deep then
    raise exception 'FAIL: a restored item did not return to its folder';
  end if;
end $$;

-- Deleting a workspace takes its folders along -------------------------------------------------------------

do $$
declare
  main uuid := current_setting('t.main')::uuid;
  moving constant uuid := '00000000-0000-0000-0000-0000000000b3';
  trashing constant uuid := '00000000-0000-0000-0000-0000000000b4';
  move_top constant uuid := '00000000-0000-0000-0000-0000000000f5';
  move_sub constant uuid := '00000000-0000-0000-0000-0000000000f6';
  trash_top constant uuid := '00000000-0000-0000-0000-0000000000f7';
  trash_sub constant uuid := '00000000-0000-0000-0000-0000000000f8';
  m uuid;
  mt uuid;
  mt2 uuid;
  t uuid;
  t2 uuid;
begin
  insert into public.notes (title, body, folder_id) values ('m', 'in move sub', move_sub) returning id into m;
  insert into public.notes (title, body, folder_id, trashed_at)
    values ('m', 'trashed in move sub', move_sub, now()) returning id into mt;
  insert into public.notes (title, body, folder_id, trashed_at)
    values ('m', 'trashed in move sub too', move_sub, now()) returning id into mt2;
  perform public.delete_workspace(moving, 'move');
  if (select count(*) from public.folders where id in (move_top, move_sub) and workspace_id = main)
     is distinct from 2::bigint
     or (select parent_id from public.folders where id = move_sub) is distinct from move_top then
    raise exception 'FAIL: delete_workspace(move) did not move the folder tree to Main';
  end if;
  if coalesce((select (workspace_id, folder_id) is distinct from (main, move_sub) from public.notes where id = m), true) then
    raise exception 'FAIL: delete_workspace(move) did not keep the item in its folder';
  end if;
  -- the trashed one still names Moving; restored, it finds its folder in Main
  update public.notes set trashed_at = null where id = mt;
  if coalesce((select (workspace_id, folder_id) is distinct from (main, move_sub) from public.notes where id = mt), true) then
    raise exception 'FAIL: restoring an item of a moved workspace did not find its folder';
  end if;
  -- and after the workspace delete is undone, its folder (still in Main) wins over the workspace
  perform public.restore_workspace(moving);
  update public.notes set trashed_at = null where id = mt2;
  if coalesce((select (workspace_id, folder_id) is distinct from (main, move_sub) from public.notes where id = mt2), true) then
    raise exception 'FAIL: restoring after an undone workspace delete lost the folder';
  end if;

  insert into public.notes (title, body, folder_id) values ('t', 'in trash sub', trash_sub) returning id into t;
  insert into public.notes (title, body, folder_id) values ('t', 'in trash sub too', trash_sub) returning id into t2;
  perform public.delete_workspace(trashing, 'trash');
  if (select count(*) from public.folders where id in (trash_top, trash_sub) and deleted_at is not null)
     is distinct from 2::bigint then
    raise exception 'FAIL: delete_workspace(trash) left a folder';
  end if;
  -- Restore while the workspace is gone: the top of Main
  update public.notes set trashed_at = null where id = t;
  if coalesce((select (workspace_id, folder_id) is distinct from (main, null::uuid) from public.notes where id = t), true) then
    raise exception 'FAIL: restoring from a trashed workspace did not land at the top of Main';
  end if;
  -- a folder never comes back inside a deleted workspace, by RPC or by a direct update
  perform public.restore_folder(trash_sub);
  update public.folders set deleted_at = null where id = trash_top;
  if (select count(*) from public.folders where id in (trash_top, trash_sub) and deleted_at is not null)
     is distinct from 2::bigint then
    raise exception 'FAIL: a folder came back inside a deleted workspace';
  end if;
  -- undo brings its folders back in place; a restored item returns to its folder
  perform public.restore_workspace(trashing);
  if (select count(*) from public.folders where id in (trash_top, trash_sub) and deleted_at is null)
     is distinct from 2::bigint
     or (select parent_id from public.folders where id = trash_sub) is distinct from trash_top then
    raise exception 'FAIL: restore_workspace did not bring the folder tree back';
  end if;
  update public.notes set trashed_at = null where id = t2;
  if coalesce((select (workspace_id, folder_id) is distinct from (trashing, trash_sub) from public.notes where id = t2), true) then
    raise exception 'FAIL: an item restored after its workspace did not return to its folder';
  end if;
end $$;

-- What a row trigger cannot see: a bulk insert with its deleted parent later in the statement -------------

do $$
declare
  school constant uuid := '00000000-0000-0000-0000-0000000000b1';
begin
  insert into public.folders (id, workspace_id, parent_id, name, deleted_at) values
    ('00000000-0000-0000-0000-0000000000c2', school, '00000000-0000-0000-0000-0000000000c1', 'child', null),
    ('00000000-0000-0000-0000-0000000000c1', school, null, 'gone parent', now());
  if exists (select 1 from public.folders
              where id = '00000000-0000-0000-0000-0000000000c2' and parent_id is not null)
     or not exists (select 1 from public.folders
                     where id = '00000000-0000-0000-0000-0000000000c2' and deleted_at is null) then
    raise exception 'FAIL: a bulk insert left a live folder under a deleted one';
  end if;
end $$;

-- Two workspaces and earlier deletes (one transaction has one now(), so earlier is set by hand) ------------

insert into public.workspaces (id, name) values
  ('00000000-0000-0000-0000-0000000000b5', 'Rejoin'),
  ('00000000-0000-0000-0000-0000000000b6', 'Undo set');
insert into public.folders (id, workspace_id, parent_id, name) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b5', null, 'R'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b5',
   '00000000-0000-0000-0000-0000000000d1', 'R sub'),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000b6', null, 'X'),
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000b6', null, 'Y'),
  ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000b1', null, 'loop a'),
  ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000b1', null, 'loop b');
reset role;
alter table public.folders disable trigger folders_guard;
update public.folders set deleted_at = now() - interval '1 day', deleted_contents = 'trash'
 where id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2');
update public.folders set deleted_at = now() - interval '1 day', deleted_contents = 'move'
 where id = '00000000-0000-0000-0000-0000000000d3';
-- corrupt data folders_guard never makes: two deleted folders inside each other
update public.folders set deleted_at = now() - interval '1 day', deleted_contents = 'move',
       parent_id = case id when '00000000-0000-0000-0000-0000000000d5'::uuid
                           then '00000000-0000-0000-0000-0000000000d6'::uuid
                           else '00000000-0000-0000-0000-0000000000d5'::uuid end
 where id in ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000d6');
alter table public.folders enable trigger folders_guard;
set local role authenticated;

do $$
declare
  rejoin constant uuid := '00000000-0000-0000-0000-0000000000b5';
  undo_set constant uuid := '00000000-0000-0000-0000-0000000000b6';
  r constant uuid := '00000000-0000-0000-0000-0000000000d1';
  r_sub constant uuid := '00000000-0000-0000-0000-0000000000d2';
  x constant uuid := '00000000-0000-0000-0000-0000000000d3';
  y constant uuid := '00000000-0000-0000-0000-0000000000d4';
  n uuid;
begin
  -- an undo queued for a folder whose workspace was deleted meanwhile is kept: it comes back with
  -- the workspace, its subfolders too
  perform public.delete_workspace(rejoin, 'trash');
  perform public.restore_folder(r);
  if (select count(*) from public.folders where id in (r, r_sub) and deleted_at is not null)
       is distinct from 2::bigint
     or (select count(*) from public.folders f join public.workspaces w on w.id = f.workspace_id
          where f.id in (r, r_sub) and f.deleted_at = w.deleted_at) is distinct from 2::bigint then
    raise exception 'FAIL: an undo inside a deleted workspace did not join the workspace delete';
  end if;
  perform public.restore_workspace(rejoin);
  if (select count(*) from public.folders where id in (r, r_sub) and deleted_at is null) is distinct from 2::bigint
     or (select parent_id from public.folders where id = r_sub) is distinct from r then
    raise exception 'FAIL: restoring the workspace did not bring back the kept undo';
  end if;

  -- a folder moved (offline) under an earlier-deleted one while its workspace was trashed: the
  -- workspace undo brings it back under the nearest live ancestor
  perform public.delete_workspace(undo_set, 'trash');
  update public.folders set parent_id = x where id = y;
  perform public.restore_workspace(undo_set);
  if not exists (select 1 from public.folders where id = y and deleted_at is null and parent_id is null) then
    raise exception 'FAIL: a restored folder stayed under a deleted one';
  end if;

  -- an item sent into a corrupt cycle of deleted folders ends at the workspace top
  insert into public.notes (title, body, folder_id)
    values ('loop', 'into a loop', '00000000-0000-0000-0000-0000000000d5') returning id into n;
  if not exists (select 1 from public.notes where id = n and folder_id is null and trashed_at is null) then
    raise exception 'FAIL: an item sent into a cycle of deleted folders did not land at the top';
  end if;
end $$;

-- the loop must not reach the final check, which walks real trees only
reset role;
alter table public.folders disable trigger folders_guard;
update public.folders set parent_id = null
 where id in ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000d6');
alter table public.folders enable trigger folders_guard;
set local role authenticated;

-- Two sibling folders trashed in one statement: both trees and their notes go ----------------------------

do $$
declare
  school constant uuid := '00000000-0000-0000-0000-0000000000b1';
  s1 uuid;
  s2 uuid;
  c1 uuid;
  c2 uuid;
  n1 uuid;
  n2 uuid;
begin
  insert into public.folders (workspace_id, name) values (school, 'sib 1') returning id into s1;
  insert into public.folders (workspace_id, name) values (school, 'sib 2') returning id into s2;
  insert into public.folders (workspace_id, parent_id, name) values (school, s1, 'sib 1 child') returning id into c1;
  insert into public.folders (workspace_id, parent_id, name) values (school, s2, 'sib 2 child') returning id into c2;
  insert into public.notes (title, body, folder_id) values ('s', 'in sib 1 child', c1) returning id into n1;
  insert into public.notes (title, body, folder_id) values ('s', 'in sib 2 child', c2) returning id into n2;
  update public.folders set deleted_at = now(), deleted_contents = 'trash' where id in (s1, s2);
  if (select count(*) from public.folders
       where id in (s1, s2, c1, c2) and deleted_at is not null and deleted_contents = 'trash')
     is distinct from 4::bigint
     or (select count(*) from public.folders where id in (c1, c2) and parent_id in (s1, s2))
     is distinct from 2::bigint then
    raise exception 'FAIL: trashing two folders in one statement left part of a tree';
  end if;
  if (select count(*) from public.notes where id in (n1, n2) and trashed_at is not null and folder_id in (c1, c2))
     is distinct from 2::bigint then
    raise exception 'FAIL: trashing two folders in one statement left a note';
  end if;
end $$;

-- Deleting a parent and child with move in one statement lifts their live contents ----------------------

do $$
declare
  school constant uuid := '00000000-0000-0000-0000-0000000000b1';
  p uuid;
  q uuid;
  r uuid;
  note_in_q uuid;
  note_in_r uuid;
  doc_in_q uuid;
begin
  insert into public.folders (workspace_id, name) values (school, 'P') returning id into p;
  insert into public.folders (workspace_id, parent_id, name) values (school, p, 'Q') returning id into q;
  insert into public.folders (workspace_id, parent_id, name) values (school, q, 'R') returning id into r;
  insert into public.notes (title, body, folder_id) values ('m', 'in Q', q) returning id into note_in_q;
  insert into public.notes (title, body, folder_id) values ('m', 'in R', r) returning id into note_in_r;
  insert into public.docs (title, body, folder_id) values ('m', 'in Q', q) returning id into doc_in_q;

  update public.folders set deleted_at = now(), deleted_contents = 'move' where id in (p, q);

  if not exists (select 1 from public.folders
      where id = r and workspace_id = school and parent_id is null and deleted_at is null) then
    raise exception 'FAIL: bulk delete with move did not lift R to the workspace top';
  end if;
  if not exists (select 1 from public.notes
      where id = note_in_q and workspace_id = school and folder_id is null and trashed_at is null)
     or not exists (select 1 from public.docs
      where id = doc_in_q and workspace_id = school and folder_id is null and trashed_at is null) then
    raise exception 'FAIL: bulk delete with move did not lift Q''s items to the workspace top';
  end if;
  if not exists (select 1 from public.notes
      where id = note_in_r and workspace_id = school and folder_id = r and trashed_at is null) then
    raise exception 'FAIL: bulk delete with move did not keep R''s note in its live folder';
  end if;
end $$;

-- Deleted folders cannot form a cycle either --------------------------------------------------------------

do $$
declare
  d uuid;
  e uuid;
begin
  insert into public.folders (workspace_id, name)
    values ('00000000-0000-0000-0000-0000000000b1', 'D') returning id into d;
  insert into public.folders (workspace_id, parent_id, name)
    values ('00000000-0000-0000-0000-0000000000b1', d, 'E') returning id into e;
  perform public.delete_folder(d, 'trash');
  begin
    update public.folders set parent_id = e where id = d;
    raise exception 'FAIL: a deleted folder moved inside its own subfolder';
  exception when check_violation then null;
  end;
end $$;

-- Any depth: a chain deeper than any fixed limit deletes with trash and comes back whole --------------------

do $$
declare
  root uuid;
  last uuid;
  n uuid;
  i int;
begin
  insert into public.folders (workspace_id, name)
    values ('00000000-0000-0000-0000-0000000000b1', 'deep 0') returning id into root;
  last := root;
  for i in 1..1200 loop
    insert into public.folders (workspace_id, parent_id, name)
      values ('00000000-0000-0000-0000-0000000000b1', last, 'deep ' || i) returning id into last;
  end loop;
  insert into public.notes (title, body, folder_id) values ('deep', 'at the bottom', last) returning id into n;
  perform public.delete_folder(root, 'trash');
  if (select count(*) from public.folder_tree(root) t join public.folders f on f.id = t
       where f.deleted_at is null) is distinct from 0::bigint
     or (select trashed_at from public.notes where id = n) is null then
    raise exception 'FAIL: a deep delete with trash missed part of the tree';
  end if;
  perform public.restore_folder(root);
  if (select count(*) from public.folder_tree(root) t join public.folders f on f.id = t
       where f.deleted_at is null) is distinct from 1201::bigint then
    raise exception 'FAIL: a deep restore missed part of the tree';
  end if;
  update public.notes set trashed_at = null where id = n;
  if (select folder_id from public.notes where id = n) is distinct from last then
    raise exception 'FAIL: an item at the bottom of a deep tree did not return to its folder';
  end if;
end $$;

-- Images follow their note through a folder: search reads the caption, and a delete with 'trash', the
-- note's restore and a delete with 'move' leave the image on it ------------------------------------------

do $$
declare
  school uuid := '00000000-0000-0000-0000-0000000000b1';
  img uuid := gen_random_uuid();
  f uuid;
  g uuid;
  n uuid;
  snip text;
  moment text;
begin
  insert into public.folders (workspace_id, name) values (school, 'Pictures') returning id into f;
  insert into public.folders (workspace_id, parent_id, name) values (school, f, 'Inner') returning id into g;
  n := gen_random_uuid();
  insert into public.notes (id, title, body, folder_id)
    values (n, 'with a picture', 'before' || chr(10) || '![zzfdcaption of the board](cache-image:' || img || ')', g);
  insert into public.images (id, note_id, mime, bytes, original_mime, original_bytes)
    values (img, n, 'image/webp', 1, 'image/png', 1);

  -- the folder above includes it; the other signatures read the caption too
  select s.snippet into snip from public.search_all('zzfdcaption', 10, null, null, f) s where s.id = n;
  if snip is null or snip not like '%zzfdcaption%' or snip like '%cache-image%' then
    raise exception 'FAIL: search_all scoped to a folder shows no caption: %', snip;
  end if;
  select s.snippet into snip from public.search_all('zzfdcaption', 10, null, school) s where s.id = n;
  if snip is null or snip not like '%zzfdcaption%' or snip like '%cache-image%' then
    raise exception 'FAIL: search_all with the old arguments shows no caption: %', snip;
  end if;
  if exists (select 1 from public.search_all('zzfdcaption', 10, null, null,
                                            '00000000-0000-0000-0000-0000000000f1')) then
    raise exception 'FAIL: search_all found a caption outside the folder';
  end if;

  foreach moment in array array['trashed', 'restored', 'moved up'] loop
    if moment = 'trashed' then
      perform public.delete_folder(f, 'trash');
    elsif moment = 'restored' then
      perform public.restore_folder(f);
      update public.notes set trashed_at = null where id = n;
    else
      perform public.delete_folder(g, 'move');
    end if;
    if (select trashed_at is not null from public.notes where id = n) is distinct from (moment = 'trashed')
       or (select folder_id from public.notes where id = n)
          is distinct from (case when moment = 'moved up' then f else g end) then
      raise exception 'FAIL: the note with an image was not % with its folder', moment;
    end if;
    if not exists (select 1 from public.images
                    where id = img and note_id = n and missing_since is null and gone_at is null) then
      raise exception 'FAIL: the image left its note when it was %', moment;
    end if;
  end loop;
end $$;

-- Every live item sits in a live folder of its own workspace ---------------------------------------------

reset role;
do $$
begin
  if exists (
    select 1 from (
      select folder_id, workspace_id from public.notes where trashed_at is null and folder_id is not null
      union all
      select folder_id, workspace_id from public.docs where trashed_at is null and folder_id is not null
    ) i join public.folders f on f.id = i.folder_id
    where f.deleted_at is not null or f.workspace_id is distinct from i.workspace_id
  ) then
    raise exception 'FAIL: a live item sits in a deleted folder or one of another workspace';
  end if;
  if exists (select 1 from public.folders c join public.folders p on p.id = c.parent_id
              where c.deleted_at is null and p.deleted_at is not null) then
    raise exception 'FAIL: a live folder sits in a deleted one';
  end if;
end $$;

rollback;
