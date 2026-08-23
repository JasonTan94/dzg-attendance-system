-- v2 restructure: fixed 14 classes, one assignment per person per year,
-- shared Saturday sessions, meal bookings tied to sessions.
-- Run AFTER 0001/0002. Drops the old generic class model (no production data yet).

-- ── Drop old model ────────────────────────────────────────
drop table if exists public.attendance cascade;
drop table if exists public.enrollments cascade;
drop table if exists public.class_teachers cascade;
drop table if exists public.classes cascade;
drop table if exists public.class_types cascade;
drop table if exists public.meal_bookings cascade;
drop table if exists public.meal_sessions cascade;

-- ── Courses & the 14 fixed classes ────────────────────────
create table public.courses (
  id   serial primary key,
  name text unique not null
);
insert into public.courses (name) values
  ('弟子規'), ('太上感應篇'), ('了凡四訓'), ('十善業道經'), ('無量壽經'), ('朱子治家格言');

create table public.classes (
  id         serial primary key,
  name       text unique not null,
  category   text not null check (category in ('家長班', '孩子班')),
  course_id  int not null references public.courses (id),
  path_order int,               -- 1-5 for the parents' course path, null for kids
  active     boolean not null default true
);

insert into public.classes (name, category, course_id, path_order)
select c.name, c.category, co.id, c.path_order
from (values
  ('愛班',     '家長班', '弟子規',       1),
  ('仁班',     '家長班', '太上感應篇',   2),
  ('福班',     '家長班', '了凡四訓',     3),
  ('和班',     '家長班', '十善業道經',   4),
  ('平班',     '家長班', '無量壽經',     5),
  ('孝一二班',   '孩子班', '弟子規',     null),
  ('悌忠一二班', '孩子班', '弟子規',     null),
  ('信一二班',   '孩子班', '弟子規',     null),
  ('禮一二班',   '孩子班', '弟子規',     null),
  ('義一二班',   '孩子班', '弟子規',     null),
  ('廉一二班',   '孩子班', '弟子規',     null),
  ('恥一二班',   '孩子班', '弟子規',     null),
  ('了凡班',     '孩子班', '了凡四訓',   null),
  ('啟志班',     '孩子班', '朱子治家格言', null)
) as c(name, category, course, path_order)
join public.courses co on co.name = c.course;

-- ── Teachers, assignments, sessions ───────────────────────
create table public.class_teachers (
  class_id   int not null references public.classes (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  year       int not null,
  primary key (class_id, profile_id, year)
);

create table public.assignments (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  class_id   int not null references public.classes (id),
  year       int not null,
  assigned_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  primary key (profile_id, year)      -- exactly 1 class per member per year
);

create table public.class_sessions (
  id           serial primary key,
  session_date date not null unique,  -- Saturdays; shared by all 14 classes
  status       text not null default 'scheduled'
               check (status in ('scheduled', 'cancelled', 'done')),
  meal_cutoff  timestamptz,           -- bookings close here (e.g. Friday 12pm)
  note         text
);

create table public.attendance (
  session_id  int not null references public.class_sessions (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  status      text not null check (status in ('出席', '缺席', '請假')),
  marked_by   uuid references public.profiles (id),
  marked_at   timestamptz not null default now(),
  primary key (session_id, profile_id)
);

create table public.meal_bookings (
  session_id int not null references public.class_sessions (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  qty        int not null check (qty >= 0),
  created_at timestamptz not null default now(),
  primary key (session_id, profile_id)
);

-- ── Profile additions for the verify-info first login ─────
alter table public.profiles
  add column if not exists phone text,
  add column if not exists phone_country text default '+60',
  add column if not exists must_change_password boolean not null default true,
  add column if not exists info_verified_at timestamptz;

insert into public.app_settings (key, value)
  values ('current_year', to_jsonb(extract(year from now())::int))
  on conflict (key) do nothing;

-- ── RLS ───────────────────────────────────────────────────
alter table public.courses        enable row level security;
alter table public.classes        enable row level security;
alter table public.class_teachers enable row level security;
alter table public.assignments    enable row level security;
alter table public.class_sessions enable row level security;
alter table public.attendance     enable row level security;
alter table public.meal_bookings  enable row level security;

-- reference data: all signed-in read; admin writes
create policy "read courses"  on public.courses  for select using (auth.uid() is not null);
create policy "read classes"  on public.classes  for select using (auth.uid() is not null);
create policy "read sessions" on public.class_sessions for select using (auth.uid() is not null);
create policy "admin courses"  on public.courses  for all using (public.is_admin()) with check (public.is_admin());
create policy "admin classes"  on public.classes  for all using (public.is_admin()) with check (public.is_admin());
create policy "admin sessions" on public.class_sessions for all using (public.is_admin()) with check (public.is_admin());

-- class_teachers: everyone can see who teaches (roster headers); admin manages
create policy "read class teachers" on public.class_teachers for select using (auth.uid() is not null);
create policy "admin class teachers" on public.class_teachers for all
  using (public.is_admin()) with check (public.is_admin());

-- helper: is the current user a teacher of this class this year?
create or replace function public.teaches_class(p_class_id int, p_year int) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from class_teachers
                  where class_id = p_class_id and profile_id = auth.uid() and year = p_year) $$;

-- assignments: own family read; teachers read their class; admin manages
create policy "read family assignments" on public.assignments for select
  using (
    profile_id in (select id from public.profiles where family_id = public.current_family_id())
    or public.teaches_class(class_id, year)
    or public.is_admin()
  );
create policy "admin assignments" on public.assignments for all
  using (public.is_admin()) with check (public.is_admin());

-- attendance: own family read; teachers of the member's class mark; admin all
create or replace function public.can_mark(p_profile uuid, p_session int) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (
     select 1
     from assignments a
     join class_sessions cs on cs.id = p_session
     where a.profile_id = p_profile
       and a.year = extract(year from cs.session_date)::int
       and public.teaches_class(a.class_id, a.year)
   ) or public.is_admin() $$;

create policy "read family attendance" on public.attendance for select
  using (
    profile_id in (select id from public.profiles where family_id = public.current_family_id())
    or public.can_mark(profile_id, session_id)
  );
create policy "mark attendance"   on public.attendance for insert with check (public.can_mark(profile_id, session_id));
create policy "update attendance" on public.attendance for update using (public.can_mark(profile_id, session_id));

-- meals: own family read/write; 膳食組 + admin read all
create policy "read meal bookings" on public.meal_bookings for select
  using (
    profile_id in (select id from public.profiles where family_id = public.current_family_id())
    or public.is_meal_team() or public.is_admin()
  );
create policy "book meals" on public.meal_bookings for insert
  with check (profile_id in (select id from public.profiles where family_id = public.current_family_id()));
create policy "update own bookings" on public.meal_bookings for update
  using (profile_id in (select id from public.profiles where family_id = public.current_family_id()));

-- ── Utility: generate all Saturdays for a year ────────────
create or replace function public.generate_saturdays(p_year int) returns int
language plpgsql security definer set search_path = public as $$
declare d date; n int := 0;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  d := make_date(p_year, 1, 1);
  d := d + ((6 - extract(dow from d)::int + 7) % 7);   -- first Saturday
  while extract(year from d)::int = p_year loop
    insert into class_sessions (session_date, meal_cutoff)
      values (d, (d - 1)::timestamptz + interval '12 hours')  -- Friday 12pm cutoff
      on conflict (session_date) do nothing;
    n := n + 1;
    d := d + 7;
  end loop;
  return n;
end $$;
