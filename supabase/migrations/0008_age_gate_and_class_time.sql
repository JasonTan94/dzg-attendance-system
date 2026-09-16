-- 0008: resolve the conflicts the 2026 paper form raised (PRD Q1, Q2).
--
-- Decisions (Jason, Sept 2026):
--   * Minimum enrolment age is 4 (0007 provisionally had 6). Under 4 cannot be
--     enrolled in ANY class, but may attend 愛班 physically with a parent
--     (stroller behind the class). That is presence, not enrolment — deliberately
--     not modelled as an assignment, so it needs no schema change.
--   * Saturday class time is 3.15pm–5.45pm. The paper form is authoritative;
--     DEVELOPMENT_PLAN.md's 3:30 was wrong.
--   * Rule 5 (不齊全之表格請恕作廢) governs SUBMISSION only. Draft-save is allowed
--     and already exists as registrations.status = 'draft'; validation is enforced
--     on the draft → submitted transition, not on save.
--   * Rule 7 (parent must attend) stands as a hard rule, waived only for
--     teenagers old enough to attend alone — see teen_solo_age_years below.

begin;

update public.classes
   set min_age_years = 4
 where name = '孝二班';

comment on column public.classes.min_age_years is
  '最低入班年齡（以開課年 1 月 1 日的 IC 推算年齡計算）。孝二班為 4 歲。未滿 4 歲者不得報讀任何班別，惟可由家長攜同在愛班後方旁聽（不計為 assignment）。';

insert into public.app_settings (key, value) values
  ('class_start_time',     to_jsonb('15:15'::text)),
  ('class_end_time',       to_jsonb('17:45'::text)),
  ('min_enrolment_age',    to_jsonb(4)),
  ('teen_solo_age_years',  to_jsonb(13))
on conflict (key) do update set value = excluded.value;

commit;
