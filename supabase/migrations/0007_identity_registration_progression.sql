-- 0007 — Identity decoupling, IC as the unique key, registration + auto-advance.
--
-- Answers these product decisions:
--   * IC is mandatory and unique at registration; it is the member key, not the login key.
--   * A profile no longer requires an auth.users row. One account may act for a whole family.
--   * Login methods are soft (passkey / Apple / Google / OTP). No passwords.
--   * Auto-advance produces a SUGGESTION only. Admin confirms. Parents may request an override.
--   * 孝一二班 → 孝二班. Kids' path gets a real ladder. 平班 is terminal for parents.
--   * 護法 / 老師 capabilities are per-account, never shared across a family.
--
-- Run after 0006.

-- ══════════════════════════════════════════════════════════
-- 1. Decouple profiles from auth.users
-- ══════════════════════════════════════════════════════════
-- Previously profiles.id was BOTH the member PK and the auth user id. That
-- forced one login per member, which is wrong: kids, elderly parents and
-- members without a phone will never hold their own account.

alter table public.profiles
  drop constraint if exists profiles_id_fkey;

alter table public.profiles
  alter column id set default gen_random_uuid();

alter table public.profiles
  add column if not exists auth_user_id uuid references auth.users (id) on delete set null;

create unique index if not exists profiles_auth_user_id_key
  on public.profiles (auth_user_id) where auth_user_id is not null;

-- Backfill: existing rows were keyed by auth uid.
update public.profiles set auth_user_id = id
  where auth_user_id is null
    and exists (select 1 from auth.users u where u.id = public.profiles.id);

-- Passwords are gone. Nothing to force-change.
alter table public.profiles
  drop column if exists must_change_password;

-- Who is allowed to act on behalf of this family from this account.
-- 'self'    — can only see/edit their own profile row
-- 'family'  — can see/edit every profile sharing their family_id (default)
alter table public.profiles
  add column if not exists family_scope text not null default 'family'
    check (family_scope in ('self', 'family'));

-- ══════════════════════════════════════════════════════════
-- 2. Identity helpers — everything routes through auth_user_id now
-- ══════════════════════════════════════════════════════════
create or replace function public.current_profile_id() returns uuid
language sql stable security definer set search_path = public as
$$ select id from profiles where auth_user_id = auth.uid() limit 1 $$;

create or replace function public.current_rights() returns int
language sql stable security definer set search_path = public as
$$ select coalesce((select rights from profiles where auth_user_id = auth.uid()), 0) $$;

create or replace function public.current_family_id() returns int
language sql stable security definer set search_path = public as
$$ select family_id from profiles where auth_user_id = auth.uid() limit 1 $$;

-- The set of profiles the signed-in account may act for.
-- NOTE: this deliberately returns member data only. Staff capability
-- (護法 / 老師 / 組長 / 管理員) is NEVER inherited from a family member —
-- see public.acting_profile_id() below.
create or replace function public.family_profile_ids() returns setof uuid
language sql stable security definer set search_path = public as
$$
  select p.id
  from profiles p
  join profiles me on me.auth_user_id = auth.uid()
  where p.id = me.id
     or (me.family_scope = 'family'
         and me.family_id is not null
         and p.family_id = me.family_id)
$$;

-- Staff actions resolve to exactly one profile: the account holder.
create or replace function public.acting_profile_id() returns uuid
language sql stable security definer set search_path = public as
$$ select id from profiles where auth_user_id = auth.uid() limit 1 $$;

create or replace function public.is_admin() returns boolean
language sql stable as $$ select (public.current_rights() & 8) > 0 $$;

create or replace function public.is_teacher() returns boolean
language sql stable as $$ select (public.current_rights() & 4) > 0 $$;

create or replace function public.is_dharma_guardian() returns boolean  -- 護法
language sql stable as $$ select (public.current_rights() & 1) > 0 $$;

create or replace function public.is_meal_team() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from profiles p join groups g on g.id = p.group_id
     where p.auth_user_id = auth.uid() and g.name = '膳食' and (p.rights & 3) > 0
   ) $$;

-- JWT claim hook must follow the new mapping.
create or replace function public.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable as $$
declare
  claims jsonb := event -> 'claims';
  user_rights int;
  prof uuid;
  fam int;
