import { supabase } from '@/lib/supabase';
import { fetchAll, type Sheet } from '@/lib/exports';

const RIGHTS_LABELS: [number, string][] = [[8, '管理員'], [4, '老師'], [2, '組長'], [1, '護法']];
const rightsText = (r: number) =>
  RIGHTS_LABELS.filter(([bit]) => r & bit).map(([, label]) => label).join('+') || '學員';

/**
 * 全體學員 Excel — everything admin needs to arrange classes offline.
 * Sheet 學員: one row per member; Sheet 家庭: one row per family.
 */
export async function buildUsersWorkbook(year: number): Promise<Sheet[]> {
  const [profiles, families, groups, assignments, classes] = await Promise.all([
    fetchAll<Record<string, unknown>>((from, to) =>
      supabase.from('profiles').select('*').order('family_id').range(from, to)),
    fetchAll<Record<string, unknown>>((from, to) =>
      supabase.from('families').select('*').order('family_id').range(from, to)),
    supabase.from('groups').select('id, name').then((r) => r.data ?? []),
    fetchAll<{ profile_id: string; class_id: number }>((from, to) =>
      supabase.from('assignments').select('profile_id, class_id').eq('year', year).range(from, to)),
    supabase.from('classes').select('id, name').then((r) => r.data ?? []),
  ]);

  const groupName = Object.fromEntries(groups.map((g) => [g.id, g.name]));
  const className = Object.fromEntries(classes.map((c) => [c.id, c.name]));
  const assignedClass = Object.fromEntries(assignments.map((a) => [a.profile_id, className[a.class_id]]));

  const memberRows = [
    ['家庭編號', '學員編號', '中文姓名', '英文姓名', '身份證號碼', '家庭關係', '出生日期',
     '電話', '職業', '學校', '年級', '衣服號碼', '報名年份', '組別', '身份',
     `${year}班級`, '狀態', '啟用', '備註'],
    ...profiles.map((p) => [
      p.family_id as number, p.member_id as number, p.name_zh as string, p.name_en as string,
      p.ic as string, p.relationship as string, p.dob as string,
      p.phone as string, p.occupation as string, p.school as string, p.grade as string,
      p.shirt_size as string, p.year_joined as number,
      p.group_id ? groupName[p.group_id as number] : null,
      rightsText((p.rights as number) ?? 0),
      assignedClass[p.id as string] ?? '未分配',
      p.status as string, p.active ? '是' : '否', p.remark as string,
    ] as (string | number | null)[]),
  ];

  const familyRows = [
    ['家庭編號', '地址', '電話', '車牌', '介紹人', '介紹人電話', '備註'],
    ...families.map((f) => [
      f.family_id as number, f.address as string, f.phone as string, f.car_plate as string,
      f.introducer as string, f.introducer_contact as string, f.remark as string,
    ] as (string | number | null)[]),
  ];

  return [
    { name: '學員', rows: memberRows },
    { name: '家庭', rows: familyRows },
  ];
}

/**
 * 全年出席 Excel — one sheet per class: student rows × session columns
 * (✓ 出席 / ✗ 缺席 / 假 請假 / blank 未記錄) + totals; plus a 總覽 sheet.
 */
export async function buildAttendanceWorkbook(year: number): Promise<Sheet[]> {
  const [sessions, assignments, attendance, classes] = await Promise.all([
    supabase.from('class_sessions')
      .select('id, session_date')
      .gte('session_date', `${year}-01-01`).lte('session_date', `${year}-12-31`)
      .eq('status', 'scheduled').order('session_date')
      .then((r) => r.data ?? []),
    fetchAll<{ profile_id: string; class_id: number; profiles: { name_zh: string | null; name_en: string | null } | null }>(
      (from, to) => supabase.from('assignments')
        .select('profile_id, class_id, profiles(name_zh, name_en)')
        .eq('year', year).range(from, to) as never),
    fetchAll<{ session_id: number; profile_id: string; status: string }>((from, to) =>
      supabase.from('attendance').select('session_id, profile_id, status').range(from, to)),
    supabase.from('classes').select('id, name').order('id').then((r) => r.data ?? []),
  ]);

  const symbol: Record<string, string> = { 出席: '✓', 缺席: '✗', 請假: '假' };
  const markMap = new Map(attendance.map((a) => [`${a.session_id}:${a.profile_id}`, a.status]));
  const sheets: Sheet[] = [];
  const overview: (string | number | null)[][] = [['班級', '學員數', '平均出席率']];

  for (const cls of classes) {
    const roster = assignments.filter((a) => a.class_id === cls.id);
    if (!roster.length) continue;

    const rows: (string | number | null)[][] = [
      ['姓名', ...sessions.map((s) => s.session_date.slice(5)), '出席', '缺席', '請假', '出席率'],
    ];
    let rateSum = 0;
    for (const member of roster) {
      const marks = sessions.map((s) => markMap.get(`${s.id}:${member.profile_id}`) ?? null);
      const counts = { 出席: 0, 缺席: 0, 請假: 0 };
      for (const m of marks) if (m) counts[m as keyof typeof counts]++;
      const total = counts.出席 + counts.缺席 + counts.請假;
      const rate = total ? Math.round((counts.出席 / total) * 100) : 0;
      rateSum += rate;
      rows.push([
        member.profiles?.name_zh ?? member.profiles?.name_en ?? member.profile_id,
        ...marks.map((m) => (m ? symbol[m] : null)),
        counts.出席, counts.缺席, counts.請假, `${rate}%`,
      ]);
    }
    overview.push([cls.name, roster.length, `${Math.round(rateSum / roster.length)}%`]);
    sheets.push({ name: cls.name, rows });
  }

  return [{ name: '總覽', rows: overview }, ...sheets];
}

/** 班級總結 PDF body — per-class attendance summary table for the year. */
export async function buildClassSummaryBody(year: number): Promise<string> {
  const sheets = await buildAttendanceWorkbook(year);
  const overview = sheets[0].rows.slice(1);
  const rows = overview
    .map(([name, count, rate]) => `<tr><td>${name}</td><td class="num">${count}</td><td class="num">${rate}</td></tr>`)
    .join('');
  return `<table>
    <tr><th>班級</th><th>學員數</th><th>平均出席率</th></tr>
    ${rows}
  </table>`;
}
