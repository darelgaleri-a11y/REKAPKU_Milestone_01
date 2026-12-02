-- Migration 002: AI analysis history
-- Run after the initial REKAPKU schema migration.
create table if not exists public.analysis_runs (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 requested_by uuid references public.profiles(id),
 period_start date not null,
 period_end date not null,
 comparison_start date,
 comparison_end date,
 filters jsonb not null default '{}'::jsonb,
 engine_type text not null check (engine_type in ('local_rules','local_stats','cloud_llm')),
 model_name text,
 prompt_version text,
 dataset_hash text not null,
 status text not null default 'queued'
   check (status in ('queued','running','completed','failed','insufficient_data')),
 metrics_snapshot jsonb not null default '{}'::jsonb,
 consent_record jsonb,
 created_at timestamptz not null default now(),
 completed_at timestamptz,
 check (period_end >= period_start)
);
create index if not exists analysis_runs_org_period_idx
 on public.analysis_runs(organization_id, period_start, period_end, created_at desc);

create table if not exists public.analysis_insights (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 analysis_run_id uuid not null references public.analysis_runs(id) on delete cascade,
 insight_type text not null check (insight_type in
  ('trend','comparison','anomaly','contribution','coverage','forecast','recommendation')),
 title text not null,
 summary text not null,
 severity text not null default 'info' check (severity in ('info','watch','important')),
 confidence numeric(5,4) check (confidence is null or (confidence >= 0 and confidence <= 1)),
 evidence jsonb not null default '{}'::jsonb,
 recommendation jsonb not null default '{}'::jsonb,
 limitations text,
 feedback text check (feedback is null or feedback in ('helpful','not_accurate')),
 created_at timestamptz not null default now()
);
create index if not exists analysis_insights_run_idx
 on public.analysis_insights(analysis_run_id, created_at);

alter table public.analysis_runs enable row level security;
alter table public.analysis_insights enable row level security;

-- Add strict tenant- and role-scoped RLS policies before exposing these tables.
-- Do not create a permissive public policy.
