-- REKAPKU M06: optional Cloud AI consent, usage guard and analysis access.
-- Prerequisites: initial schema_postgres.sql and database/migrations/002_ai_analysis.sql.
create table if not exists public.cloud_ai_consents (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  consented_by uuid not null references public.profiles(id),
  policy_version text not null,
  scopes jsonb not null default '[]'::jsonb,
  enabled boolean not null default false,
  consented_at timestamptz not null default now(),
  revoked_at timestamptz,
  updated_at timestamptz not null default now(),
  check (not enabled or revoked_at is null)
);
create index if not exists cloud_ai_consents_enabled_idx
  on public.cloud_ai_consents(organization_id) where enabled = true;

create table if not exists public.cloud_ai_usage (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_at timestamptz not null default now(),
  model_name text not null,
  prompt_version text not null,
  dataset_hash text not null
);
create index if not exists cloud_ai_usage_user_time_idx
  on public.cloud_ai_usage(user_id, requested_at desc);

alter table public.cloud_ai_consents enable row level security;
alter table public.cloud_ai_usage enable row level security;

-- Authenticated users may read only their own profile row. Role/tenant writes
-- remain a trusted provisioning operation, never a self-service update.
drop policy if exists "profiles_self_read" on public.profiles;
create policy "profiles_self_read" on public.profiles
for select to authenticated using (id = auth.uid());

drop policy if exists "cloud_ai_consent_org_select" on public.cloud_ai_consents;
create policy "cloud_ai_consent_org_select" on public.cloud_ai_consents
for select to authenticated using (
  exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.organization_id = cloud_ai_consents.organization_id
      and p.is_active = true)
);
drop policy if exists "cloud_ai_consent_admin_insert" on public.cloud_ai_consents;
create policy "cloud_ai_consent_admin_insert" on public.cloud_ai_consents
for insert to authenticated with check (
  consented_by = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid()
      and p.organization_id = cloud_ai_consents.organization_id
      and p.is_active = true and p.role in ('owner','admin'))
);
drop policy if exists "cloud_ai_consent_admin_update" on public.cloud_ai_consents;
create policy "cloud_ai_consent_admin_update" on public.cloud_ai_consents
for update to authenticated using (
  exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.organization_id = cloud_ai_consents.organization_id
      and p.is_active = true and p.role in ('owner','admin'))
) with check (
  exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.organization_id = cloud_ai_consents.organization_id
      and p.is_active = true and p.role in ('owner','admin'))
);
-- Usage rows are service-role only. No client policies are intentionally defined.

drop policy if exists "analysis_runs_org_read" on public.analysis_runs;
create policy "analysis_runs_org_read" on public.analysis_runs
for select to authenticated using (
  exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.organization_id = analysis_runs.organization_id and p.is_active = true
      and p.role in ('owner','admin','reviewer','viewer'))
);
drop policy if exists "analysis_insights_org_read" on public.analysis_insights;
create policy "analysis_insights_org_read" on public.analysis_insights
for select to authenticated using (
  exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.organization_id = analysis_insights.organization_id and p.is_active = true
      and p.role in ('owner','admin','reviewer','viewer'))
);

create or replace function public.set_analysis_feedback(p_insight_id uuid, p_feedback text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_feedback not in ('helpful','not_accurate') then
    raise exception 'Feedback tidak valid';
  end if;
  update public.analysis_insights i
     set feedback = p_feedback
   where i.id = p_insight_id
     and exists (select 1 from public.profiles p
       where p.id = auth.uid() and p.organization_id = i.organization_id and p.is_active = true
         and p.role in ('owner','admin','reviewer','viewer'));
  if not found then raise exception 'Insight tidak ditemukan atau akses ditolak'; end if;
end;
$$;
revoke all on function public.set_analysis_feedback(uuid,text) from public;
grant execute on function public.set_analysis_feedback(uuid,text) to authenticated;


-- Atomic per-user rolling-window reservation. Edge Function calls this before provider invocation.
create or replace function public.reserve_cloud_ai_usage(
  p_organization_id uuid,
  p_user_id uuid,
  p_model_name text,
  p_prompt_version text,
  p_dataset_hash text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  request_count integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Akses ditolak';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_user_id::text));
  select count(*) into request_count
    from public.cloud_ai_usage
   where user_id = p_user_id
     and requested_at >= now() - interval '24 hours';
  if request_count >= 20 then
    raise exception 'CLOUD_AI_DAILY_LIMIT';
  end if;
  insert into public.cloud_ai_usage(organization_id,user_id,model_name,prompt_version,dataset_hash)
  values (p_organization_id,p_user_id,p_model_name,p_prompt_version,p_dataset_hash);
end;
$$;
revoke all on function public.reserve_cloud_ai_usage(uuid,uuid,text,text,text) from public;
grant execute on function public.reserve_cloud_ai_usage(uuid,uuid,text,text,text) to service_role;
