#!/usr/bin/env python3
"""
ONE-TIME full import: Excel → Supabase. After this, the DB is the single
source of truth — no more excels.

Sources:
  UnionALL.xlsx            → personal data (1,657 members, 541 families)
  DZG_User_Update_*.xlsx   → rights + group membership (613 users)

Creates: families, groups (as needed), auth users (default password =
LAST 6 CHARACTERS OF IC, must_change_password=true), profiles.
Idempotent: members whose IC already exists in profiles are skipped.

Usage:
  pip install openpyxl requests
  python import_all.py \
    --url https://gwslevcrarfkikhkjecx.supabase.co \
    --service-key <SERVICE_ROLE_KEY>          # Dashboard → Settings → API (secret!)
    [--dry-run]

The service key is used LOCALLY only — never put it in the app.
"""
import argparse
import re
import sys
import time
from pathlib import Path

import openpyxl
import requests

HERE = Path(__file__).parent
UNIONALL = HERE / '../../../dzg-management/admin_backend/OtherDocs/allUsersInDb/UnionALL.xlsx'
USERDB   = HERE / '../../../dzg-management/admin_backend/OtherDocs/allUsersInDb/DZG_User_Update_20230313.xlsx'

MARRIAGE = {'已婚': 'M', '單身': 'S', '離異': 'D'}

def clean_ic(v) -> str:
    return re.sub(r'[^0-9A-Za-z]', '', str(v or '')).upper()

def map_rights(old: int) -> int:
    """Old scheme: 1=組長 2=護法 4=老師+學生 8=老師+組長 16=管理員
       New atomic: 護法=1 組長=2 老師=4 管理員=8"""
    new = 0
    if old & 1:  new |= 2
    if old & 2:  new |= 1
    if old & 4:  new |= 4
    if old & 8:  new |= 6
    if old & 16: new |= 8
    return new

def group_name(job: str) -> str | None:
    job = (job or '').strip()
    if not job or job in ('學員', '弟子規老師', '秘書處'):
        return None
    return job[:-1] if job.endswith('組') else job

