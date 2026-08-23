# 弟子規家親共修班 — Attendance System

Cross-platform app (Web / Android / iOS) built with Expo + React Native Web + TypeScript, backed by Supabase. Replaces the legacy PHP `dzg-management` system (login, attendance, per-family food count).

See **DEVELOPMENT_PLAN.md** for full architecture, phases, and open questions.

## Setup

1. **Install** (Node 20+):
   ```bash
   npm install
   npx expo install --fix   # align native deps with the installed Expo SDK
   ```
2. **Supabase**: create a project at supabase.com, then run `supabase/migrations/0001_initial_schema.sql` in the SQL editor. Enable the custom access token hook: Dashboard → Authentication → Hooks → Custom Access Token → `public.custom_access_token_hook`.
3. **Env**: `cp .env.example .env` and fill in the project URL + anon key.
4. **Run**:
   ```bash
   npm run web       # browser
   npm run android   # Expo Go / emulator
   npm run ios
   ```

## Data migration

```bash
pip install openpyxl
python supabase/seed/migrate_unionall.py ../dzg-management/admin_backend/OtherDocs/allUsersInDb/UnionALL.xlsx
```
Outputs CSVs + `auth_users.jsonl` to `supabase/seed/output/`. Import CSVs via Table Editor; create auth users through the Admin API (service key, server-side only). Legacy plaintext passwords are deliberately not migrated — users get temp passwords + forced reset.

## Project structure

```
app/                    expo-router routes
  (auth)/               login, register (gated by registration_open toggle)
  (app)/                protected tabs, shown per rights bit:
    dashboard           學生 baseline — family, classes, attendance
    meals               food pre-booking + 膳食組 totals
    attendance          老師 (bit 4)
    group               護法組長 (bit 2, scoped by group_id)
    admin               管理員 (bit 8) — registration toggle works today
src/
  lib/permissions.ts    rights bitmask (護法=1 組長=2 老師=4 管理員=8; 學生=0 baseline)
  lib/supabase.ts       client (AsyncStorage on native)
  lib/opencc.ts         簡→繁 conversion helper
  hooks/useAuth.tsx     session + profile + rights context
supabase/
  migrations/           schema, RLS, JWT rights hook
  seed/                 Excel → CSV migration script
```

## Permissions

Client hides tabs by bitmask; **RLS enforces server-side** — the client checks are UX only. `老師+護法組長 = 4|2 = 6`; full access = 15.
