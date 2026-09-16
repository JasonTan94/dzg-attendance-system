# PRD: Registration, Identity & Authentication

**Author:** Jason Tan  **Date:** 2026-09-06  **Last updated:** 2026-09-16  **Status:** Review
**Org:** 檳城淨宗學會 — 弟子規家親共修班
**Related:** `DEVELOPMENT_PLAN.md`, migrations `0007_identity_registration_progression.sql`, `0008_age_gate_and_class_time.sql`, `0009_uniform_sizes.sql`
**Source material:** paper form `2026年新生報名表格` (`~/Documents/Projects/DZG/form.png`), decisions from sessions 2026-08-30 → 2026-09-06

---

## 1. Summary (TL;DR)

Replace the annual paper registration form and the "IC + default password" account model with an in-app system where **IC is the member identity** and **login is soft** (passkey / Apple / Google / OTP — no passwords). One account acts for an entire family. Every member re-registers each year through a form that **shows the system's suggested next class before the parent fills it in**; the parent may request a different class, and an admin confirms every placement. Target: the 2027 intake; first class is **Saturday 6 February 2027** (first Saturday of Feb), running Feb–Oct, every Saturday **3.15pm–5.45pm**.

Why now: registration season runs Sept–Dec, so the registration surface is the only thing on the critical path for a February start.

---

## 2. Problem

- **Who:** ~614 members across 14 classes, organised into families. Two distinct populations: elderly parents (家長班) and children/teens (孩子班). Solo developer, no other dev. ⚠️ ASSUMPTION: member count from `DEVELOPMENT_PLAN.md`, not re-counted.
- **What they do today:**
  - Paper form per family (see §3), submitted to the secretariat, deadline end-November.
  - Admin transcribes everything into the DB after registration closes.
  - Accounts were to be created as IC + default password, with a forced password change and info-verification card at first login.
- **Why that's insufficient:**
  - **Passwords don't survive contact with this user base.** Elderly members will not remember a password; children won't manage one. The forced-password-change flow was a ghost feature — it assumes self-serve login that mostly won't happen.
  - **One-login-per-member is structurally wrong.** Kids, and parents without a smartphone, will never hold their own account. The original model made a profile row *require* an auth user, which blocks the majority of the roster.
  - **Phone numbers are not unique** — children are registered under a parent's number — so phone can't be the identity key.
  - **Paper forms create a transcription bottleneck** every December, and give the parent no visibility of which class their child is going into until admin tells them.

---

## 3. Source of truth: the paper form

Transcribed from `form.png` (2026 edition). Every field below must exist in the digital form; fields marked **NEW** are not in the current schema.

**Header**
- 家庭編號 S/N — family serial number

**母親 / 成人女士 (MOTHER / LADY)** and **父親 / 成人男士 (FATHER / GENTLEMAN)** — identical field sets:
- 婚姻狀況: 已婚 / 未婚 / 單親 (MARRIED / SINGLE / SINGLE PARENT) — **NEW**
- 出席課程 CLASS PRESENCE (✓ / ✗) — whether this adult attends class — **NEW**
- 英文姓名 NAME
- 中文姓名 CHINESE NAME
- 新身份證號碼 I/C NO.
- 聯絡號碼 CONTACT NO.
- 職業 OCCUPATION — **NEW**
- 備註 REMARK — **NEW**
- 衣服 (uniform/clothing size) — **NEW**

**地址 ADDRESS** — one shared address per family — **NEW**

**孩子 (CHILDREN)** — repeating rows, 5 printed. (The printed form says "5 YEARS OLD & ABOVE"; the operative rule is **4 and above** — see Q1.)
- 英文姓名 NAME
- 中文姓名 CHINESE NAME
- 新身份證號碼 I/C NO.
- 就讀學校 SCHOOL FOR YEAR — **NEW**
- 年級 GRADE FOR YEAR — **NEW**
- 衣服 — **NEW**

**Free text**
- 請問您為何要報讀弟子規家親共修班？ (why are you enrolling) — **NEW**
- 介紹者姓名 (referrer name) + 電話號碼 (referrer phone) — **NEW**
- 呈交表格日期 (submission date)
- 秘書處備註 (secretariat remarks — admin-only) — **NEW**

