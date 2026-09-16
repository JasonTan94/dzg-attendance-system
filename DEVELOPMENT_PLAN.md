# 弟子規家親共修班 — Development Plan v2

**Stack:** Expo (RN + RN Web) · TypeScript · Supabase · light/dark theme
**Targets:** Web, Android, iOS

## 1. How the organization actually works (confirmed)

- **Year cycle:** classes run **January → end of September**, every **Saturday 3:15–5:45pm**, all 14 classes simultaneously. ~30+ sessions/year. Some Saturdays skipped (venue events). Registration season Sept–Dec.
- **Registration is admin-driven (for now):** members fill paper forms; admin enters everything into the DB after registration closes. Later phase: self-registration in-app.
- **Accounts:** *every member* (including children) gets an account: **IC + default password**. A week before classes start, everyone is asked to log in, **verify their recorded info, and change the default password**. Phone+OTP later (+60 default country code) — note: phone numbers are NOT unique (kids use parents' numbers), so native phone auth can't be the identity; needs a custom OTP → "pick family member" flow. Deferred.
- **Class assignment:** admin assigns every member to **exactly 1 class per year**. Auto-advance suggestions (parents' course path), admin confirms.
- **Attendance:** the class's teacher(s) mark 出席/缺席/請假 in the app each Saturday.
- **護法** have separate gathering times by group (before/after class) — organizational, not attendance-tracked (for now).

## 2. The 14 fixed classes

| Category | Class | Course |
|---|---|---|
| 家長班 | 愛班 | 弟子規 |
| 家長班 | 仁班 | 太上感應篇 |
| 家長班 | 福班 | 了凡四訓 |
| 家長班 | 和班 | 十善業道經 |
| 家長班 | 平班 | 無量壽經 |
| 孩子班 | 孝一二班 | 弟子規 |
| 孩子班 | 悌忠一二班 | 弟子規 |
| 孩子班 | 信一二班 | 弟子規 |
| 孩子班 | 禮一二班 | 弟子規 |
| 孩子班 | 義一二班 | 弟子規 |
| 孩子班 | 廉一二班 | 弟子規 |
| 孩子班 | 恥一二班 | 弟子規 |
| 孩子班 | 了凡班 | 了凡四訓 |
| 孩子班 | 啟志班 | 朱子治家格言 |

Each class has 1–3 teachers (one has 6) → `class_teachers` join table, per year.
Parents' course path: 愛 → 仁 → 福 → 和 → 平.

## 3. Revised schema (migration 0003 replaces class model)

```
courses          id, name (弟子規/太上感應篇/了凡四訓/十善業道經/無量壽經/朱子治家格言)
classes          id, name (愛班…啟志班), category (家長班|孩子班), course_id,
                 path_order (1-5 for parent classes, null for kids), active
class_teachers   class_id, profile_id, year          -- 1-6 teachers per class per year
assignments      profile_id, class_id, year          -- UNIQUE(profile_id, year): 1 class per person per year
class_sessions   id, session_date (Saturdays), status (scheduled|cancelled|done), note
                 -- shared by ALL classes (same time slot); admin generates the
                 -- year's Saturdays in bulk, cancels event weeks
attendance       session_id, profile_id, status(出席|缺席|請假), marked_by
                 -- class derived from the member's assignment for that year
meal_bookings    session_id, profile_id, qty         -- booking is per class Saturday
profiles         + phone, phone_country (+60), must_change_password bool,
                 info_verified_at timestamptz
```

`app_settings`: `registration_open` stays (for the future self-registration), plus `current_year`.

## 4. Screens by role (structure)

**學生/家長 (everyone)**
- 首頁: my info verification card (first login: confirm each field → set `info_verified_at`; force password change if `must_change_password`), my class this year, my family's classes, my attendance history
- 膳食: book meals for upcoming Saturday(s) for self/family, until cutoff

**老師 (bit 4)**
- 點名: pick from my classes → this Saturday's roster (from assignments) → mark; past sessions editable
- 班級: roster with contact info

**護法組長 (bit 2)**
- 組務: my group's member list; 膳食組長 sees meal totals per session

**管理員 (bit 8) — the biggest surface, build first**
- 學員管理: family/member CRUD (replaces old PHP admin), search by name/IC/family, create accounts with default password (bulk + single)
- 班級分配: per-year assignment board — filter unassigned, auto-advance suggestions (path_order + 1), assign to class, teacher assignment per class
- 課程日曆: generate all Saturdays for the year, cancel/skip weeks
- 報名開關 + (later) review queue for in-app self-registration
- 報表: attendance rates per class/member, meal totals

## 5. Build order (revised — admin first)

1. **P1 Schema v2 + seed 14 classes + Excel import** (UnionALL → families/profiles/auth users with default password)
2. **P2 Admin: 學員管理 CRUD + 班級分配 + calendar generation** ← unblocks real data
3. **P3 First-login flow**: forced password change + info verification card
4. **P4 Teacher attendance** (roster from assignments, per Saturday session)
5. **P5 Meals** (per-session booking + 膳食組 totals) — port of dzg-management behavior
6. **P6 Reports, 組務, polish, EAS builds for Android/iOS**
7. **P7 (later)**: in-app self-registration replacing paper; custom phone-OTP family login

## 6. Roadmap v2.1 — next modifications (agreed July 2026)

### A. Functional (priority order)

1. **Excel bulk import** — load the 614 real users + families from UnionALL.xlsx:
   bulk Edge Function (`import-members`) creating auth accounts with default
   password; import report (created/skipped/duplicates). Unblocks everything.
2. **Teacher assignment UI** — in 班級分配: per-class teacher list, add/remove
   teachers per year (currently SQL-only).
3. **Fast attendance UX** — "全部出席" one-tap bulk mark, then tap exceptions only.
   A teacher with 40 kids should finish in under 30 seconds.
4. **Attendance reports** — admin: rates per class/per member per year; teacher:
   own class history; parent: own family's records on dashboard.
5. **Forgot password** — admin resets a member back to default password
   (Edge Function `reset-password`); note on login screen: "忘記密碼請聯絡管理員".
6. **組務 content** — group member roster per 組; 膳食組長 gets shortcuts to
   counter/report; other groups get simple member lists first.
7. **Counter speed** — search family by number at the counter, large tap
   targets, running distributed/total tally per session.
8. **Later:** phone+OTP with family-member picker · in-app self-registration
   (Sept–Dec) · push notifications (class cancelled, cutoff reminder Friday)
   · EAS builds for Play Store/App Store.

### B. UI design system (applies across all of A)

- **Accessibility first (elderly users):** body text ≥ 16px, titles 20–24px,
  touch targets ≥ 44px, strong contrast in both themes, no thin grey-on-grey.
- **Typography:** Noto Sans TC via @expo-google-fonts — proper Traditional
  Chinese rendering with real weights (400/500/700) on all three platforms.
- **Responsive shell:** phone = bottom tabs (as now); desktop web ≥ 1024px =
  left sidebar navigation with the same routes; content column max 760px.
- **Component upgrades:** skeleton loaders instead of blank cards; empty states
  with an icon + hint + action button; error banners with retry; success toasts
  after mutations (currently silent).
- **Status language:** one color system everywhere — 出席/green, 缺席/red,
  請假/amber, 欠盒/red badge, consistent chips and badges.
- **Branding:** app icon + splash (deep blue + lotus mark from the login
  emblem), consistent across stores and web favicon.

### Suggested build order

| Step | Items | Why first |
|---|---|---|
| 1 | A1 import + A2 teacher UI | real data in, classes operational |
| 2 | B typography + shell + skeletons | biggest visible quality jump |
| 3 | A3 fast attendance + A7 counter speed | Saturday operations become smooth |
| 4 | A4 reports + A5 reset + A6 組務 | completes daily operations |
| 5 | A8 later items | after the core is proven in real use |

## 7. Open questions (answer anytime)

1. Default password policy — same for everyone (e.g. last 4 of IC) or random per user printed on a slip?
2. Should teachers see/edit past weeks' attendance or only today's?
3. Meal booking: qty per member or one row per family? Cutoff when — Friday night?
4. Do 護法 need their own attendance tracking at gathering times (later phase)?
5. 啟志班 age range vs 了凡班 — does auto-advance apply to kids' classes at all, or purely manual?
