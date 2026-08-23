#!/usr/bin/env python3
"""
Migrate legacy Excel data into the new Supabase schema.

Inputs (from dzg-management/admin_backend/OtherDocs):
  - UnionALL.xlsx           1,657 member rows (家庭編號, 學員編號, names, IC, per-year 班名/出席…)
  - DZG_User_Update_*.xlsx  614 login users (ic, password[plaintext—discarded], rights, room, job…)

Outputs (supabase/seed/output/):
  - families.csv, profiles.csv, enrollments.csv  → import via Supabase Table Editor or COPY
  - auth_users.jsonl                             → create via Admin API (service key) with a
                                                   temp password + forced reset; plaintext
                                                   legacy passwords are NOT migrated.

Usage:
  pip install openpyxl
  python migrate_unionall.py path/to/UnionALL.xlsx
"""
import csv
import json
import re
import sys
import uuid
from pathlib import Path

import openpyxl

YEAR_CLASS_COLS = {  # column header → year
    '2018班名': 2018, '2019班名': 2019, '2020班名': 2020,
    '2022班名': 2022, '2023班名': 2023,
}

def clean_ic(v) -> str:
    return re.sub(r'[^0-9A-Za-z]', '', str(v or '')).upper()

def main(xlsx_path: str) -> None:
    out = Path(__file__).parent / 'output'
    out.mkdir(exist_ok=True)

    wb = openpyxl.load_workbook(xlsx_path, read_only=True)
    ws = wb.active
    rows = ws.iter_rows(values_only=True)
    header = [str(h).strip() if h else '' for h in next(rows)]
    idx = {h: i for i, h in enumerate(header)}

    families: dict[int, dict] = {}
    profiles: list[dict] = []
    enrollments: list[dict] = []
    seen_ic: set[str] = set()

    for r in rows:
        def col(name):
            i = idx.get(name)
            return r[i] if i is not None and i < len(r) else None

        ic = clean_ic(col('新身份證號碼'))
        if not ic or ic in seen_ic:
            continue  # log duplicates separately in a real run
        seen_ic.add(ic)

        fam_raw = str(col('家庭編號') or '').strip()
        fam_id = int(fam_raw) if fam_raw.isdigit() else None
        if fam_id is not None and fam_id not in families:
            families[fam_id] = {
                'family_id': fam_id,
                'address': col('地址1') or '',
                'phone': col('聯絡號碼1') or '',
                'remark': '',
            }

        pid = str(uuid.uuid4())
        member_raw = str(col('學員編號') or '').strip()
        dob = col('出生日期')
        profiles.append({
            'id': pid,
            'member_id': int(member_raw) if member_raw.isdigit() else '',
            'family_id': fam_id if fam_id is not None else '',
            'name_en': col('英文姓名') or '',
            'name_zh': col('中文姓名') or '',
            'ic': ic,
            'dob': dob.date().isoformat() if hasattr(dob, 'date') else '',
            'relationship': col('家庭關係') or '',
            'occupation': col('職業') or '',
            'status': 'approved',
            'active': 'true',
            'year_joined': col('報名年份') or '',
        })

        for colname, year in YEAR_CLASS_COLS.items():
            section = str(col(colname) or '').strip()
            if section:
                enrollments.append({'profile_uuid': pid, 'section': section, 'year': year})

    def write_csv(name: str, fieldnames: list[str], data: list[dict]) -> None:
        with open(out / name, 'w', newline='', encoding='utf-8-sig') as f:
            w = csv.DictWriter(f, fieldnames=fieldnames)
            w.writeheader()
            w.writerows(data)

    write_csv('families.csv', ['family_id', 'address', 'phone', 'remark'], list(families.values()))
    write_csv('profiles.csv',
              ['id', 'member_id', 'family_id', 'name_en', 'name_zh', 'ic', 'dob',
               'relationship', 'occupation', 'status', 'active', 'year_joined'], profiles)
    write_csv('enrollments.csv', ['profile_uuid', 'section', 'year'], enrollments)

    # Auth users: created via Admin API so passwords are hashed; temp password forces reset.
    with open(out / 'auth_users.jsonl', 'w', encoding='utf-8') as f:
        for p in profiles:
            f.write(json.dumps({
                'id': p['id'],
                'email': f"{p['ic']}@dzg.internal",
                'email_confirm': True,
                'password': 'CHANGE-ME-' + p['ic'][-4:],  # replace with random + printed list
                'user_metadata': {'must_reset': True},
            }, ensure_ascii=False) + '\n')

    print(f"families={len(families)} profiles={len(profiles)} enrollments={len(enrollments)}")
    print(f"Output → {out}")
    print("NOTE: enrollments.csv uses section names; map to classes(class_type_id, section, year) "
          "after confirming which course type each legacy 班名 belongs to.")

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '../../..'
         '/dzg-management/admin_backend/OtherDocs/allUsersInDb/UnionALL.xlsx')