begin
  select id, rights, family_id into prof, user_rights, fam
    from public.profiles
    where auth_user_id = (event ->> 'user_id')::uuid
    limit 1;
  claims := jsonb_set(claims, '{rights}',     to_jsonb(coalesce(user_rights, 0)));
  claims := jsonb_set(claims, '{profile_id}', coalesce(to_jsonb(prof), 'null'::jsonb));
  claims := jsonb_set(claims, '{family_id}',  coalesce(to_jsonb(fam),  'null'::jsonb));
  return jsonb_set(event, '{claims}', claims);
end $$;

grant execute on function public.custom_access_token_hook to supabase_auth_admin;

-- ══════════════════════════════════════════════════════════
-- 3. IC — mandatory, unique, and the source of truth for age
-- ══════════════════════════════════════════════════════════
-- Malaysian NRIC: YYMMDD-PB-###G (12 digits). We store digits only.

create or replace function public.normalize_ic(p_ic text) returns text
language sql immutable as
$$ select nullif(regexp_replace(coalesce(p_ic, ''), '[^0-9]', '', 'g'), '') $$;

create or replace function public.ic_is_valid(p_ic text) returns boolean
language plpgsql immutable as $$
declare d text := public.normalize_ic(p_ic);
begin
  if d is null or length(d) <> 12 then return false; end if;
  -- birth date portion must parse
  return public.ic_to_dob(d) is not null;
end $$;

create or replace function public.ic_to_dob(p_ic text) returns date
language plpgsql immutable as $$
declare
  d   text := public.normalize_ic(p_ic);
  yy  int; mm int; dd int; yr int;
  cutoff int := extract(year from current_date)::int % 100;
begin
  if d is null or length(d) <> 12 then return null; end if;
  yy := substr(d,1,2)::int; mm := substr(d,3,2)::int; dd := substr(d,5,2)::int;
  if mm < 1 or mm > 12 or dd < 1 or dd > 31 then return null; end if;
  -- Century inference: a YY above this year's YY must be 19xx.
  yr := case when yy > cutoff then 1900 + yy else 2000 + yy end;
  return make_date(yr, mm, dd);
exception when others then
  return null;
end $$;

create or replace function public.age_at(p_dob date, p_on date) returns int
language sql immutable as
$$ select case when p_dob is null then null
               else extract(year from age(p_on, p_dob))::int end $$;

-- Age computed from IC, falling back to the dob column.
create or replace function public.profile_age_on(p_profile uuid, p_on date) returns int
language sql stable security definer set search_path = public as
$$ select public.age_at(coalesce(public.ic_to_dob(p.ic), p.dob), p_on)
   from profiles p where p.id = p_profile $$;

-- Keep dob in sync with IC, and normalize IC on write.
create or replace function public.profiles_ic_sync() returns trigger
language plpgsql as $$
begin
  new.ic := public.normalize_ic(new.ic);
  if new.ic is null then
    raise exception '身份證號碼為必填 (IC is required)';
  end if;
  if not public.ic_is_valid(new.ic) then
    raise exception '身份證號碼格式不正確：%', new.ic;
  end if;
  new.dob := coalesce(public.ic_to_dob(new.ic), new.dob);
  return new;
end $$;

drop trigger if exists trg_profiles_ic_sync on public.profiles;
create trigger trg_profiles_ic_sync
  before insert or update of ic on public.profiles
  for each row execute function public.profiles_ic_sync();

-- IC uniqueness already exists from 0001 (profiles.ic unique not null). Reassert
-- it against the normalized form so "981226-07-5111" can't slip past "981226075111".
create unique index if not exists profiles_ic_normalized_key
  on public.profiles (public.normalize_ic(ic));

-- ══════════════════════════════════════════════════════════
-- 4. Login methods — soft auth only, tracked for nudging
-- ══════════════════════════════════════════════════════════
-- Supabase owns the credentials (auth.identities / passkey tables). This table
-- exists so the app can say "you only have OTP — add a passkey?" without
-- querying the auth schema from the client.

