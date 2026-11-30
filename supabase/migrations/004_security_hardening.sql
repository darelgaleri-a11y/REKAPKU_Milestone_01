-- REKAPKU M07: tenant isolation and role-based RLS hardening.
-- Prerequisites: schema_postgres.sql, 002_ai_analysis.sql, 003_cloud_ai_gateway.sql.
-- Apply to staging first. No permissive public/anon policies are created.

create or replace function public.current_rekapku_org_id()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p.organization_id
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true
  limit 1
$$;

create or replace function public.current_rekapku_role()
returns public.app_role
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true
  limit 1
$$;

create or replace function public.rekapku_is_active_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.organization_id = target_org
      and p.is_active = true
  )
$$;

create or replace function public.rekapku_has_role(allowed_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(public.current_rekapku_role() = any(allowed_roles), false)
$$;

revoke all on function public.current_rekapku_org_id() from public, anon;
revoke all on function public.current_rekapku_role() from public, anon;
revoke all on function public.rekapku_is_active_member(uuid) from public, anon;
revoke all on function public.rekapku_has_role(public.app_role[]) from public, anon;
grant execute on function public.current_rekapku_org_id() to authenticated, service_role;
grant execute on function public.current_rekapku_role() to authenticated, service_role;
grant execute on function public.rekapku_is_active_member(uuid) to authenticated, service_role;
grant execute on function public.rekapku_has_role(public.app_role[]) to authenticated, service_role;

-- Remove earlier broad/partial policies so this migration is the single policy baseline.
do $$
declare policy_row record;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'organizations','profiles','business_units','unit_aliases',
        'whatsapp_imports','source_messages','import_items','transactions',
        'audit_logs','device_sessions','period_locks',
        'analysis_runs','analysis_insights','cloud_ai_consents','cloud_ai_usage'
      )
  loop
    execute format('drop policy if exists %I on %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  end loop;
end $$;

-- Explicitly remove anonymous access and rebuild the authenticated grants.
revoke all on public.organizations, public.profiles, public.business_units,
  public.unit_aliases, public.whatsapp_imports, public.source_messages,
  public.import_items, public.transactions, public.audit_logs,
  public.device_sessions, public.period_locks, public.analysis_runs,
  public.analysis_insights, public.cloud_ai_consents, public.cloud_ai_usage
from anon, authenticated;

grant select on public.organizations to authenticated;
grant select on public.profiles to authenticated;

grant select, insert, update on public.business_units to authenticated;
grant select, insert, update on public.unit_aliases to authenticated;

-- Raw WhatsApp imports, message bodies, and parser evidence are local-only in M07.
-- Keep the tables for future controlled server workflows, but do not grant browser access.
revoke all on public.whatsapp_imports, public.source_messages, public.import_items from anon, authenticated;

grant select, insert, update on public.transactions to authenticated;
-- Ledger rows are soft-deleted; physical DELETE is never granted.
grant select on public.audit_logs to authenticated;
grant select on public.device_sessions to authenticated;
grant update (last_seen_at) on public.device_sessions to authenticated;
grant select, insert on public.period_locks to authenticated;

grant select on public.analysis_runs, public.analysis_insights to authenticated;
grant select, insert, update on public.cloud_ai_consents to authenticated;
-- cloud_ai_usage is service-role-only.

-- Organization and profile identity.
create policy organizations_same_tenant_read on public.organizations
for select to authenticated
using (id = public.current_rekapku_org_id());

create policy profiles_self_read on public.profiles
for select to authenticated
using (id = auth.uid() and is_active = true);
-- No client INSERT/UPDATE/DELETE on profiles. Provisioning is an admin operation.

-- Master data.
create policy business_units_org_read on public.business_units
for select to authenticated
using (organization_id = public.current_rekapku_org_id());

create policy business_units_org_insert on public.business_units
for insert to authenticated
with check (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
);

create policy business_units_org_update on public.business_units
for update to authenticated
using (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
)
with check (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
);

create policy unit_aliases_org_read on public.unit_aliases
for select to authenticated
using (organization_id = public.current_rekapku_org_id());

create policy unit_aliases_org_insert on public.unit_aliases
for insert to authenticated
with check (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
);

create policy unit_aliases_org_update on public.unit_aliases
for update to authenticated
using (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
)
with check (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
);

-- Raw WhatsApp import tables intentionally have no browser policies or grants in M07.
-- Parser evidence, sender labels, and raw message bodies remain on the local device.

-- Financial ledger: insert by inputters; correction/review by reviewer/admin/owner.
create policy transactions_org_read on public.transactions
for select to authenticated
using (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin','reviewer','inputter','viewer']::public.app_role[])
);

create policy transactions_org_insert on public.transactions
for insert to authenticated
with check (
  organization_id = public.current_rekapku_org_id()
  and created_by = auth.uid()
  and public.rekapku_has_role(array['owner','admin','inputter']::public.app_role[])
);

create policy transactions_org_update on public.transactions
for update to authenticated
using (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin','reviewer']::public.app_role[])
)
with check (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin','reviewer']::public.app_role[])
);

-- Audit is append-only. Authenticated clients can read, but cannot write or delete.
create policy audit_logs_org_read on public.audit_logs
for select to authenticated
using (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin','reviewer']::public.app_role[])
);

-- Users can view only their own registered devices; session management is self-service.
create policy device_sessions_self_read on public.device_sessions
for select to authenticated
using (
  user_id = auth.uid()
  and public.rekapku_is_active_member(public.current_rekapku_org_id())
);

create policy device_sessions_self_heartbeat on public.device_sessions
for update to authenticated
using (user_id = auth.uid() and public.rekapku_is_active_member(public.current_rekapku_org_id()))
with check (user_id = auth.uid() and public.rekapku_is_active_member(public.current_rekapku_org_id()));

-- Period close is an owner/admin operation.
create policy period_locks_org_read on public.period_locks
for select to authenticated
using (organization_id = public.current_rekapku_org_id());

create policy period_locks_org_insert on public.period_locks
for insert to authenticated
with check (
  organization_id = public.current_rekapku_org_id()
  and locked_by = auth.uid()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
);

-- Cloud AI history is read-only to users; writes are performed by the trusted gateway.
create policy analysis_runs_org_read on public.analysis_runs
for select to authenticated
using (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin','reviewer','viewer']::public.app_role[])
);

create policy analysis_insights_org_read on public.analysis_insights
for select to authenticated
using (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin','reviewer','viewer']::public.app_role[])
);

create policy cloud_ai_consents_org_read on public.cloud_ai_consents
for select to authenticated
using (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_is_active_member(organization_id)
);

create policy cloud_ai_consents_org_insert on public.cloud_ai_consents
for insert to authenticated
with check (
  organization_id = public.current_rekapku_org_id()
  and consented_by = auth.uid()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
);

create policy cloud_ai_consents_org_update on public.cloud_ai_consents
for update to authenticated
using (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
)
with check (
  organization_id = public.current_rekapku_org_id()
  and public.rekapku_has_role(array['owner','admin']::public.app_role[])
);

-- Keep privileged tables inaccessible to browser roles.
revoke all on public.cloud_ai_usage from anon, authenticated;
revoke insert, update, delete on public.audit_logs from anon, authenticated;
revoke insert, update, delete on public.analysis_runs, public.analysis_insights from anon, authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;

comment on function public.current_rekapku_org_id() is 'M07: active tenant id derived only from authenticated profile.';
comment on function public.current_rekapku_role() is 'M07: active role derived only from authenticated profile.';
comment on table public.audit_logs is 'Append-only audit history; no browser update/delete grant.';


-- Defense in depth: audit rows are append-only even for privileged application roles.
create or replace function public.prevent_rekapku_audit_mutation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  raise exception 'REKAPKU_AUDIT_APPEND_ONLY';
end;
$$;

revoke all on function public.prevent_rekapku_audit_mutation() from public, anon, authenticated;
drop trigger if exists audit_logs_append_only on public.audit_logs;
create trigger audit_logs_append_only
before update or delete on public.audit_logs
for each row execute function public.prevent_rekapku_audit_mutation();


-- Tenant relationship integrity: foreign keys must never cross organization boundaries.
-- These checks run in a SECURITY DEFINER trigger so parent-row RLS cannot hide
-- a cross-tenant reference from the integrity check.
create or replace function public.rekapku_validate_tenant_references()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_table_name = 'unit_aliases' then
    if not exists (
      select 1 from public.business_units b
      where b.id = new.business_unit_id and b.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: unit_aliases.business_unit_id'; end if;

  elsif tg_table_name = 'whatsapp_imports' then
    if new.created_by is not null and not exists (
      select 1 from public.profiles p where p.id = new.created_by and p.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: whatsapp_imports.created_by'; end if;
    if new.approved_by is not null and not exists (
      select 1 from public.profiles p where p.id = new.approved_by and p.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: whatsapp_imports.approved_by'; end if;
    if tg_op = 'UPDATE' and (
      new.id is distinct from old.id
      or new.organization_id is distinct from old.organization_id
      or new.created_by is distinct from old.created_by
    ) then raise exception 'REKAPKU_IMPORT_IDENTITY_IMMUTABLE'; end if;
    if tg_op = 'UPDATE' and auth.role() = 'authenticated'
       and (
         new.status is distinct from old.status
         or new.approved_at is distinct from old.approved_at
         or new.approved_by is distinct from old.approved_by
       ) then
      -- The existing approved_by field records the last human review actor
      -- for both approval and rejection state transitions.
      if new.status not in ('approved', 'rejected')
         or new.approved_by is distinct from auth.uid()
         or new.approved_at is null then
        raise exception 'REKAPKU_IMPORT_APPROVER_MUST_MATCH_ACTOR';
      end if;
    end if;

  elsif tg_table_name = 'source_messages' then
    if not exists (
      select 1 from public.whatsapp_imports i
      where i.id = new.import_id and i.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: source_messages.import_id'; end if;

  elsif tg_table_name = 'import_items' then
    if not exists (
      select 1 from public.whatsapp_imports i
      where i.id = new.import_id and i.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: import_items.import_id'; end if;
    if new.source_message_id is not null and not exists (
      select 1 from public.source_messages s
      where s.id = new.source_message_id and s.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: import_items.source_message_id'; end if;
    if new.business_unit_id is not null and not exists (
      select 1 from public.business_units b
      where b.id = new.business_unit_id and b.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: import_items.business_unit_id'; end if;
    if tg_op = 'UPDATE' and (
      new.id is distinct from old.id
      or new.organization_id is distinct from old.organization_id
      or new.import_id is distinct from old.import_id
      or new.source_message_id is distinct from old.source_message_id
    ) then raise exception 'REKAPKU_IMPORT_ITEM_IDENTITY_IMMUTABLE'; end if;
    if tg_op = 'UPDATE' and auth.role() = 'authenticated'
       and (
         new.review_status is distinct from old.review_status
         or new.reviewed_at is distinct from old.reviewed_at
         or new.reviewed_by is distinct from old.reviewed_by
       ) then
      if new.review_status not in ('approved', 'rejected', 'needs_review')
         or new.reviewed_by is distinct from auth.uid()
         or new.reviewed_at is null then
        raise exception 'REKAPKU_IMPORT_REVIEWER_MUST_MATCH_ACTOR';
      end if;
    end if;

  elsif tg_table_name = 'transactions' then
    if new.created_by is not null and not exists (
      select 1 from public.profiles p
      where p.id = new.created_by and p.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: transactions.created_by'; end if;
    if new.updated_by is not null and not exists (
      select 1 from public.profiles p
      where p.id = new.updated_by and p.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: transactions.updated_by'; end if;
    if not exists (
      select 1 from public.business_units b
      where b.id = new.business_unit_id and b.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: transactions.business_unit_id'; end if;
    if new.import_id is not null and not exists (
      select 1 from public.whatsapp_imports i
      where i.id = new.import_id and i.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: transactions.import_id'; end if;
    if new.import_item_id is not null and not exists (
      select 1 from public.import_items i
      where i.id = new.import_item_id and i.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: transactions.import_item_id'; end if;
    if new.source_message_id is not null and not exists (
      select 1 from public.source_messages s
      where s.id = new.source_message_id and s.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: transactions.source_message_id'; end if;

  elsif tg_table_name = 'audit_logs' then
    if new.actor_id is not null and not exists (
      select 1 from public.profiles p where p.id = new.actor_id and p.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: audit_logs.actor_id'; end if;

  elsif tg_table_name = 'period_locks' then
    if new.locked_by is not null and not exists (
      select 1 from public.profiles p where p.id = new.locked_by and p.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: period_locks.locked_by'; end if;

  elsif tg_table_name = 'analysis_runs' then
    if new.requested_by is not null and not exists (
      select 1 from public.profiles p where p.id = new.requested_by and p.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: analysis_runs.requested_by'; end if;

  elsif tg_table_name = 'analysis_insights' then
    if not exists (
      select 1 from public.analysis_runs r
      where r.id = new.analysis_run_id and r.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: analysis_insights.analysis_run_id'; end if;

  elsif tg_table_name = 'cloud_ai_consents' then
    if new.consented_by is not null and not exists (
      select 1 from public.profiles p where p.id = new.consented_by and p.organization_id = new.organization_id
    ) then raise exception 'REKAPKU_CROSS_TENANT_REFERENCE: cloud_ai_consents.consented_by'; end if;
  end if;
  return new;
end;
$$;

revoke all on function public.rekapku_validate_tenant_references() from public, anon, authenticated;

drop trigger if exists unit_aliases_tenant_integrity on public.unit_aliases;
create trigger unit_aliases_tenant_integrity before insert or update on public.unit_aliases
for each row execute function public.rekapku_validate_tenant_references();
drop trigger if exists whatsapp_imports_tenant_integrity on public.whatsapp_imports;
create trigger whatsapp_imports_tenant_integrity before insert or update on public.whatsapp_imports
for each row execute function public.rekapku_validate_tenant_references();
drop trigger if exists source_messages_tenant_integrity on public.source_messages;
create trigger source_messages_tenant_integrity before insert or update on public.source_messages
for each row execute function public.rekapku_validate_tenant_references();
drop trigger if exists import_items_tenant_integrity on public.import_items;
create trigger import_items_tenant_integrity before insert or update on public.import_items
for each row execute function public.rekapku_validate_tenant_references();
drop trigger if exists transactions_tenant_integrity on public.transactions;
create trigger transactions_tenant_integrity before insert or update on public.transactions
for each row execute function public.rekapku_validate_tenant_references();
drop trigger if exists audit_logs_tenant_integrity on public.audit_logs;
create trigger audit_logs_tenant_integrity before insert on public.audit_logs
for each row execute function public.rekapku_validate_tenant_references();
drop trigger if exists period_locks_tenant_integrity on public.period_locks;
create trigger period_locks_tenant_integrity before insert or update on public.period_locks
for each row execute function public.rekapku_validate_tenant_references();
drop trigger if exists analysis_runs_tenant_integrity on public.analysis_runs;
create trigger analysis_runs_tenant_integrity before insert on public.analysis_runs
for each row execute function public.rekapku_validate_tenant_references();
drop trigger if exists analysis_insights_tenant_integrity on public.analysis_insights;
create trigger analysis_insights_tenant_integrity before insert on public.analysis_insights
for each row execute function public.rekapku_validate_tenant_references();
drop trigger if exists cloud_ai_consents_tenant_integrity on public.cloud_ai_consents;
create trigger cloud_ai_consents_tenant_integrity before insert or update on public.cloud_ai_consents
for each row execute function public.rekapku_validate_tenant_references();


-- Normalize legacy cloud rows to the stable transaction UUID idempotency key before
-- enforcing that invariant for all future browser writes.
update public.transactions
   set idempotency_key = id::text
 where idempotency_key is null;

-- Database-level period lock enforcement and protection against physical ledger deletion.
create or replace function public.rekapku_guard_transaction_mutation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'REKAPKU_PHYSICAL_DELETE_BLOCKED: use soft delete';
  end if;

  if tg_op = 'UPDATE' and (
    new.id is distinct from old.id
    or new.organization_id is distinct from old.organization_id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'REKAPKU_TRANSACTION_IDENTITY_IMMUTABLE';
  end if;

  if new.idempotency_key is distinct from new.id::text then
    raise exception 'REKAPKU_TRANSACTION_IDEMPOTENCY_KEY_MUST_MATCH_ID';
  end if;
  if tg_op = 'INSERT' and new.version <> 1 then
    raise exception 'REKAPKU_TRANSACTION_INITIAL_VERSION_MUST_BE_ONE';
  end if;

  if tg_op = 'INSERT' and auth.role() = 'authenticated'
     and (new.created_by is distinct from auth.uid() or new.updated_by is distinct from auth.uid()) then
    raise exception 'REKAPKU_TRANSACTION_CREATOR_MUST_MATCH_ACTOR';
  end if;
  if tg_op = 'UPDATE' and auth.role() = 'authenticated'
     and new.updated_by is distinct from auth.uid() then
    raise exception 'REKAPKU_TRANSACTION_UPDATER_MUST_MATCH_ACTOR';
  end if;

  if exists (
    select 1 from public.period_locks l
    where l.organization_id = new.organization_id
      and new.occurred_on between l.period_start and l.period_end
  ) then
    raise exception 'REKAPKU_PERIOD_LOCKED: transaction date is locked';
  end if;

  if tg_op = 'UPDATE' and exists (
    select 1 from public.period_locks l
    where l.organization_id = old.organization_id
      and old.occurred_on between l.period_start and l.period_end
  ) then
    raise exception 'REKAPKU_PERIOD_LOCKED: existing transaction date is locked';
  end if;
  return new;
end;
$$;

revoke all on function public.rekapku_guard_transaction_mutation() from public, anon, authenticated;
drop trigger if exists transactions_period_and_delete_guard on public.transactions;
create trigger transactions_period_and_delete_guard
before insert or update or delete on public.transactions
for each row execute function public.rekapku_guard_transaction_mutation();

-- Keep cloud audit append-only and capture database-side ledger changes.
create or replace function public.rekapku_audit_transaction_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  audit_action text;
  before_snapshot jsonb;
  after_snapshot jsonb;
  audit_reason text;
begin
  audit_reason := coalesce(nullif(current_setting('rekapku.audit_reason', true), ''), 'Database-enforced audit event');
  if tg_op = 'INSERT' then
    audit_action := 'created';
    before_snapshot := null;
    after_snapshot := to_jsonb(new);
  else
    audit_action := 'updated';
    before_snapshot := to_jsonb(old);
    after_snapshot := to_jsonb(new);
  end if;

  insert into public.audit_logs (
    organization_id, actor_id, entity_type, entity_id, action,
    before_data, after_data, reason
  ) values (
    new.organization_id, auth.uid(), 'transaction', new.id, audit_action,
    before_snapshot, after_snapshot, audit_reason
  );
  return new;
end;
$$;

revoke all on function public.rekapku_audit_transaction_change() from public, anon, authenticated;
drop trigger if exists transactions_audit_after_change on public.transactions;
create trigger transactions_audit_after_change
after insert or update on public.transactions
for each row execute function public.rekapku_audit_transaction_change();


-- Serialize period-lock creation and reject overlapping ranges per organization.
create or replace function public.rekapku_guard_period_lock_overlap()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.organization_id::text));
  if exists (
    select 1 from public.period_locks p
    where p.organization_id = new.organization_id
      and p.id is distinct from new.id
      and daterange(p.period_start, p.period_end, '[]')
          && daterange(new.period_start, new.period_end, '[]')
  ) then
    raise exception 'REKAPKU_PERIOD_LOCK_OVERLAP';
  end if;
  return new;
end;
$$;

revoke all on function public.rekapku_guard_period_lock_overlap() from public, anon, authenticated;
drop trigger if exists period_locks_no_overlap on public.period_locks;
create trigger period_locks_no_overlap
before insert on public.period_locks
for each row execute function public.rekapku_guard_period_lock_overlap();

-- Period lock and unlock actions are audited by the database.
create or replace function public.rekapku_audit_period_lock_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  lock_row public.period_locks%rowtype;
  audit_action text;
  audit_reason text;
begin
  if tg_op = 'INSERT' then
    lock_row := new;
    audit_action := 'period_locked';
  else
    lock_row := old;
    audit_action := 'period_unlocked';
  end if;
  audit_reason := coalesce(nullif(current_setting('rekapku.audit_reason', true), ''), nullif(lock_row.reason, ''), 'Period lock state changed');
  insert into public.audit_logs (
    organization_id, actor_id, entity_type, entity_id, action,
    before_data, after_data, reason
  ) values (
    lock_row.organization_id, auth.uid(), 'period_lock', lock_row.id, audit_action,
    case when tg_op = 'DELETE' then to_jsonb(lock_row) else null end,
    case when tg_op = 'INSERT' then to_jsonb(lock_row) else null end,
    audit_reason
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.rekapku_audit_period_lock_change() from public, anon, authenticated;
drop trigger if exists period_locks_audit_after_change on public.period_locks;
create trigger period_locks_audit_after_change
after insert or delete on public.period_locks
for each row execute function public.rekapku_audit_period_lock_change();

-- Period unlocks require an explicit reason; browser clients cannot DELETE directly.
create or replace function public.unlock_rekapku_period_lock(p_lock_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  target public.period_locks%rowtype;
begin
  if auth.uid() is null
    or not public.rekapku_is_active_member(public.current_rekapku_org_id())
    or not public.rekapku_has_role(array['owner','admin']::public.app_role[]) then
    raise exception 'REKAPKU_PERIOD_UNLOCK_FORBIDDEN';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 or length(p_reason) > 500 then
    raise exception 'REKAPKU_PERIOD_UNLOCK_REASON_REQUIRED';
  end if;
  select * into target
    from public.period_locks
   where id = p_lock_id
     and organization_id = public.current_rekapku_org_id()
   for update;
  if not found then raise exception 'REKAPKU_PERIOD_LOCK_NOT_FOUND'; end if;
  perform set_config('rekapku.audit_reason', btrim(p_reason), true);
  delete from public.period_locks where id = target.id;
end;
$$;

revoke all on function public.unlock_rekapku_period_lock(uuid,text) from public, anon;
grant execute on function public.unlock_rekapku_period_lock(uuid,text) to authenticated;


-- Consent attribution is security-sensitive: a browser cannot claim another user granted consent.
-- Re-consent records the currently authenticated admin; revocation preserves the original grantor.
create or replace function public.rekapku_guard_cloud_ai_consent_actor()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.role() = 'authenticated' then
    if tg_op = 'INSERT' and new.consented_by is distinct from auth.uid() then
      raise exception 'REKAPKU_CONSENT_ACTOR_MUST_MATCH_USER';
    end if;
    if tg_op = 'UPDATE' then
      if new.organization_id is distinct from old.organization_id then
        raise exception 'REKAPKU_CONSENT_ORGANIZATION_IMMUTABLE';
      end if;
      if new.enabled and new.consented_by is distinct from auth.uid() then
        raise exception 'REKAPKU_CONSENT_ACTOR_MUST_MATCH_USER';
      end if;
      if not new.enabled and new.consented_by is distinct from old.consented_by then
        raise exception 'REKAPKU_CONSENT_GRANTOR_IMMUTABLE_ON_REVOCATION';
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.rekapku_guard_cloud_ai_consent_actor() from public, anon, authenticated;
drop trigger if exists cloud_ai_consent_actor_guard on public.cloud_ai_consents;
create trigger cloud_ai_consent_actor_guard
before insert or update on public.cloud_ai_consents
for each row execute function public.rekapku_guard_cloud_ai_consent_actor();
