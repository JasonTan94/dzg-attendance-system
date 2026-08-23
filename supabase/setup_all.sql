-- 弟子規家親共修班 — initial schema
-- Apply via Supabase SQL editor or `supabase db push`.

-- ─────────────────────────────────────────────
-- Core tables
-- ─────────────────────────────────────────────
create table public.families (
  family_id int primary key,            -- 家庭編號
  address   text,
  phone     text,
  remark    text
);

create table public.groups (
  id   serial primary key,
  name text unique not null             -- 膳食/秩序/電腦/系統/維修/衛生/攝影/交通/法寶…
);

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  member_id    int unique,              -- 學員編號
  family_id    int references public.families (family_id),
  name_en      text,                    -- 英文姓名
  name_zh      text,                    -- 中文姓名
  ic           varchar(20) unique not null, -- 新身份證號碼 (PII — RLS restricted)
  dob          date,
  relationship text,                    -- 家庭關係
  occupation   text,
  marriage     char(1) check (marriage in ('S','M','D')),
  rights       int not null default 0,  -- bitmask: 護法=1 組長=2 老師=4 管理員=8; 學生=baseline
  group_id     int references public.groups (id),
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  active       boolean not null default true,
  year_joined  int,
  created_at   timestamptz not null default now()
);

create table public.class_types (
  id         serial primary key,
  name       text unique not null,      -- 弟子規/太上感應篇/十善業道經/無量壽經…
  sort_order int not null default 0     -- course path order for parents
);

create table public.classes (
  id            serial primary key,
  class_type_id int not null references public.class_types (id),
  section       text not null,          -- 和/平/愛/孝/悌/忠/信/禮/義/廉/恥/仁/了/福…
  year          int not null,
  unique (class_type_id, section, year)
);

create table public.class_teachers (
  class_id   int not null references public.classes (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  primary key (class_id, profile_id)
);

create table public.enrollments (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  class_id   int not null references public.classes (id) on delete cascade,
  year       int not null,
  primary key (profile_id, class_id)
);

create table public.attendance (
  id           bigserial primary key,
  profile_id   uuid not null references public.profiles (id) on delete cascade,
  class_id     int not null references public.classes (id),
  session_date date not null,
  status       text not null check (status in ('出席','缺席','請假')),
  marked_by    uuid references public.profiles (id),
  unique (profile_id, class_id, session_date)
);

create table public.app_settings (
  key   text primary key,
  value jsonb not null
);
insert into public.app_settings (key, value) values ('registration_open', 'false');

-- Food ordering (ported from dzg-management)
create table public.meal_sessions (
  id         serial primary key,
  class_date date not null unique,
  cutoff     timestamptz not null,
  open       boolean not null default true
);

create table public.meal_bookings (
  id         bigserial primary key,
  session_id int not null references public.meal_sessions (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  qty        int not null check (qty >= 0),
  created_at timestamptz not null default now(),
  unique (session_id, profile_id)
);

-- ─────────────────────────────────────────────
-- Helper: current user's rights / family (avoids recursive RLS)
-- ─────────────────────────────────────────────
create or replace function public.current_rights() returns int
language sql stable security definer set search_path = public as
$$ select coalesce((select rights from profiles where id = auth.uid()), 0) $$;

create or replace function public.current_family_id() returns int
language sql stable security definer set search_path = public as
$$ select family_id from profiles where id = auth.uid() $$;

create or replace function public.is_admin() returns boolean
language sql stable as $$ select (public.current_rights() & 8) > 0 $$;

-- ─────────────────────────────────────────────
-- JWT custom claim: inject rights so the client can route dashboards
-- Enable in Dashboard → Authentication → Hooks → Custom Access Token
-- ─────────────────────────────────────────────
create or replace function public.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable as $$
declare
  claims jsonb := event -> 'claims';
  user_rights int;
begin
  select rights into user_rights from public.profiles
    where id = (event ->> 'user_id')::uuid;
  claims := jsonb_set(claims, '{rights}', to_jsonb(coalesce(user_rights, 0)));
  return jsonb_set(event, '{claims}', claims);
end $$;

grant execute on function public.custom_access_token_hook to supabase_auth_admin;

-- ─────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────
alter table public.families      enable row level security;
alter table public.groups        enable row level security;
alter table public.profiles     enable row level security;
alter table public.class_types  enable row level security;
alter table public.classes      enable row level security;
alter table public.class_teachers enable row level security;
alter table public.enrollments  enable row level security;
alter table public.attendance   enable row level security;
alter table public.app_settings enable row level security;
alter table public.meal_sessions enable row level security;
alter table public.meal_bookings enable row level security;

-- profiles: self + own family read; admin full
create policy "read own family profiles" on public.profiles for select
  using (id = auth.uid() or family_id = public.current_family_id() or public.is_admin());
create policy "update own profile" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid() and rights = (select rights from public.profiles where id = auth.uid()));
create policy "admin manage profiles" on public.profiles for all
  using (public.is_admin()) with check (public.is_admin());

-- families: own family read; admin full
create policy "read own family" on public.families for select
  using (family_id = public.current_family_id() or public.is_admin());
create policy "admin manage families" on public.families for all
  using (public.is_admin()) with check (public.is_admin());

-- reference data: readable by all signed-in users; admin writes
create policy "read groups"      on public.groups      for select using (auth.uid() is not null);
create policy "read class types" on public.class_types for select using (auth.uid() is not null);
create policy "read classes"     on public.classes     for select using (auth.uid() is not null);
create policy "admin manage groups"      on public.groups      for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage class types" on public.class_types for all using (public.is_admin()) with check (public.is_admin());
create policy "admin manage classes"     on public.classes     for all using (public.is_admin()) with check (public.is_admin());

-- class_teachers: teachers see own assignments; admin manages
create policy "read own teaching" on public.class_teachers for select
  using (profile_id = auth.uid() or public.is_admin());
create policy "admin manage class teachers" on public.class_teachers for all
  using (public.is_admin()) with check (public.is_admin());

-- enrollments: own family read; teachers read their classes; admin manages
create policy "read family enrollments" on public.enrollments for select
  using (
    profile_id in (select id from public.profiles where family_id = public.current_family_id())
    or exists (select 1 from public.class_teachers ct where ct.class_id = enrollments.class_id and ct.profile_id = auth.uid())
    or public.is_admin()
  );
create policy "admin manage enrollments" on public.enrollments for all
  using (public.is_admin()) with check (public.is_admin());

-- attendance: own family read; teachers read/write their classes; admin full
create policy "read family attendance" on public.attendance for select
  using (
    profile_id in (select id from public.profiles where family_id = public.current_family_id())
    or exists (select 1 from public.class_teachers ct where ct.class_id = attendance.class_id and ct.profile_id = auth.uid())
    or public.is_admin()
  );
create policy "teachers mark attendance" on public.attendance for insert
  with check (
    exists (select 1 from public.class_teachers ct where ct.class_id = attendance.class_id and ct.profile_id = auth.uid())
    or public.is_admin()
  );
create policy "teachers update attendance" on public.attendance for update
  using (
    exists (select 1 from public.class_teachers ct where ct.class_id = attendance.class_id and ct.profile_id = auth.uid())
    or public.is_admin()
  );

-- app_settings: everyone reads (registration gate on public form); admin writes
create policy "read settings" on public.app_settings for select using (true);
create policy "admin write settings" on public.app_settings for update
  using (public.is_admin()) with check (public.is_admin());

-- meals: sessions readable by all; bookings own family; 膳食組(長) + admin read all
create policy "read meal sessions" on public.meal_sessions for select using (auth.uid() is not null);
create policy "admin manage meal sessions" on public.meal_sessions for all
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.is_meal_team() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from profiles p join groups g on g.id = p.group_id
     where p.id = auth.uid() and g.name = '膳食' and (p.rights & 3) > 0
   ) $$;