create table if not exists public.login_methods (
  id           bigserial primary key,
  profile_id   uuid not null references public.profiles (id) on delete cascade,
  method       text not null check (method in ('passkey','apple','google','phone_otp','email_otp')),
  label        text,                     -- e.g. "iPhone 15 的 Face ID"
  last_used_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (profile_id, method, label)
);

create index if not exists login_methods_profile_idx on public.login_methods (profile_id);

alter table public.login_methods enable row level security;

-- Login methods are per-account. A family member must NOT see or delete
-- another member's credentials, even inside the same family.
drop policy if exists "own login methods" on public.login_methods;
create policy "own login methods" on public.login_methods for all
  using (profile_id = public.acting_profile_id())
  with check (profile_id = public.acting_profile_id());
drop policy if exists "admin read login methods" on public.login_methods;
create policy "admin read login methods" on public.login_methods for select
  using (public.is_admin());

-- ══════════════════════════════════════════════════════════
-- 5. Class ladder — 孝一二班 → 孝二班, real progression metadata
-- ══════════════════════════════════════════════════════════
alter table public.classes
  add column if not exists min_years      int  not null default 1,   -- must stay ≥ N years
  add column if not exists min_age_years  int,                       -- gate on IC-derived age
  add column if not exists terminal       boolean not null default false,
  add column if not exists repeat_default boolean not null default false;

update public.classes set name = '孝二班' where name = '孝一二班';

-- Kids' ladder gets path_order. 孝二 is rung 1.
update public.classes c set path_order = v.ord
from (values
  ('孝二班',     1),
  ('悌忠一二班', 2),
  ('信一二班',   3),
  ('禮一二班',   4),
  ('義一二班',   5),
  ('廉一二班',   6),
  ('恥一二班',   7),
  ('了凡班',     8),
  ('啟志班',     9)
) as v(name, ord)
where c.name = v.name;

-- 了凡班: minimum two years before advancing.
update public.classes set min_years = 2 where name = '了凡班';

-- 啟志班: teenagers stay until they age out / go to university / request 愛班.
-- Terminal = auto-advance never moves them; admin moves them by hand.
update public.classes set terminal = true where name = '啟志班';

-- 平班 is the last 家長班. Default is to repeat; the parent may instead pick
-- any 家長班 on the registration form.
update public.classes set terminal = true, repeat_default = true where name = '平班';

-- Minimum age for 孝二班, checkable from IC. Stored as data so admin can change
-- it without a deploy. NULL on every other class = no age gate.
update public.classes set min_age_years = 6 where name = '孝二班';

create unique index if not exists classes_category_path_order_key
  on public.classes (category, path_order) where path_order is not null;

-- ══════════════════════════════════════════════════════════
-- 6. Auto-advance — suggestion only, never an automatic write
-- ══════════════════════════════════════════════════════════
-- Returns the class a member WOULD go to next year, plus a human-readable
-- reason. Nothing in this migration ever writes an assignment from it.

do $enum$ begin
  create type public.advance_reason as enum (
    'advance', 'repeat_min_years', 'repeat_terminal', 'entry_age_not_met',
    'entry_first_year', 'no_prior_assignment', 'manual_review'
  );
exception when duplicate_object then null;
end $enum$;

drop function if exists public.suggest_next_class(uuid, int);
create or replace function public.suggest_next_class(p_profile uuid, p_year int)
returns table (class_id int, class_name text, reason public.advance_reason, detail text)
language plpgsql stable security definer set search_path = public as $$
declare
  prev        record;
  years_in    int;
  nxt         record;
  age_on_start int;
  entry       record;
