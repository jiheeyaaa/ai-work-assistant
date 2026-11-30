-- AI Work Assistant MVP: meetings, decisions, and tasks.
-- Dates are stored as PostgreSQL DATE values (API representation: YYYY-MM-DD).

create type public.task_status as enum ('대기', '진행 중', '완료');

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) > 0),
  summary text,
  source_content text,
  created_at timestamptz not null default now()
);

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  content text not null check (length(btrim(content)) > 0),
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  assignee text,
  due_date date,
  status public.task_status not null default '대기',
  created_at timestamptz not null default now()
);

alter table public.meetings enable row level security;
alter table public.decisions enable row level security;
alter table public.tasks enable row level security;

create index decisions_meeting_id_idx on public.decisions(meeting_id);
create index tasks_meeting_id_idx on public.tasks(meeting_id);
create index tasks_status_idx on public.tasks(status);
create index tasks_due_date_idx on public.tasks(due_date) where due_date is not null;

-- RLS policy is intentionally not defined until the app's authentication and
-- workspace ownership rules are decided. Add policies before exposing these
-- tables through a client using an untrusted role.
