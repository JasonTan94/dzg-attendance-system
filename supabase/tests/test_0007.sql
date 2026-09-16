-- Behavioural tests for 0007. Every assertion maps to a stated requirement.
\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on

create or replace function pg_temp.check(p_label text, p_got text, p_want text) returns void
language plpgsql as $$
begin
  if p_got is not distinct from p_want then
    raise notice 'PASS  % → %', p_label, coalesce(p_got,'(null)');
  else
    raise exception 'FAIL  %  got=[%]  want=[%]', p_label, coalesce(p_got,'(null)'), coalesce(p_want,'(null)');
  end if;
end $$;

-- ── Fixtures ────────────────────────────────────────────────
insert into families (family_id, address) values (100, '家庭甲'), (200, '家庭乙');

-- auth users: one parent account, one teacher account, one admin
insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),  -- parent 家庭100
  ('22222222-2222-2222-2222-222222222222'),  -- teacher, also in 家庭100
  ('33333333-3333-3333-3333-333333333333'),  -- admin
  ('44444444-4444-4444-4444-444444444444');  -- outsider 家庭200

-- Profiles. Note ICs encode real DOBs; dob column is left NULL on purpose to
-- prove the trigger derives it from IC.
insert into profiles (id, member_id, family_id, name_zh, ic, rights, status, auth_user_id) values
 ('aaaaaaaa-0000-0000-0000-000000000001', 1, 100, '爸爸',   '800101145501', 0, 'approved', '11111111-1111-1111-1111-111111111111'),
 ('aaaaaaaa-0000-0000-0000-000000000002', 2, 100, '大兒子', '150612145502', 0, 'approved', null),
 ('aaaaaaaa-0000-0000-0000-000000000003', 3, 100, '小女兒', '230315145503', 0, 'approved', null),
 ('aaaaaaaa-0000-0000-0000-000000000004', 4, 100, '老師媽媽','820202145504', 4, 'approved', '22222222-2222-2222-2222-222222222222'),
 ('aaaaaaaa-0000-0000-0000-000000000009', 9, 200, '外人',   '900909145509', 0, 'approved', '44444444-4444-4444-4444-444444444444'),
 ('aaaaaaaa-0000-0000-0000-000000000010',10, 200, '管理員', '750707145510', 8, 'approved', '33333333-3333-3333-3333-333333333333');

\echo ''
\echo '════ 1. IC → DOB / age, and IC is mandatory + unique ════'
do $$
declare v text;
begin
  select dob::text into v from profiles where member_id = 2;
  perform pg_temp.check('IC 150612145502 derives DOB', v, '2015-06-12');

  select dob::text into v from profiles where member_id = 1;
  perform pg_temp.check('IC 800101145501 derives DOB (1900s)', v, '1980-01-01');

  -- age on 1 Jan 2027 for the two kids
  select public.profile_age_on('aaaaaaaa-0000-0000-0000-000000000002', '2027-01-01')::text into v;
  perform pg_temp.check('大兒子 age on 2027-01-01', v, '11');
  select public.profile_age_on('aaaaaaaa-0000-0000-0000-000000000003', '2027-01-01')::text into v;
  perform pg_temp.check('小女兒 age on 2027-01-01', v, '3');
end $$;

-- IC must reject duplicates (even differently formatted) and blanks
do $$
begin
  begin
    insert into profiles (family_id, name_zh, ic) values (100, '重複IC', '150612-14-5502');
    raise exception 'FAIL  duplicate IC (dashed) was accepted';
  exception when unique_violation then
    raise notice 'PASS  duplicate IC rejected even when dash-formatted';
  end;
  begin
    insert into profiles (family_id, name_zh, ic) values (100, '無IC', null);
    raise exception 'FAIL  null IC was accepted';
  exception when others then
    if sqlerrm like '%FAIL%' then raise; end if;
    raise notice 'PASS  null IC rejected (%)', left(sqlerrm, 40);
  end;
  begin
    insert into profiles (family_id, name_zh, ic) values (100, '爛IC', '12345');
    raise exception 'FAIL  malformed IC was accepted';
  exception when others then
    if sqlerrm like '%FAIL%' then raise; end if;
    raise notice 'PASS  malformed IC rejected';
  end;