begin
  select a.class_id, a.year, c.name, c.category, c.path_order, c.min_years, c.terminal, c.repeat_default
    into prev
  from assignments a join classes c on c.id = a.class_id
  where a.profile_id = p_profile and a.year < p_year
  order by a.year desc limit 1;

  -- Age is measured on 1 Jan of the target year.
  age_on_start := public.profile_age_on(p_profile, make_date(p_year, 1, 1));

  -- ── Never been assigned: propose the entry class if old enough ──
  if prev is null then
    select c.id, c.name, c.min_age_years into entry
    from classes c where c.category = '孩子班' and c.path_order = 1 and c.active limit 1;

    if entry is null then
      return query select null::int, null::text, 'manual_review'::public.advance_reason,
                          '找不到入門班級'::text;
      return;
    end if;

    if entry.min_age_years is not null
       and (age_on_start is null or age_on_start < entry.min_age_years) then
      return query select null::int, null::text, 'entry_age_not_met'::public.advance_reason,
        format('未滿 %s 歲（%s 年 1 月 1 日為 %s 歲），暫隨家長上課',
               entry.min_age_years, p_year, coalesce(age_on_start::text, '未知'));
      return;
    end if;

    return query select entry.id, entry.name, 'entry_first_year'::public.advance_reason,
      format('首次分班，年齡符合 %s 歲門檻', entry.min_age_years);
    return;
  end if;

  -- ── Terminal class: stay put ──
  if prev.terminal then
    return query select prev.class_id, prev.name, 'repeat_terminal'::public.advance_reason,
      case when prev.repeat_default
        then format('%s 為最後一班，預設續讀，家長可於報名表改選任一家長班', prev.name)
        else format('%s 為最後一班，需由管理員手動安排', prev.name) end;
    return;
  end if;

  -- ── Minimum years not served ──
  select count(*)::int into years_in
  from assignments a where a.profile_id = p_profile and a.class_id = prev.class_id;

  if years_in < prev.min_years then
    return query select prev.class_id, prev.name, 'repeat_min_years'::public.advance_reason,
      format('%s 需修滿 %s 年，目前第 %s 年', prev.name, prev.min_years, years_in);
    return;
  end if;

  -- ── Normal advance ──
  select c.id, c.name into nxt
  from classes c
  where c.category = prev.category and c.path_order = prev.path_order + 1 and c.active
  limit 1;

  if nxt is null then
    return query select prev.class_id, prev.name, 'manual_review'::public.advance_reason,
      format('%s 之後無下一班，需人工確認', prev.name);
    return;
  end if;

  return query select nxt.id, nxt.name, 'advance'::public.advance_reason,
    format('由 %s 升上 %s', prev.name, nxt.name);
end $$;

-- ══════════════════════════════════════════════════════════
-- 7. Registrations — every member re-registers each year
-- ══════════════════════════════════════════════════════════
create table if not exists public.registrations (
  id                  bigserial primary key,
  profile_id          uuid not null references public.profiles (id) on delete cascade,
  year                int  not null,
  -- Shown to the parent BEFORE they fill the form, so they know the default.
  suggested_class_id  int  references public.classes (id),
  suggested_reason    text,
  -- Left blank = accept the suggestion. Filled = parent wants something else.
  requested_class_id  int  references public.classes (id),
  request_note        text,
  -- Admin decision.
  status              text not null default 'submitted'
                      check (status in ('draft','submitted','approved','rejected')),
  approved_class_id   int  references public.classes (id),
  reviewed_by         uuid references public.profiles (id),
  reviewed_at         timestamptz,
  review_note         text,
  submitted_by        uuid references public.profiles (id),   -- may be admin, on paper forms
  submitted_at        timestamptz not null default now(),
  unique (profile_id, year)
);

create index if not exists registrations_year_status_idx on public.registrations (year, status);

-- Snapshot the suggestion at submit time so the parent and the admin see the
-- same thing even if the ladder changes later.
create or replace function public.registrations_fill_suggestion() returns trigger
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  if new.suggested_class_id is null then
    select * into s from public.suggest_next_class(new.profile_id, new.year);
    new.suggested_class_id := s.class_id;
    new.suggested_reason   := s.detail;
  end if;
  return new;
end $$;

drop trigger if exists trg_registrations_suggest on public.registrations;
create trigger trg_registrations_suggest
  before insert on public.registrations
  for each row execute function public.registrations_fill_suggestion();

-- Approving a registration is the ONLY path that writes an assignment.
create or replace function public.approve_registration(p_registration bigint, p_class_id int default null)
returns void language plpgsql security definer set search_path = public as $$
declare r record; final_class int;
begin
  if not public.is_admin() then raise exception '僅限管理員 (admin only)'; end if;
  select * into r from registrations where id = p_registration;
  if r is null then raise exception '報名紀錄不存在'; end if;

  final_class := coalesce(p_class_id, r.requested_class_id, r.suggested_class_id);
  if final_class is null then raise exception '未指定班級'; end if;

  insert into assignments (profile_id, class_id, year, assigned_by)
    values (r.profile_id, final_class, r.year, public.acting_profile_id())
  on conflict (profile_id, year)
    do update set class_id = excluded.class_id,
                  assigned_by = excluded.assigned_by,
                  created_at = now();

  update registrations
     set status = 'approved', approved_class_id = final_class,
         reviewed_by = public.acting_profile_id(), reviewed_at = now()
   where id = p_registration;
