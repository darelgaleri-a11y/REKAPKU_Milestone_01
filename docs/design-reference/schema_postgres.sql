-- REKAPKU initial PostgreSQL/Supabase schema baseline.
-- Run in development first. Add and test strict RLS policies before production.
create extension if not exists pgcrypto;

create type public.app_role as enum ('owner','admin','reviewer','inputter','viewer');
create type public.transaction_type as enum ('income','expense');
create type public.transaction_status as enum ('draft','confirmed','void');
create type public.import_status as enum ('processing','needs_review','approved','rejected','failed');
create type public.review_status as enum ('pending','approved','rejected','needs_review');

create table public.organizations (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 timezone text not null default 'Asia/Jakarta',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 organization_id uuid not null references public.organizations(id),
 display_name text not null,
 role public.app_role not null default 'inputter',
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.business_units (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 name text not null,
 category text,
 description text,
 is_active boolean not null default true,
 sort_order integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (organization_id,name)
);
create table public.unit_aliases (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 business_unit_id uuid not null references public.business_units(id) on delete cascade,
 alias text not null,
 normalized_alias text not null,
 created_at timestamptz not null default now(),
 unique (organization_id,normalized_alias)
);
create table public.whatsapp_imports (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 created_by uuid references public.profiles(id),
 source_type text not null check (source_type in ('paste','txt_file')),
 raw_text text,
 content_hash text not null,
 parser_version text not null,
 status public.import_status not null default 'processing',
 imported_at timestamptz not null default now(),
 approved_at timestamptz,
 approved_by uuid references public.profiles(id),
 metadata jsonb not null default '{}'::jsonb
);
create index whatsapp_imports_org_hash_idx on public.whatsapp_imports(organization_id,content_hash);

create table public.source_messages (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 import_id uuid not null references public.whatsapp_imports(id) on delete cascade,
 message_index integer not null,
 sent_at timestamptz,
 sender_label text,
 body text not null,
 source_line_start integer,
 source_line_end integer,
 message_hash text not null,
 created_at timestamptz not null default now(),
 unique(import_id,message_index)
);
create index source_messages_import_idx on public.source_messages(import_id);

create table public.import_items (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 import_id uuid not null references public.whatsapp_imports(id) on delete cascade,
 source_message_id uuid references public.source_messages(id) on delete set null,
 business_unit_id uuid references public.business_units(id),
 occurred_on date,
 type public.transaction_type not null default 'income',
 amount bigint check(amount is null or amount >= 0),
 special_status text check(special_status is null or special_status in ('holiday','closed','no_report','not_applicable')),
 raw_value text,
 confidence numeric(5,4) check(confidence is null or (confidence >= 0 and confidence <= 1)),
 review_status public.review_status not null default 'pending',
 review_note text,
 reviewed_by uuid references public.profiles(id),
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);
create index import_items_review_idx on public.import_items(organization_id,review_status,occurred_on);

create table public.transactions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 business_unit_id uuid not null references public.business_units(id),
 occurred_on date not null,
 type public.transaction_type not null,
 amount bigint not null check(amount >= 0),
 category text,
 payment_method text,
 description text,
 status public.transaction_status not null default 'confirmed',
 source_type text not null check(source_type in ('whatsapp','manual','import_file')),
 import_id uuid references public.whatsapp_imports(id),
 import_item_id uuid unique references public.import_items(id),
 source_message_id uuid references public.source_messages(id),
 idempotency_key text,
 version integer not null default 1 check(version > 0),
 created_by uuid references public.profiles(id),
 updated_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 deleted_at timestamptz
);
create index transactions_org_date_idx on public.transactions(organization_id,occurred_on) where deleted_at is null;
create index transactions_org_unit_date_idx on public.transactions(organization_id,business_unit_id,occurred_on) where deleted_at is null;
create unique index transactions_idempotency_idx on public.transactions(organization_id,idempotency_key) where idempotency_key is not null;

create table public.audit_logs (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 actor_id uuid references public.profiles(id),
 entity_type text not null,
 entity_id uuid not null,
 action text not null,
 before_data jsonb,
 after_data jsonb,
 reason text,
 created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs(organization_id,entity_type,entity_id,created_at desc);

create table public.device_sessions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 device_label text,
 last_seen_at timestamptz,
 revoked_at timestamptz,
 created_at timestamptz not null default now()
);
create table public.period_locks (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 period_start date not null,
 period_end date not null,
 locked_by uuid references public.profiles(id),
 locked_at timestamptz not null default now(),
 reason text,
 check(period_end >= period_start),
 unique(organization_id,period_start,period_end)
);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create trigger org_updated before update on public.organizations
for each row execute function public.set_updated_at();
create trigger profile_updated before update on public.profiles
for each row execute function public.set_updated_at();
create trigger unit_updated before update on public.business_units
for each row execute function public.set_updated_at();
create trigger transaction_updated before update on public.transactions
for each row execute function public.set_updated_at();

-- Enable RLS. Do not expose tables until strict policies have been added and tested.
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.business_units enable row level security;
alter table public.unit_aliases enable row level security;
alter table public.whatsapp_imports enable row level security;
alter table public.source_messages enable row level security;
alter table public.import_items enable row level security;
alter table public.transactions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.device_sessions enable row level security;
alter table public.period_locks enable row level security;

-- PRODUCTION BLOCKER:
-- Add policies using auth.uid() -> profiles.organization_id for every table.
-- Prevent users from changing their own role or organization_id.
-- Restrict audit_logs to controlled insert/read paths; no client UPDATE/DELETE.
-- Restrict raw chat to approved roles and apply retention policy.
-- Never place Supabase service_role key in frontend code.


-- AI analysis history. Store only minimized aggregate metrics, never raw WhatsApp chat.
create table public.analysis_runs (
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
create index analysis_runs_org_period_idx
 on public.analysis_runs(organization_id, period_start, period_end, created_at desc);

create table public.analysis_insights (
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
create index analysis_insights_run_idx
 on public.analysis_insights(analysis_run_id, created_at);

alter table public.analysis_runs enable row level security;
alter table public.analysis_insights enable row level security;

-- PRODUCTION BLOCKER:
-- Add strict SELECT/INSERT policies for analysis_runs and analysis_insights
-- scoped to the user's organization and role.
-- Cloud AI requests must pass through a backend gateway that checks consent.
-- Never expose AI provider keys or service_role keys to browser clients.
