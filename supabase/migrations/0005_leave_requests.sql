-- 請假申請: students/parents notify the teacher before class.
-- Teacher sees the request on the attendance screen; bulk-mark turns
-- requesters into 請假 automatically.

create table public.leave_requests (
  session_id int not null references public.class_sessions (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  reason     text,
  created_by uuid references public.profiles (id),   -- parent may submit for a child
  created_at timestamptz not null default now(),
  primary key (session_id, profile_id)
);

alter table public.leave_requests enable row level security;

-- family submits/reads own; teachers of the member's class + admin read
create policy "family manage leave" on public.leave_requests for all
  using (profile_id in (select id from public.profiles where family_id = public.current_family_id()))
  with check (profile_id in (select id from public.profiles where family_id = public.current_family_id()));

create policy "teachers read leave" on public.leave_requests for select
  using (public.can_mark(profile_id, session_id));