end $$;

-- Bulk suggestion report for the admin transition board. Read-only by design:
-- it returns rows to eyeball, it does not assign anyone.
drop function if exists public.advance_preview(int);
create or replace function public.advance_preview(p_year int)
returns table (
  profile_id uuid, member_id int, name_zh text, family_id int,
  current_class text, suggested_class text, reason public.advance_reason,
  detail text, requested_class text, needs_review boolean
)
language sql stable security definer set search_path = public as $$
  select p.id, p.member_id, p.name_zh, p.family_id,
         cc.name,
         sc.class_name,
         sc.reason,
         sc.detail,
         rc.name,
         (sc.reason in ('manual_review','entry_age_not_met')
          or (r.requested_class_id is not null and r.requested_class_id is distinct from sc.class_id))
  from profiles p
  left join assignments a  on a.profile_id = p.id and a.year = p_year - 1
  left join classes cc     on cc.id = a.class_id
  left join lateral public.suggest_next_class(p.id, p_year) sc on true
  left join registrations r on r.profile_id = p.id and r.year = p_year
  left join classes rc     on rc.id = r.requested_class_id
  where p.active and p.status = 'approved'
$$;

alter table public.registrations enable row level security;

-- A family fills in the form for anyone in the family.
drop policy if exists "family read registrations" on public.registrations;
create policy "family read registrations" on public.registrations for select
  using (profile_id in (select public.family_profile_ids()) or public.is_admin());
drop policy if exists "family submit registrations" on public.registrations;
create policy "family submit registrations" on public.registrations for insert
  with check (profile_id in (select public.family_profile_ids()) and status in ('draft','submitted'));
drop policy if exists "family edit own registrations" on public.registrations;
create policy "family edit own registrations" on public.registrations for update
  using (profile_id in (select public.family_profile_ids()) and status in ('draft','submitted'))
  with check (status in ('draft','submitted'));
drop policy if exists "admin manage registrations" on public.registrations;
create policy "admin manage registrations" on public.registrations for all
  using (public.is_admin()) with check (public.is_admin());

-- ══════════════════════════════════════════════════════════
-- 8. RLS rewrite — family sees family; staff powers stay personal
-- ══════════════════════════════════════════════════════════
drop policy if exists "read own family profiles" on public.profiles;
drop policy if exists "update own profile"       on public.profiles;

drop policy if exists "read family profiles" on public.profiles;
create policy "read family profiles" on public.profiles for select
  using (id in (select public.family_profile_ids()) or public.is_admin());

-- A family member may edit member data for the whole family, but may never
-- change rights or group membership — those are staff attributes.
--
-- NOTE: the rights/group guard CANNOT live in WITH CHECK. Referencing
-- public.profiles inside a policy ON public.profiles causes
-- "infinite recursion detected in policy for relation profiles" at runtime.
-- It is enforced by trg_profiles_guard_privileges below instead.
drop policy if exists "update family profiles" on public.profiles;
create policy "update family profiles" on public.profiles for update
  using (id in (select public.family_profile_ids()))
  with check (id in (select public.family_profile_ids()));

-- Privilege columns are admin-only, enforced independently of RLS.
create or replace function public.profiles_guard_privileges() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then
    return new;
  end if;
  -- Silently pin staff attributes to their stored values for non-admins.
  new.rights   := old.rights;
  new.group_id := old.group_id;
  new.status   := old.status;
  new.member_id := old.member_id;
  new.family_id := old.family_id;
  return new;
end $$;

drop trigger if exists trg_profiles_guard_privileges on public.profiles;
create trigger trg_profiles_guard_privileges
  before update on public.profiles
  for each row execute function public.profiles_guard_privileges();