**Fine print (rules the product must enforce)**
1. 報名截止日期 — registration deadline (2026 form: 30 Nov 2025)
2. 上課地點 — 檳城鐘靈獨立中學 classrooms and hall
3. 全年課程為期九個月，從一月到九月 (9-month year, Jan–Sep)
4. 上課時間: 每逢星期六，下午 **3.15pm–5.45pm** ✅ resolved — the form is authoritative; `DEVELOPMENT_PLAN.md` corrected. Stored as `app_settings.class_start_time`/`class_end_time` (0008).
5. 所有資料須全部填寫，不齊全之表格請恕作廢 — **incomplete forms are void**
6. Enquiries: 高明山 016-440 9991
7. **所有家長必須與孩子全程同步學習** — "教兒教女先教自己". Parents attend 家長班 while children attend 學生班. **若家長無法陪同孩子出席課程，恕不被接受** — a child cannot enrol without an attending parent.
8. 課程僅供幼一、小學、中學、大學及家長。**未滿四歲，恕不被接受** — minimum enrolment age is **4** (`min_age_years = 4`, 0008). Under-4s may still be physically present in 愛班 with a parent (stroller at the back) — presence, not enrolment; no assignment row.
9. 請確定孩子就讀的學校及班級 — school and grade must be confirmed.
10. 開課日期 — first class date (2026 form: 17 Jan 2026)

---

## 4. Goals & Non-Goals

