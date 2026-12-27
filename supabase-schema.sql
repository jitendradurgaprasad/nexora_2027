-- Optional Supabase table if you connect Supabase for persistent cloud storage
create table if not exists public.nexora_students (
  roll_no text primary key,
  email text not null,
  name text not null,
  department text not null default 'SOET',
  year text not null default '1st Year',
  fees_status text not null default 'UNPAID',
  fee_amount integer not null default 800,
  pass_id text,
  scanned boolean not null default false,
  scanned_at timestamptz,
  updated_at timestamptz not null default now()
);