-- Self-registration: an authenticated user creating their own first profile.
drop policy if exists "self insert pending profile" on public.profiles;
create policy "self insert pending profile" on public.profiles for insert
  with check (auth_user_id = auth.uid() and status = 'pending' and rights = 0);

-- Teaching duties are visible only to the teacher themself and to admins.
-- A spouse or child sharing the family code must NOT see them.
drop policy if exists "read class teachers"      on public.class_teachers;
drop policy if exists "read own teaching"        on public.class_teachers;
create policy "read own teaching" on public.class_teachers for select
  using (profile_id = public.acting_profile_id() or public.is_admin());

-- Marking attendance is bound to the account holder, not the family.
create or replace function public.teaches_class(p_class_id int, p_year int) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from class_teachers
                  where class_id = p_class_id
                    and profile_id = public.acting_profile_id()
                    and year = p_year) $$;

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

-- Family-wide read for the member-facing tables.
drop policy if exists "read family assignments" on public.assignments;
create policy "read family assignments" on public.assignments for select
  using (
    profile_id in (select public.family_profile_ids())
    or public.teaches_class(class_id, year)
    or public.is_admin()
  );

drop policy if exists "read family attendance" on public.attendance;
create policy "read family attendance" on public.attendance for select
  using (
    profile_id in (select public.family_profile_ids())
    or public.can_mark(profile_id, session_id)
  );

drop policy if exists "read meal bookings"      on public.meal_bookings;
drop policy if exists "family upsert booking"   on public.meal_bookings;
drop policy if exists "family update booking"   on public.meal_bookings;
drop policy if exists "read own returns"        on public.container_returns;
-- NOTE: meal_bookings / container_returns are FAMILY-level (0004), keyed by
-- family_id, not profile_id. Ordering food for a family member is therefore
-- already a family-scoped act — which matches the requirement.
create policy "read meal bookings" on public.meal_bookings for select
  using (family_id = public.current_family_id()
         or public.is_meal_team() or public.is_admin());
create policy "family upsert booking" on public.meal_bookings for insert
  with check (family_id = public.current_family_id());
create policy "family update booking" on public.meal_bookings for update
  using (family_id = public.current_family_id());
create policy "read own returns" on public.container_returns for select
  using (family_id = public.current_family_id()
         or public.is_meal_team() or public.is_admin());

drop policy if exists "family manage leave" on public.leave_requests;
create policy "family manage leave" on public.leave_requests for all
  using (profile_id in (select public.family_profile_ids()))
  with check (profile_id in (select public.family_profile_ids()));

-- ══════════════════════════════════════════════════════════
-- 9. Calendar — 2027 starts on the first Saturday of February
-- ══════════════════════════════════════════════════════════
-- 0006 defined generate_saturdays(int) returns int. The new signature has
-- default args, so leaving the old one in place makes every 1-arg call
-- ambiguous ("function is not unique"). Drop it explicitly.
drop function if exists public.generate_saturdays(int);
drop function if exists public.generate_saturdays(int, date, date, boolean);

create or replace function public.generate_saturdays(
  p_year int,
  p_from date default null,
  p_to   date default null,
  p_dry_run boolean default true
) returns table (session_date date, action text)
language plpgsql security definer set search_path = public as $$
declare
  d date; s date; e date;
begin
  if not public.is_admin() then raise exception '僅限管理員 (admin only)'; end if;

  -- Default window: first Saturday of February → 31 October.
  s := coalesce(p_from, make_date(p_year, 2, 1));
  e := coalesce(p_to,   make_date(p_year, 10, 31));
  s := s + ((6 - extract(dow from s)::int + 7) % 7);   -- roll forward to Saturday

  d := s;
  while d <= e loop
    if exists (select 1 from class_sessions cs where cs.session_date = d) then
      return query select d, 'exists'::text;
    else
      if not p_dry_run then
        insert into class_sessions (session_date, meal_cutoff)
        values (d, (d - 1)::timestamptz + interval '12 hours');
      end if;
      return query select d, case when p_dry_run then 'would_create' else 'created' end;
    end if;
    d := d + 7;
  end loop;
end $$;

insert into public.app_settings (key, value) values
  ('year_start_2027', to_jsonb('2027-02-06'::text)),
  ('registration_year', to_jsonb(2027))
on conflict (key) do nothing;