**Goals**
- **G1** — A family can complete registration for every member in the household in one online session, without a password, in under 10 minutes.
- **G2** — Admin transcription effort for the 2027 intake drops to near zero for families who register online; paper remains supported as an admin-entered fallback.
- **G3** — Every parent sees their (and their child's) suggested class *before* submitting, and can request an alternative in the same form.
- **G4** — Zero placements happen without explicit admin confirmation.
- **G5** — OTP/SMS spend stays under **RM 100/year**.
- **G6** — 護法 and 老師 capabilities are never visible to, or exercisable by, another member of the same family.

**Non-Goals (explicit v1 exclusions)**
- **NG1** — No password login of any kind. Not as a fallback, not for admins.
- **NG2** — No online payment / fee collection.
- **NG3** — No automatic class promotion. Auto-advance is advisory only, forever.
- **NG4** — No self-service account deletion or family restructuring (merging/splitting families stays admin-only).
- **NG5** — No English or Bahasa Malaysia UI in v1 — Traditional Chinese only, with the English field labels that already appear on the paper form.
- **NG6** — No SMS magic links (blocked by Malaysian regulation, see §7.2).

---

## 5. Success Metrics

- **Primary:** ≥ 60% of the ~614 members are registered for 2027 through the app (not admin transcription) by the registration deadline. ⚠️ ASSUMPTION: 60% is a target, not a benchmark — there is no prior-year baseline.
- **Secondary:**
  - ≥ 40% of registering adults have enrolled a passkey or Apple/Google sign-in (i.e. will not need an OTP next year).
  - Admin confirms the full class-assignment board in < 1 working day using the suggestion view.
- **Guardrail (must not regress):** OTP spend ≤ RM 100 for the year (see Q9 — the current Firebase path risks ~RM 34 in a single burst evening); zero incidents of a family member seeing another member's teaching duties or credentials.

---

## 6. User Stories

- As a **parent**, I want to register myself and all my children in one form, so I don't fill the same address and family number five times.
- As a **parent**, I want to see "由 愛班 升上 仁班" before I submit, so I know what I'm agreeing to.
- As a **parent**, I want to request a different class with a reason, so my child can stay with a sibling or repeat a year.
- As an **elderly member**, I want to sign in with Face ID or my Google account, so I never have to remember a password.
- As a **member without a smartphone**, I want my son to manage my meals and see my attendance, so I don't need an account at all.
- As a **teacher (老師)**, I want my class rosters and marking rights bound to *my* login, so my spouse — who shares my family — cannot mark attendance.
- As an **admin**, I want a board of every member with a suggested class, a reason, and a flag for anyone needing review, so I can confirm placements in bulk.
- As an **admin**, I want to enter a paper form on a member's behalf, so families without internet are not excluded.
- As a **secretariat clerk**, I want a private remarks field per family, so internal notes never reach the member.

---

## 7. Requirements

### 7.1 Functional

**Identity**
- **FR-1** — IC (Malaysian NRIC) is **mandatory and unique** for every member. Formatting is normalised, so `981226-07-5111` and `981226075111` are the same person.
- **FR-2** — Date of birth and age are **derived from the IC**, not entered separately.
- **FR-3** — A profile does **not** require a login. Members may exist with no credential at all.
- **FR-4** — One account may act for every member sharing a family. Default scope is family-wide; an individual may be restricted to self-only.
- **FR-5** — A member's minimum-age eligibility is checked from their IC at registration time, measured on 1 January of the target year.

**Authentication**
- **FR-6** — Supported login methods: **passkey, Sign in with Apple, Sign in with Google, phone OTP, email OTP**. No passwords anywhere.
- **FR-7** — A passkey **cannot be the first factor** — the user must already be signed in to enrol one. Flow is therefore: OTP/Apple/Google → prompt "加設 Face ID 登入？".
- **FR-8** — After any successful sign-in where the account has only OTP, prompt (dismissible, re-prompted next session) to add a passkey or Apple/Google.
- **FR-9** — Login methods are strictly **per-account**. A family member must not see, add, or remove another member's credentials, even inside the same family.
- **FR-10** — Sign in with Apple must be offered on iOS whenever Google sign-in is offered (App Store requirement).

**Family scope & permissions**
- **FR-11** — Members of a family may view and edit each other's member data, book meals for each other, and view each other's attendance and class assignment.
- **FR-12** — 護法 and 老師 capabilities (attendance marking, class rosters, group duties) resolve to the **signed-in account only** and are never inherited by family scope.
- **FR-13** — A family member must not be able to grant rights or change group membership — for themselves or anyone else.

**Registration**
- **FR-14** — Registration is per-member, per-year, and captures every field in §3.
- **FR-15** — At form open, the system displays a **suggested class + a plain-Chinese reason** for each member. The suggestion is snapshotted at submission so the parent and admin see the same thing later.
- **FR-16** — Leaving the class field blank = accept the suggestion. Filling it = request an override, with an optional note.
- **FR-17** — Only an **admin approval action** writes a class assignment. Nothing else may.
- **FR-18** — Admin sees a review board of all members with: current class, suggestion, reason, requested class, and a `needs_review` flag (raised when the request differs from the suggestion, or the suggestion is age-blocked / ambiguous).
- **FR-19** — Admin may submit a registration on a member's behalf (paper fallback), attributed to the admin.
- **FR-20** — The form must enforce the paper rules: all fields required (incomplete = rejected), and a child cannot be registered unless at least one parent in the family is marked 出席課程.
- **FR-21** — Secretariat remarks are admin-only and never visible to the member.

**Class progression**
- **FR-22** — Kids' ladder: 孝二 → 悌忠一二 → 信一二 → 禮一二 → 義一二 → 廉一二 → 恥一二 → 了凡 → 啟志. (孝一二班 is renamed **孝二班**.)
- **FR-23** — Parents' ladder: 愛 → 仁 → 福 → 和 → 平.
- **FR-24** — 了凡班 requires a minimum of **2 years** before advancing.
- **FR-25** — 啟志班 is terminal — auto-advance never moves a member out; admin decides.
- **FR-26** — 平班 is terminal and **defaults to repeating**. A parent may instead choose to return to *any* 家長班, selected on the registration form.
- **FR-27** — Minimum age for the entry class is stored as data and editable by admin without a deployment. Current value: **4** (`min_age_years` on 孝二班, migration 0008).
- **FR-29** — A member under the minimum age cannot be enrolled in any class, but may be **physically present in 愛班 with a parent** (stroller behind the class). This is presence, not enrolment: no assignment row, no attendance record, not on the roster. The form must say this rather than simply rejecting.
- **FR-30** — Registration supports **draft save**. Rule 5 (不齊全之表格請恕作廢) gates only the `draft → submitted` transition; a family may save an incomplete form and return to it.
- **FR-31** — Rule 7 (a child needs an attending parent) is waived once the child reaches `teen_solo_age_years` (data, default **13**), after which they may enrol alone.
- **FR-32** — 衣服 size is chosen from a **fixed unisex list** (童裝 2/4/6/8/10/12, 成人 S/M/L/XL) held in `app_settings.uniform_sizes`, and is captured **per registration year** on `registrations.uniform_size` — not on the profile, since sizes change annually.
- **FR-33** — Admin-entered (paper) registration must work for a family with **no phone number and no account**, and must never force an OTP.

**Calendar**
- **FR-28** — The 2027 year begins on the **first Saturday of February 2027 (6 Feb 2027)** and runs to end of October (39 Saturdays generated). Class time **15:15–17:45**, held in `app_settings`. Saturday generation is **dry-run by default**.

### 7.2 Non-Functional

**Security / privacy**
- IC numbers are personal data — never exposed in URLs, logs, or client-side search results beyond a masked form (e.g. last 4).
- Family scope must be enforced server-side, not in the client.
- Changing the passkey relying-party domain invalidates every enrolled passkey — the production domain must be fixed **before** passkey enrolment opens.

**Cost / regulatory (Malaysia)**
- OTP spend ceiling: **RM 100/year** for ~300–800 messages.
- Verified pricing (Sept 2026):
  - Twilio SMS to Malaysia — $0.3389/msg → ~RM 796/yr for 500. **Rejected.**
  - Twilio WhatsApp authentication templates — $0.019/msg → ~RM 45/yr. **Rejected for v1** — needs business verification with unknown lead time, and Jason wants plain phone OTP.
  - **Firebase Phone Auth — chosen for v1.** First 10 SMS/day free, $0.24 after; Blaze plan (card on file). RM 0 at average volume (~1.4/day), but the allowance is **per-day, not pooled** — a 40-OTP registration evening costs ~RM 34.
  - ⚠️ **Firebase is interim, not the answer.** Jason: RM 34 for one evening is too expensive. Malaysian bulk-SMS gateways price well below US-carrier rates — to be evaluated (Q9).
- **Architectural requirement:** the OTP transport must sit behind **Supabase's custom SMS hook**. Do not hardcode Firebase anywhere in the auth flow — swapping providers must be a config change.
- **MCMC rule, effective Sept 2024:** SMS to Malaysian numbers containing **URLs or phone numbers is blocked outright**. Messages require an `RM 0.00` header and brand name or they are truncated. Sender ID is overwritten with a random shortcode — the UI must warn users that the OTP arrives from an unknown number.

**Accessibility (elderly-first)**
- Body text ≥ 17px; tap targets ≥ 48×48px; contrast ≥ 4.5:1 body / 3:1 UI in both themes.
- No colour-only status signals.
- Reduced-motion respected.

**Compatibility**
- Expo (React Native + Web); Web, Android, iOS.
- Traditional Chinese UI, Noto Sans TC.

---

## 8. UX Flow

**Happy path — parent registers a family for 2027**
1. Opens the registration link. Chooses a sign-in method: 手機驗證碼 / Google / Apple. No password prompt anywhere.
2. Identifies the family — by 家庭編號 or by the IC of any existing member. New family → creates one.
3. **Family screen** lists everyone already on record, each showing: name, current class, **suggested 2027 class + reason** (e.g. `了凡班 需修滿 2 年，目前第 1 年`).
4. Confirms/updates shared fields: address, contact numbers.
5. Per adult: marital status, occupation, 出席課程 ✓/✗, uniform size, remark.
6. Per child: school + grade for 2027, uniform size. Under-4s are blocked with a plain reason (`未滿 4 歲，恕不被接受`) plus the 愛班 accompaniment note.
7. Optionally overrides any suggested class, with a note.
8. Answers 報讀原因 and referrer fields.
9. Submits → status `submitted`. Confirmation screen shows what was requested, not what was granted.
10. Prompt: 「加設 Face ID 登入，下次免驗證碼」.
11. Admin reviews the board, confirms or changes each placement → assignment written, family notified.

**Error / edge states**
- Missing required field → inline block at the field, **submission** refused (mirrors 不齊全之表格請恕作廢). Draft-save is always allowed: Rule 5 gates the `draft → submitted` transition only, never the save. Families can fill the form over several sittings and submit when complete.
- Child under `teen_solo_age_years` registered with no attending parent → block with explanation of rule 7.
- Child under 4 → block enrolment, but offer the 愛班 accompaniment note rather than a bare rejection.
- IC already registered in another family → route to admin, do not merge automatically.
- IC fails checksum/format → inline error with the expected format.
- OTP not received → explain the shortcode/unknown-sender behaviour, offer resend and Google/Apple as alternatives.
- Registration closed → read-only view of last year's record with the deadline shown.

---

## 9. Scope & Phasing

**v1 (must ship for the 2027 intake — by Dec 2026)**
- IC identity + family scope + soft auth (OTP first, Google/Apple, passkey enrolment prompt)
- Full registration form covering every §3 field
- Suggestion display + override request
- Admin review board + approval → assignment
- Admin-entered paper fallback
- Calendar generation for 2027

**v1.1 (before first class, Feb 2027)**
- Teacher attendance marking
- Meal booking (family-scoped)
- Info-verification card for members registered on paper

**Later**
- Reports (attendance rates, meal totals)
- 護法 group duties (組務)
- Uniform-size fulfilment tracking
- English/BM toggle

---

## 10. Open Questions

- ~~**Q1 — Minimum age conflict.**~~ **RESOLVED (Jason, Sept 2026): minimum age is 4.** `min_age_years = 4` on 孝二班 via 0008. Under-4s cannot enrol in any class but may attend 愛班 alongside a parent as non-enrolled presence.
- ~~**Q2 — Class time.**~~ **RESOLVED: 3.15pm–5.45pm** (15:15–17:45), stored in `app_settings` via 0008.
- ~~**Q3 — 2027 dates.**~~ **RESOLVED: the year shifts to Feb–Oct 2027** — first class 6 Feb 2027, 39 Saturdays generated by 0007. Deadline date tracked separately as Q10.
- ~~**Q4 — 衣服 sizes.**~~ **RESOLVED: fixed list, unisex, ordered annually.** Adult S/M/L/XL plus child sizes. Stored as a `uniform_sizes` setting (data, not an enum, so sizes can be added without a migration); the order is per registration year, so the size lives on `registrations`, not `profiles`. Label set tracked as Q11.
- ~~**Q5 — Parent attendance enforcement.**~~ **RESOLVED: Rule 7 stands and is intentional** — the point is that the whole family enrols and grows together. The only waiver is age: once a child is a teenager (`app_settings.teen_solo_age_years`, default 13) they may attend alone. Below that, no attending parent → no enrolment.
- ~~**Q6 — What "passkey" means.**~~ **CONFIRMED by Jason: it is the phone's own fingerprint / Face ID prompt.** The biometric unlocks a key held in the device's secure element; the fingerprint never leaves the phone and the app never sees it. Remaining piece is the domain — see Q6 under Still open.
- ~~**Q7 — WhatsApp Business onboarding.**~~ **RESOLVED: drop WhatsApp for v1; use phone-number OTP over SMS via Firebase Phone Auth.** WhatsApp was only ever a cost dodge, not a feature — Twilio SMS to Malaysia is ~RM796/yr at our volume, Twilio WhatsApp ~RM45/yr but needs business verification with unknown lead time. Firebase Phone Auth gives **10 free SMS/day** (Malaysia $0.24 after), and at ~1.4 OTP/day average that is **RM0**. Residual risk: the free tier is per-day, not pooled, so a registration-night rush of ~40 OTPs costs ~RM34 that evening. **Jason (Sept 2026): RM34 for one evening is too expensive — Firebase is the v1 default only because it ships fastest, NOT the final answer.** Local Malaysian SMS gateways (e.g. iSMS, OneWaySMS, MoceanAPI, Telekom/Maxis bulk-SMS resellers) advertise far lower per-SMS rates than the US-carrier pricing Firebase/Twilio charge. ACTION: price local providers before registration season opens and swap the OTP transport if cheaper. Supabase supports a custom SMS hook, so the provider is swappable without touching the auth flow — keep that seam clean and do not hardcode Firebase. Requires a Blaze plan (card on file). MCMC rules still apply: **no URLs or phone numbers inside the SMS body**, so OTP codes only, never magic links.
- ~~**Q8 — Offline registration.**~~ **RESOLVED: paper forms continue in 2027; admin enters them into the app manually.** Admin-entered registration is a first-class path, not an afterthought — it must allow a registration with **no phone number and no account** on the family, and must not force OTP. Admin-created rows are attributed via `submitted_by` so paper vs self-serve stays auditable.

### Still open

- **Q6 — Production domain** for the passkey relying-party ID. ⚠️ Blocks passkey enrolment; freeze before anyone enrols. (owner: Jason)
- **Q9 — Cheaper Malaysian SMS gateway.** Firebase's ~RM 34 burst-evening cost is unacceptable. Evaluate local gateways on price, delivery rate across all 3 telcos, and MCMC compliance; wire through Supabase's custom SMS hook. (owner: Jason + me, before registration opens)
- **Q10 — 2027 registration deadline date.** 2026's was 30 Nov. (owner: Jason)
- **Q11 — Child uniform size labels.** 0009 assumes numeric 童裝 2/4/6/8/10/12 — confirm against what the supplier actually stocks. (owner: Jason)

---

## 11. Risks & Mitigations

**Elderly members cannot complete online registration unaided**
- Impact: High · Likelihood: High
- Mitigation: paper fallback stays for 2027; admin-entered forms are a first-class path, not an afterthought. Consider a staffed registration Saturday.

**Registration-night OTP burst blows the budget**
- Impact: Medium (~RM 34 per burst evening on Firebase) · Likelihood: Medium
- Mitigation: keep the transport behind Supabase's custom SMS hook so a cheaper local gateway can be swapped in (Q9); set a hard app-level send cap and a billing alert at RM 50; encourage passkey/Google/Apple enrolment so returning members need no OTP at all.

**Under-4 children turned away at the door**
- Impact: Medium — a rejected family may not return · Likelihood: Medium
- Mitigation: the form must present the 愛班 accompaniment option, not a bare rejection. Rule 8 excludes them from *enrolment*, not from the room.

**IC collisions / missing ICs in the existing 614-member data**
- Impact: High — IC is the identity key · Likelihood: Medium
- Mitigation: run a normalise-and-dedupe audit over existing records **before** opening registration; route conflicts to admin rather than auto-merging.

**Passkey domain changed after enrolment**
- Impact: High — all passkeys invalidated · Likelihood: Low
- Mitigation: resolve Q6 before enrolment opens; document the domain as frozen.

**Family scope leaks staff data (teacher's spouse sees rosters)**
- Impact: High · Likelihood: Low — covered by tests in `supabase/tests/test_0007.sql`
- Mitigation: keep the regression test; any new table gets an explicit family-vs-account scope decision.

**Mac/NAS two-way sync resurrects deleted files, corrupting the repo**
- Impact: Medium · Likelihood: High (has already happened)
- Mitigation: switch to one-way NAS → Mac; Windows side must pull from GitHub, not rely on file sync, since commits now originate on the Mac.

---

## 12. Dependencies

- **Supabase Auth** — passkeys (experimental, requires supabase-js ≥ 2.105.0), Apple/Google OAuth, phone OTP via the custom SMS hook.
- **Firebase Auth** — the v1 OTP transport; requires Blaze plan (card on file). To be replaced by a cheaper Malaysian gateway (Q9) — keep it behind the hook.
- ~~Twilio WhatsApp~~ — dropped for v1.
- **Apple Developer account** — Sign in with Apple, required on iOS.
- **檳城鐘靈獨立中學** — venue; Saturday calendar depends on their availability.
- **高明山 (016-440 9991)** — registration enquiries contact printed on the form; likely the human fallback in-app too.
- **Existing member data** — 614 records must be IC-audited before registration opens.
- **Migration `0007`** — committed; implements FR-1..5, FR-9, FR-11..13, FR-15..17, FR-22..28.
- **Migration `0008`** — committed; age gate = 4 (FR-27, FR-29), class time 15:15–17:45 (FR-28), `teen_solo_age_years` (FR-31).
- **Migration `0009`** — committed; uniform sizes (FR-32).
- **Test suite** — `supabase/tests/run.sh`, 49 assertions passing on real Postgres 16.
