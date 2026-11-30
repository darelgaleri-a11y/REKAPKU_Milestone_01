-- REKAPKU M07: cloud sync session primitives and optimistic version guard.
-- Apply AFTER 004_security_hardening.sql.
-- Tenant-scoped RLS, transaction identity guards, period locks, and append-only
-- audit are already established by migration 004_security_hardening.sql.

-- A signed-in user may register only a device session belonging to themselves.
drop policy if exists device_sessions_self_insert on public.device_sessions;
create policy device_sessions_self_insert on public.device_sessions
for insert to authenticated
with check (
  user_id = auth.uid()
  and public.rekapku_is_active_member(public.current_rekapku_org_id())
);
grant insert on public.device_sessions to authenticated;

-- The client may heartbeat its own session (the existing M07 hardening migration
-- grants UPDATE(last_seen_at) only). Revocation itself is performed through RPC.
create or replace function public.touch_rekapku_device_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.rekapku_is_active_member(public.current_rekapku_org_id()) then
    raise exception 'REKAPKU_DEVICE_SESSION_FORBIDDEN';
  end if;
  update public.device_sessions
     set last_seen_at = now()
   where id = p_session_id
     and user_id = auth.uid()
     and revoked_at is null;
  if not found then raise exception 'REKAPKU_DEVICE_SESSION_REVOKED_OR_NOT_FOUND'; end if;
end;
$$;

create or replace function public.revoke_rekapku_device_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.rekapku_is_active_member(public.current_rekapku_org_id()) then
    raise exception 'REKAPKU_DEVICE_SESSION_FORBIDDEN';
  end if;
  update public.device_sessions
     set revoked_at = coalesce(revoked_at, now())
   where id = p_session_id
     and user_id = auth.uid();
  if not found then raise exception 'REKAPKU_DEVICE_SESSION_NOT_FOUND'; end if;
end;
$$;

revoke all on function public.touch_rekapku_device_session(uuid) from public, anon;
revoke all on function public.revoke_rekapku_device_session(uuid) from public, anon;
grant execute on function public.touch_rekapku_device_session(uuid) to authenticated;
grant execute on function public.revoke_rekapku_device_session(uuid) to authenticated;

-- Cloud transaction updates must increment the version exactly once. The existing
-- 004 migration already protects immutable identity, tenant references, period
-- locks, actor attribution, and server-side audit snapshots.
create or replace function public.rekapku_guard_sync_version()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.version <> old.version + 1 then
    raise exception 'REKAPKU_TRANSACTION_VERSION_MUST_INCREMENT_BY_ONE';
  end if;
  return new;
end;
$$;

revoke all on function public.rekapku_guard_sync_version() from public, anon, authenticated;
drop trigger if exists transactions_sync_version_guard on public.transactions;
create trigger transactions_sync_version_guard
before update on public.transactions
for each row execute function public.rekapku_guard_sync_version();

comment on function public.touch_rekapku_device_session(uuid) is
  'Updates last_seen_at only for the authenticated user own active device session.';
comment on function public.revoke_rekapku_device_session(uuid) is
  'Revokes one device session owned by the authenticated user; revocation is irreversible from browser SQL privileges.';


-- Device registration and revocation are auditable without storing device tokens.
create or replace function public.rekapku_audit_device_session_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  target_org uuid;
  audit_action text;
  before_snapshot jsonb;
  after_snapshot jsonb;
begin
  select organization_id into target_org from public.profiles where id = new.user_id and is_active = true;
  if target_org is null then raise exception 'REKAPKU_DEVICE_SESSION_PROFILE_REQUIRED'; end if;
  if tg_op = 'INSERT' then
    audit_action := 'device_session_registered';
    before_snapshot := null;
    after_snapshot := jsonb_build_object('id',new.id,'user_id',new.user_id,'device_label',new.device_label,'created_at',new.created_at);
  elsif old.revoked_at is null and new.revoked_at is not null then
    audit_action := 'device_session_revoked';
    before_snapshot := jsonb_build_object('id',old.id,'user_id',old.user_id,'device_label',old.device_label,'revoked_at',old.revoked_at);
    after_snapshot := jsonb_build_object('id',new.id,'user_id',new.user_id,'device_label',new.device_label,'revoked_at',new.revoked_at);
  else
    return new;
  end if;
  insert into public.audit_logs(organization_id,actor_id,entity_type,entity_id,action,before_data,after_data,reason)
  values(target_org,auth.uid(),'device_session',new.id,audit_action,before_snapshot,after_snapshot,
    case when audit_action = 'device_session_revoked' then 'Device session revoked by its owner' else 'Device session registered' end);
  return new;
end;
$$;
revoke all on function public.rekapku_audit_device_session_change() from public, anon, authenticated;
drop trigger if exists device_sessions_audit_after_change on public.device_sessions;
create trigger device_sessions_audit_after_change
after insert or update of revoked_at on public.device_sessions
for each row execute function public.rekapku_audit_device_session_change();
