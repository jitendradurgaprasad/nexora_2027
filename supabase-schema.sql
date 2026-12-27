-- NEXORA 2K27 Supabase Postgres Schema
-- Only accessed server-side via SUPABASE_SERVICE_ROLE_KEY (RLS enabled with no public anon/authenticated policies)
create table if not exists public.nexora_students (
  roll_no text primary key,
  email text not null,
  name text not null,
  department text not null default 'SOET',
  year integer not null default 1 check (year in (1, 2, 3)),
  fees_status text not null default 'UNPAID' check (fees_status in ('PAID', 'UNPAID')),
  fee_amount integer not null default 800 check (fee_amount in (800, 1000)),
  pass_id text unique,
  pass_downloaded boolean not null default false,
  pass_downloaded_at timestamptz,
  redownload_status text not null default 'NONE' check (redownload_status in ('NONE', 'PENDING', 'APPROVED', 'REJECTED')),
  redownload_requested_at timestamptz,
  scanned boolean not null default false,
  scanned_at timestamptz,
  scanned_by text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_nexora_students_year_roll on public.nexora_students (year, roll_no);

alter table public.nexora_students enable row level security;
revoke all on table public.nexora_students from anon, authenticated;

create table if not exists public.nexora_volunteers (
  email text primary key,
  added_by text not null default 'admin',
  created_at timestamptz not null default now()
);

alter table public.nexora_volunteers enable row level security;
revoke all on table public.nexora_volunteers from anon, authenticated;

create table if not exists public.nexora_sheets (
  sheet_id text primary key,
  file_name text not null,
  uploaded_by text not null default 'admin',
  uploaded_at timestamptz not null default now(),
  total_rows integer not null default 0,
  imported_count integer not null default 0,
  duplicates_skipped integer not null default 0,
  error_count integer not null default 0,
  rows_json jsonb not null default '[]'::jsonb
);

alter table public.nexora_sheets enable row level security;
revoke all on table public.nexora_sheets from anon, authenticated;
