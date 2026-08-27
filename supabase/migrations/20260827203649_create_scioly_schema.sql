-- ─────────────────────────────────────────────────────────────────────────
-- Bridgeland SciOly portal — core schema
--
-- Points are modelled as one row per transaction rather than a JSON array on
-- the member. The old Firestore shape rewrote the whole history array on every
-- edit, so two officers grading at the same time silently clobbered each other.
-- ─────────────────────────────────────────────────────────────────────────

create extension if not exists "pgcrypto";

-- Keeps updated_at honest without the app having to remember.
-- (Later hardened to SECURITY INVOKER in 20260827204748.)
create or replace function set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── Roster ────────────────────────────────────────────────────────────────
create table public.members (
  s_number       text primary key check (s_number ~ '^[0-9]{6,7}$'),
  name           text not null default '',
  position       text not null default 'Member',
  grade          smallint,
  email          text,
  baseline_hours numeric(6,2) not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create trigger members_updated_at
  before update on public.members
  for each row execute function set_updated_at();

-- ── Points ledger ─────────────────────────────────────────────────────────
create table public.point_transactions (
  id          uuid primary key default gen_random_uuid(),
  s_number    text not null references public.members(s_number) on delete cascade,
  occurred_on date not null default current_date,
  reason      text not null check (length(trim(reason)) > 0),
  points      integer not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index point_transactions_s_number_idx on public.point_transactions (s_number);
create index point_transactions_occurred_on_idx on public.point_transactions (occurred_on desc);

create trigger point_transactions_updated_at
  before update on public.point_transactions
  for each row execute function set_updated_at();

-- Totals are derived, never stored, so they cannot drift from the ledger.
create view public.member_totals
with (security_invoker = true)
as
select
  m.s_number,
  m.name,
  m.position,
  coalesce(sum(t.points), 0)::integer as total_points,
  count(t.id)::integer                as transaction_count
from public.members m
left join public.point_transactions t on t.s_number = m.s_number
group by m.s_number, m.name, m.position;

-- ── Secretary content ─────────────────────────────────────────────────────
create table public.meeting_links (
  id           uuid primary key default gen_random_uuid(),
  meeting_date date,
  title        text not null default '',
  slides_url   text not null default '',
  minutes_url  text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.signup_links (
  id         uuid primary key default gen_random_uuid(),
  title      text not null default '',
  category   text not null default 'Tournament',
  url        text not null default '',
  event_date date,
  status     text not null default 'Open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.deadlines (
  id         uuid primary key default gen_random_uuid(),
  title      text not null default '',
  due_date   date,
  category   text not null default 'Tournament',
  notes      text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Study captain content ─────────────────────────────────────────────────
create table public.notes (
  id          uuid primary key default gen_random_uuid(),
  title       text not null default '',
  event       text not null default '',
  season      text not null default '',
  author      text not null default '',
  description text not null default '',
  url         text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.practice_tests (
  id         uuid primary key default gen_random_uuid(),
  title      text not null default '',
  difficulty text not null default 'Regional',
  year       text not null default '',
  url        text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Study hours ───────────────────────────────────────────────────────────
create table public.study_hours (
  id          uuid primary key default gen_random_uuid(),
  s_number    text references public.members(s_number) on delete set null,
  member_name text not null default '',
  logged_on   date not null default current_date,
  duration    numeric(5,2) not null default 0 check (duration >= 0),
  event       text not null default '',
  notes       text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index study_hours_member_name_idx on public.study_hours (member_name);

-- ── Officer file metadata (blobs live in Storage) ─────────────────────────
create table public.officer_files (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  size         bigint not null default 0,
  mime_type    text not null default 'application/octet-stream',
  storage_path text not null unique,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- updated_at triggers for the content tables
create trigger meeting_links_updated_at   before update on public.meeting_links   for each row execute function set_updated_at();
create trigger signup_links_updated_at    before update on public.signup_links    for each row execute function set_updated_at();
create trigger deadlines_updated_at       before update on public.deadlines       for each row execute function set_updated_at();
create trigger notes_updated_at           before update on public.notes           for each row execute function set_updated_at();
create trigger practice_tests_updated_at  before update on public.practice_tests  for each row execute function set_updated_at();
create trigger study_hours_updated_at     before update on public.study_hours     for each row execute function set_updated_at();
create trigger officer_files_updated_at   before update on public.officer_files   for each row execute function set_updated_at();