end $$;

\echo ''
\echo '════ 2. Auto-advance is a SUGGESTION, and respects the ladder ════'
do $$
declare r record;
begin
  -- 小女兒 (3 yrs old in 2027) is too young for 孝二班
  select * into r from public.suggest_next_class('aaaaaaaa-0000-0000-0000-000000000003', 2027);
  perform pg_temp.check('3-year-old → entry blocked', r.reason::text, 'entry_age_not_met');
  raise notice '      detail: %', r.detail;

  -- 大兒子 (11) qualifies for the entry class
  select * into r from public.suggest_next_class('aaaaaaaa-0000-0000-0000-000000000002', 2027);
  perform pg_temp.check('11-year-old → 孝二班', r.class_name, '孝二班');
  perform pg_temp.check('  reason', r.reason::text, 'entry_first_year');

  -- Normal rung-to-rung advance
  insert into assignments (profile_id, class_id, year)
    select 'aaaaaaaa-0000-0000-0000-000000000002', id, 2026 from classes where name = '孝二班';
  select * into r from public.suggest_next_class('aaaaaaaa-0000-0000-0000-000000000002', 2027);
  perform pg_temp.check('孝二班 → next rung', r.class_name, '悌忠一二班');
  perform pg_temp.check('  reason', r.reason::text, 'advance');

  -- 了凡班 min_years = 2: after ONE year it must repeat
  delete from assignments where profile_id = 'aaaaaaaa-0000-0000-0000-000000000002';
  insert into assignments (profile_id, class_id, year)
    select 'aaaaaaaa-0000-0000-0000-000000000002', id, 2026 from classes where name = '了凡班';
  select * into r from public.suggest_next_class('aaaaaaaa-0000-0000-0000-000000000002', 2027);
  perform pg_temp.check('了凡班 year 1 → repeat', r.reason::text, 'repeat_min_years');
  raise notice '      detail: %', r.detail;

  -- after TWO years it advances to 啟志班
  insert into assignments (profile_id, class_id, year)
    select 'aaaaaaaa-0000-0000-0000-000000000002', id, 2025 from classes where name = '了凡班';
  select * into r from public.suggest_next_class('aaaaaaaa-0000-0000-0000-000000000002', 2027);
  perform pg_temp.check('了凡班 year 2 → 啟志班', r.class_name, '啟志班');

  -- 啟志班 is terminal — never auto-moves
  delete from assignments where profile_id = 'aaaaaaaa-0000-0000-0000-000000000002';
  insert into assignments (profile_id, class_id, year)
    select 'aaaaaaaa-0000-0000-0000-000000000002', id, 2026 from classes where name = '啟志班';
  select * into r from public.suggest_next_class('aaaaaaaa-0000-0000-0000-000000000002', 2027);
  perform pg_temp.check('啟志班 is terminal', r.reason::text, 'repeat_terminal');
end $$;

\echo ''
\echo '════ 3. 平班 is the last 家長班 → defaults to repeat ════'
do $$
declare r record;
begin
  insert into assignments (profile_id, class_id, year)
    select 'aaaaaaaa-0000-0000-0000-000000000001', id, 2026 from classes where name = '平班';
  select * into r from public.suggest_next_class('aaaaaaaa-0000-0000-0000-000000000001', 2027);
  perform pg_temp.check('平班 → repeat by default', r.class_name, '平班');
  perform pg_temp.check('  reason', r.reason::text, 'repeat_terminal');
  raise notice '      detail: %', r.detail;

  -- 家長 ladder still advances mid-path
  delete from assignments where profile_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  insert into assignments (profile_id, class_id, year)
    select 'aaaaaaaa-0000-0000-0000-000000000001', id, 2026 from classes where name = '愛班';
  select * into r from public.suggest_next_class('aaaaaaaa-0000-0000-0000-000000000001', 2027);
  perform pg_temp.check('愛班 → 仁班', r.class_name, '仁班');
