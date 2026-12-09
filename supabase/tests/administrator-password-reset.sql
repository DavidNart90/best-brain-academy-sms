-- Rollback-only proof for the Auth update sequence used by administrator-provision.
begin;

do $$
declare
  actor uuid := gen_random_uuid();
  target uuid := gen_random_uuid();
  actor_session uuid := gen_random_uuid();
  target_session uuid := gen_random_uuid();
  actor_email text := 'reset-actor-' || actor || '@example.invalid';
  target_email text := 'reset-target-' || target || '@example.invalid';
  reset_metadata jsonb := jsonb_build_object('school_password_reset', jsonb_build_object(
    'actorId', actor, 'sessionId', actor_session, 'email', target_email
  ));
begin
  if has_function_privilege('anon', 'public.authorize_staff_password_reset(uuid,text)', 'EXECUTE')
    or has_function_privilege('authenticated', 'private.finalize_staff_password_reset()', 'EXECUTE') then
    raise exception 'Password reset privileges are too broad.';
  end if;

  insert into auth.users (id, email, encrypted_password)
  values (actor, actor_email, 'synthetic-hash'), (target, target_email, 'original-synthetic-hash');
  update public.profiles set status = 'active', must_change_password = false
  where id in (actor, target);
  insert into public.user_roles (user_id, role_code)
  values (actor, 'SUPER_ADMIN'), (target, 'ACCOUNTANT');
  insert into auth.sessions (id, user_id) values (actor_session, actor), (target_session, target);

  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', target, 'role', 'authenticated', 'session_id', target_session
  )::text, true);
  if public.authorize_staff_password_reset(actor, actor_email) is not null then
    raise exception 'A non-Super Administrator authorized a reset.';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', actor, 'role', 'authenticated', 'session_id', actor_session
  )::text, true);
  if public.authorize_staff_password_reset(target, target_email) is distinct from actor_session
    or public.authorize_staff_password_reset(actor, actor_email) is not null
    or public.authorize_staff_password_reset(target, actor_email) is not null then
    raise exception 'Super Administrator reset authorization is incorrect.';
  end if;

  delete from auth.sessions where id = actor_session;
  if public.authorize_staff_password_reset(target, target_email) is not null then
    raise exception 'A revoked Super Administrator session authorized a reset.';
  end if;
  insert into auth.sessions (id, user_id) values (actor_session, actor);

  begin
    update auth.users set raw_app_meta_data = reset_metadata where id = target;
    raise exception 'A reset marker was accepted without a password change.';
  exception when invalid_parameter_value then
    null;
  end;

  begin
    update auth.users set encrypted_password = 'rejected-synthetic-hash' where id = target;
    update auth.users set raw_app_meta_data = reset_metadata || jsonb_build_object(
      'school_password_reset', jsonb_build_object('actorId', target, 'sessionId', target_session, 'email', target_email)
    ) where id = target;
    raise exception 'An unauthorized credential update was accepted.';
  exception when insufficient_privilege then
    null;
  end;

  if (select encrypted_password from auth.users where id = target) <> 'original-synthetic-hash' then
    raise exception 'A failed reset left a modified credential.';
  end if;

  update auth.users set encrypted_password = 'temporary-synthetic-hash' where id = target;
  update auth.users set raw_app_meta_data = reset_metadata where id = target;

  if not (select must_change_password from public.profiles where id = target)
    or exists (select 1 from auth.sessions where user_id = target)
    or not exists (select 1 from auth.sessions where id = actor_session)
    or exists (select 1 from auth.users where id = target and raw_app_meta_data ? 'school_password_reset')
    or not exists (
      select 1 from public.audit_logs
      where actor_user_id = actor and entity_id = target::text
        and new_values = '{"event":"password_reset","mustChangePassword":true}'::jsonb
    ) then
    raise exception 'The reset did not atomically flag the profile, revoke sessions and log the change.';
  end if;

  insert into auth.sessions (id, user_id) values (target_session, target);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', target, 'role', 'authenticated', 'session_id', target_session
  )::text, true);
  if private.has_permission('dashboard.read') then
    raise exception 'A temporary password granted workspace permissions.';
  end if;

  update auth.users set encrypted_password = 'replacement-synthetic-hash' where id = target;
  if (select must_change_password from public.profiles where id = target)
    or not private.has_permission('dashboard.read') then
    raise exception 'Replacing the temporary password did not restore access.';
  end if;
end;
$$;

rollback;