create policy "read meal bookings" on public.meal_bookings for select
  using (
    profile_id in (select id from public.profiles where family_id = public.current_family_id())
    or public.is_meal_team() or public.is_admin()
  );
create policy "book own family meals" on public.meal_bookings for insert
  with check (profile_id = auth.uid());
create policy "update own booking" on public.meal_bookings for update
  using (profile_id = auth.uid());

-- ─────────────────────────────────────────────
-- 簡→繁 enforcement note:
-- Postgres has no built-in OpenCC. Enforce conversion in the Edge Function
-- that handles registration/profile writes (opencc-js on Deno), or install
-- a conversion mapping table later. Client converts live for UX only.
-- ─────────────────────────────────────────────

-- Seed reference data
insert into public.class_types (name, sort_order) values
  ('弟子規', 1), ('太上感應篇', 2), ('十善業道經', 3), ('無量壽經', 4);

insert into public.groups (name) values
  ('膳食'), ('秩序'), ('電腦'), ('系統'), ('維修'),
  ('衛生'), ('攝影'), ('交通'), ('法寶');  -- trim per customer confirmation
-- Registration flow support:
-- new users sign up (auth) then insert their own pending profile row.

create policy "self insert pending profile" on public.profiles for insert
  with check (
    id = auth.uid()
    and status = 'pending'
    and rights = 0            -- cannot self-assign privileges
    and family_id is null     -- family assigned by admin during review
  );

-- Anonymous visitors must see the registration gate before signing up.
drop policy if exists "read settings" on public.app_settings;
create policy "read settings" on public.app_settings for select using (true);

-- Note: also disable email confirmation in Dashboard → Authentication → Providers
-- → Email (accounts use synthetic @dzg.internal addresses that can't receive mail),
-- and keep "Allow new users to sign up" ON while registration season is open.

-- ─────────────────────────────────────────────
-- Bootstrap: open registration so you can create the first account
-- ─────────────────────────────────────────────
update public.app_settings set value = 'true' where key = 'registration_open';

-- AFTER registering yourself in the app, run this line (replace with your IC)
-- to become the first admin with full rights (護法1+組長2+老師4+管理員8 = 15):
-- update public.profiles set status = 'approved', rights = 15 where ic = 'YOUR_IC_HERE';