def load_excels():
    wb = openpyxl.load_workbook(UNIONALL, read_only=True)
    rows = list(wb.active.iter_rows(values_only=True))
    hdr = {str(h).strip(): i for i, h in enumerate(rows[0]) if h}

    def col(r, name):
        i = hdr.get(name)
        return r[i] if i is not None and i < len(r) else None

    wb2 = openpyxl.load_workbook(USERDB, read_only=True)
    rows2 = list(wb2.active.iter_rows(values_only=True))
    h2 = {str(h).strip(): i for i, h in enumerate(rows2[0]) if h}
    rights_by_ic = {}
    for r in rows2[1:]:
        ic = clean_ic(r[h2['ic']])
        if ic:
            rights_by_ic[ic] = {
                'rights': map_rights(int(r[h2['rights']] or 0)),
                'group': group_name(str(r[h2['job']] or '')),
                'mobile': str(r[h2['mobile']] or '') or None,
                'active': bool(r[h2['active']]) if r[h2['active']] is not None else True,
            }

    families, members, skipped = {}, [], []
    for r in rows2[0:0]:  # placeholder to keep structure clear
        pass
    for r in rows[1:]:
        ic = clean_ic(col(r, '新身份證號碼'))
        if not ic:
            skipped.append(f"no IC: {col(r, '中文姓名')} / {col(r, '英文姓名')} (家庭 {col(r, '家庭編號')})")
            continue
        fam_raw = str(col(r, '家庭編號') or '').strip()
        fam_id = int(fam_raw) if fam_raw.isdigit() else None
        if fam_id is not None and fam_id not in families:
            families[fam_id] = {
                'family_id': fam_id,
                'address': str(col(r, '地址1') or '') or None,
                'phone': str(col(r, '聯絡號碼1') or '') or None,
                'introducer': str(col(r, '介紹者姓名') or '') or None,
                'introducer_contact': str(col(r, '介紹者電話號碼') or '') or None,
            }
        extra = rights_by_ic.get(ic, {})
        dob = col(r, '出生日期')
        member_raw = str(col(r, '學員編號') or '').strip()
        members.append({
            'ic': ic,
            'family_id': fam_id,
            'member_id': int(member_raw) if member_raw.isdigit() else None,
            'name_zh': str(col(r, '中文姓名') or '') or None,
            'name_en': str(col(r, '英文姓名') or '') or None,
            'dob': dob.date().isoformat() if hasattr(dob, 'date') else None,
            'relationship': str(col(r, '家庭關係') or '') or None,
            'occupation': str(col(r, '職業') or '') or None,
            'marriage': MARRIAGE.get(str(col(r, '婚姻狀況') or '').strip()),
            'phone': extra.get('mobile') or str(col(r, '聯絡號碼1') or '') or None,
            'year_joined': int(str(col(r, '報名年份') or 0) or 0) or None,
            'shirt_size': str(col(r, '衣服號碼') or '') or None,
            'school': str(col(r, '學校') or '') or None,
            'grade': str(col(r, '年級') or '') or None,
            'remark': str(col(r, '備註') or '') or None,
            'rights': extra.get('rights', 0),
            'group': extra.get('group'),
            'active': extra.get('active', True),
        })
    return families, members, skipped

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', required=True)
    ap.add_argument('--service-key', required=True)
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    H = {'apikey': args.service_key, 'Authorization': f'Bearer {args.service_key}'}
    HJ = {**H, 'Content-Type': 'application/json', 'Prefer': 'return=representation'}
    rest = f'{args.url}/rest/v1'

    families, members, skipped = load_excels()
    print(f'parsed: {len(families)} families, {len(members)} members, {len(skipped)} skipped (no IC)')
    for line in skipped:
        print('  SKIP', line)
    if args.dry_run:
        rights_count = sum(1 for m in members if m['rights'] > 0)
        print(f'dry run OK — {rights_count} members carry rights>0')
        return

    # 1. groups
    group_names = sorted({m['group'] for m in members if m['group']})
    r = requests.get(f'{rest}/groups?select=id,name', headers=H); r.raise_for_status()
    group_ids = {g['name']: g['id'] for g in r.json()}
    for name in group_names:
        if name not in group_ids:
            r = requests.post(f'{rest}/groups', headers=HJ, json={'name': name}); r.raise_for_status()
            group_ids[name] = r.json()[0]['id']
    print(f'groups ready: {len(group_ids)}')

    # 2. families (upsert)
    r = requests.post(f'{rest}/families?on_conflict=family_id', json=list(families.values()),
                      headers={**HJ, 'Prefer': 'resolution=merge-duplicates'})
    r.raise_for_status()
    print(f'families upserted: {len(families)}')

    # 3. existing profiles → skip set
    existing = set()
    r = requests.get(f'{rest}/profiles?select=ic&limit=5000', headers=H); r.raise_for_status()
    existing = {p['ic'] for p in r.json()}
    print(f'already in DB: {len(existing)}')

    # 4. auth users + profiles
    created = errors = 0
    for i, m in enumerate(members):
        if m['ic'] in existing:
            continue
        password = m['ic'][-6:]  # default password = last 6 of IC
        r = requests.post(f'{args.url}/auth/v1/admin/users', headers=HJ, json={
            'email': f"{m['ic']}@dzg.internal", 'password': password, 'email_confirm': True,
        })
        if r.status_code >= 400:
            print(f"  ERR auth {m['ic']}: {r.text[:120]}"); errors += 1; continue
        uid = r.json()['id']
        profile = {k: v for k, v in m.items() if k not in ('group', 'active')}
        profile.update({
            'id': uid,
            'group_id': group_ids.get(m['group']) if m['group'] else None,
            'active': m['active'],
            'status': 'approved',
            'must_change_password': True,
        })
        r = requests.post(f'{rest}/profiles', headers=HJ, json=profile)
        if r.status_code >= 400:
            print(f"  ERR profile {m['ic']}: {r.text[:120]}")
            requests.delete(f'{args.url}/auth/v1/admin/users/{uid}', headers=H)  # rollback
            errors += 1; continue
        created += 1
        if created % 100 == 0:
            print(f'  …{created} created'); time.sleep(0.5)

    print(f'DONE: created={created} skipped_existing={len(existing)} errors={errors}')
    print('Default password for everyone = LAST 6 CHARACTERS OF THEIR IC.')

if __name__ == '__main__':
    sys.exit(main())