end $$;

\echo ''
\echo '════ 4. Registration: suggestion shown, parent may override ════'
do $$
declare r record; v text;
begin
  -- Parent submits WITHOUT naming a class → suggestion is snapshotted for them
  insert into registrations (profile_id, year) values ('aaaaaaaa-0000-0000-0000-000000000001', 2027);
  select c.name, rg.suggested_reason into r
    from registrations rg join classes c on c.id = rg.suggested_class_id
   where rg.profile_id = 'aaaaaaaa-0000-0000-0000-000000000001' and rg.year = 2027;
  perform pg_temp.check('blank form → suggestion pre-filled', r.name, '仁班');
  raise notice '      shown to parent: %', r.suggested_reason;

  -- Parent overrides: wants to stay in 愛班
  update registrations set requested_class_id = (select id from classes where name='愛班')
   where profile_id = 'aaaaaaaa-0000-0000-0000-000000000001' and year = 2027;

  -- Nothing has been assigned yet — auto-advance must NOT write on its own
  select count(*)::text into v from assignments
   where profile_id='aaaaaaaa-0000-0000-0000-000000000001' and year=2027;
  perform pg_temp.check('no assignment before admin approves', v, '0');

  -- Admin approves → the OVERRIDE wins over the suggestion
  perform public.test_login('33333333-3333-3333-3333-333333333333');
  perform public.approve_registration(
    (select id from registrations where profile_id='aaaaaaaa-0000-0000-0000-000000000001' and year=2027));
  select c.name into v from assignments a join classes c on c.id=a.class_id
   where a.profile_id='aaaaaaaa-0000-0000-0000-000000000001' and a.year=2027;
  perform pg_temp.check('admin approval honours parent override', v, '愛班');
  perform public.test_login(null);
end $$;

-- Non-admin must not be able to approve
do $$
begin
  perform public.test_login('11111111-1111-1111-1111-111111111111');
  insert into registrations (profile_id, year) values ('aaaaaaaa-0000-0000-0000-000000000002', 2027);
  begin
    perform public.approve_registration(
      (select id from registrations where profile_id='aaaaaaaa-0000-0000-0000-000000000002' and year=2027));
    raise exception 'FAIL  a parent approved their own registration';
  exception when others then
    if sqlerrm like '%FAIL%' then raise; end if;
    raise notice 'PASS  parent cannot self-approve (%)', left(sqlerrm,30);
  end;
  perform public.test_login(null);
end $$;

\echo ''
\echo '════ 5. Family visibility, and staff powers stay personal ════'
-- Exercise RLS as a real non-superuser would.
grant usage on schema public, auth to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
grant select on auth.users to authenticated;

do $$
declare v text;
begin
  -- Parent in family 100 sees all 4 family members, not the outsiders
  perform public.test_login('11111111-1111-1111-1111-111111111111');
  set local role authenticated;
  select count(*)::text into v from profiles;
  perform pg_temp.check('parent sees own family only', v, '4');
  reset role;

  -- Outsider in family 200 cannot see family 100
  perform public.test_login('44444444-4444-4444-4444-444444444444');
  set local role authenticated;
  select count(*)::text into v from profiles where family_id = 100;
  perform pg_temp.check('outsider sees 0 rows of family 100', v, '0');
  reset role;

  -- Teaching duty is visible to the teacher, NOT to their spouse in the same family
  insert into class_teachers (class_id, profile_id, year)
    select id, 'aaaaaaaa-0000-0000-0000-000000000004', 2027 from classes where name='孝二班';

  perform public.test_login('22222222-2222-2222-2222-222222222222');  -- the teacher
  set local role authenticated;
  select count(*)::text into v from class_teachers;
  perform pg_temp.check('teacher sees own teaching row', v, '1');
  reset role;

  perform public.test_login('11111111-1111-1111-1111-111111111111');  -- husband, same family
  set local role authenticated;
  select count(*)::text into v from class_teachers;
  perform pg_temp.check('family member CANNOT see teaching duty', v, '0');
  reset role;
  perform public.test_login(null);
