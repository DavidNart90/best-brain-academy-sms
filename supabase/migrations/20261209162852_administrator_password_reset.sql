-- Gate application permissions during both initial setup and password recovery.
create or replace function private.has_permission(requested_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.is_active_staff()) and exists (
    select 1
    from public.profiles profile
    join public.user_roles assignment on assignment.user_id = profile.id
    join public.role_permissions permission on permission.role_code = assignment.role_code
    where profile.id = (select auth.uid())
      and not profile.must_change_password
      and permission.permission_code = requested_permission
  );
$$;

create function private.can_reset_staff_password(
  p_actor_id uuid,
  p_session_id uuid,
  p_target_id uuid,
  p_confirmed_email text
)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_actor_id <> p_target_id, false)
    and exists (
      select 1
      from auth.sessions session
      join public.profiles actor on actor.id = session.user_id
      join public.user_roles assignment on assignment.user_id = actor.id
      join public.role_permissions permission on permission.role_code = assignment.role_code
      where session.id = p_session_id
        and actor.id = p_actor_id
        and actor.status = 'active'
        and not actor.must_change_password
        and assignment.role_code = 'SUPER_ADMIN'
        and permission.permission_code = 'administrators.manage'
        and (session.not_after is null or session.not_after > now())
    )
    and exists (
      select 1
      from public.administrator_accounts account
      join public.profiles target on target.id = account.user_id
      where target.id = p_target_id
        and target.status = 'active'
        and lower(account.email) = p_confirmed_email
        and exists (select 1 from public.user_roles assignment where assignment.user_id = target.id)
    );
$$;

revoke all on function private.can_reset_staff_password(uuid, uuid, uuid, text)
  from public, anon, authenticated;

-- The Edge Function fails closed until the migration is present.
create function public.authorize_staff_password_reset(p_target_id uuid, p_confirmed_email text)
returns uuid language sql stable security definer set search_path = '' as $$
  select session_id
  from (select (auth.jwt()->>'session_id')::uuid as session_id) session
  where private.can_reset_staff_password(auth.uid(), session_id, p_target_id, p_confirmed_email);
$$;

revoke all on function public.authorize_staff_password_reset(uuid, text)
  from public, anon, authenticated;
grant execute on function public.authorize_staff_password_reset(uuid, text) to authenticated;

create function private.finalize_staff_password_reset()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  reset_context jsonb := new.raw_app_meta_data->'school_password_reset';
  actor_id uuid := (reset_context->>'actorId')::uuid;
  session_id uuid := (reset_context->>'sessionId')::uuid;
  confirmed_email text := reset_context->>'email';
begin
  if lower(new.email) is distinct from confirmed_email
    or not private.can_reset_staff_password(actor_id, session_id, new.id, confirmed_email) then
    raise exception using errcode = '42501', message = 'Staff password reset is not authorized.';
  end if;

  -- Auth updates the password before app metadata within the same transaction.
  -- The existing password trigger timestamps that write. Roll everything back
  -- if the marker arrives without a password change in this transaction.
  update public.profiles
  set must_change_password = true
  where id = new.id and status = 'active' and password_changed_at = transaction_timestamp();

  if not found then
    raise exception using errcode = '22023', message = 'A matching Auth password update is required.';
  end if;

  delete from auth.sessions where user_id = new.id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
  values (actor_id, 'update', 'administrator_account', new.id::text,
    jsonb_build_object('event', 'password_reset', 'mustChangePassword', true));

  new.raw_app_meta_data := new.raw_app_meta_data - 'school_password_reset';
  return new;
end;
$$;

revoke all on function private.finalize_staff_password_reset() from public, anon, authenticated;

create trigger on_auth_staff_password_reset
before update of raw_app_meta_data on auth.users
for each row when (new.raw_app_meta_data ? 'school_password_reset')
execute function private.finalize_staff_password_reset();