end $$;

-- A family member must not be able to grant themselves rights
do $$
declare v text;
begin
  perform public.test_login('11111111-1111-1111-1111-111111111111');
  set local role authenticated;
  update profiles set rights = 8 where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  reset role;
  select rights::text into v from profiles where id='aaaaaaaa-0000-0000-0000-000000000001';
  perform pg_temp.check('parent cannot escalate own rights', v, '0');

  -- ...nor edit a teacher family member's rights
  perform public.test_login('11111111-1111-1111-1111-111111111111');
  set local role authenticated;
  update profiles set rights = 0 where id = 'aaaaaaaa-0000-0000-0000-000000000004';
  reset role;
  select rights::text into v from profiles where id='aaaaaaaa-0000-0000-0000-000000000004';
  perform pg_temp.check('parent cannot strip teacher rights', v, '4');
  perform public.test_login(null);
end $$;

-- Login methods are private per account, even within a family
do $$
declare v text;
begin
  insert into login_methods (profile_id, method, label) values
    ('aaaaaaaa-0000-0000-0000-000000000004', 'passkey', '老師的 iPhone');
  perform public.test_login('11111111-1111-1111-1111-111111111111');
  set local role authenticated;
  select count(*)::text into v from login_methods;
  perform pg_temp.check('family cannot see another member passkey', v, '0');
  reset role;
  perform public.test_login('22222222-2222-2222-2222-222222222222');
  set local role authenticated;
  select count(*)::text into v from login_methods;
  perform pg_temp.check('owner sees own passkey', v, '1');
  reset role;
  perform public.test_login(null);
end $$;

\echo ''
\echo '════ 6. Calendar: 2027 starts first Saturday of Feb, dry-run first ════'
do $$
declare v text; d text;
begin
  perform public.test_login('33333333-3333-3333-3333-333333333333');
  -- dry run writes nothing
  select count(*)::text into v from public.generate_saturdays(2027);
  perform pg_temp.check('dry-run proposes 39 Saturdays', v, '39');
  select count(*)::text into v from class_sessions;
  perform pg_temp.check('dry-run wrote nothing', v, '0');

  select min(session_date)::text into d from public.generate_saturdays(2027);
  perform pg_temp.check('first session = 1st Sat of Feb 2027', d, '2027-02-06');

  -- real run
  perform public.generate_saturdays(2027, null, null, false);
  select count(*)::text into v from class_sessions;
  perform pg_temp.check('committed 39 sessions', v, '39');
  select to_char(min(session_date),'Dy YYYY-MM-DD') into d from class_sessions;
  perform pg_temp.check('and it is a Saturday', d, 'Sat 2027-02-06');

  -- re-run is safe
  perform public.generate_saturdays(2027, null, null, false);
  select count(*)::text into v from class_sessions;
  perform pg_temp.check('re-run creates no duplicates', v, '39');
  perform public.test_login(null);
end $$;

\echo ''
\echo '════ 7. Class ladder sanity ════'
do $$
declare v text;
begin
  select count(*)::text into v from classes where name = '孝一二班';
  perform pg_temp.check('孝一二班 renamed away', v, '0');
  select count(*)::text into v from classes where name = '孝二班';
  perform pg_temp.check('孝二班 exists', v, '1');
  select min_age_years::text into v from classes where name='孝二班';
  perform pg_temp.check('孝二班 has a min age', v, '4');  -- set by 0008
  select string_agg(name, ' → ' order by path_order) into v
    from classes where category='孩子班' and path_order is not null;
  raise notice 'PASS  孩子班 ladder: %', v;
  select string_agg(name, ' → ' order by path_order) into v
    from classes where category='家長班' and path_order is not null;
  raise notice 'PASS  家長班 ladder: %', v;
end $$;

\echo ''
\echo '════ ALL ASSERTIONS PASSED ════'
