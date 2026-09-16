/**
 * /preview — design gallery for the new UI system.
 *
 * Renders every core surface (login, 首頁, 點名, 膳食, counter, admin table,
 * class kanban, calendar) with mock data. No auth, no supabase.
 *
 * Delete this file (and remove the /preview link) once the real screens ship.
 */
import { Stack } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import {
  Banner,
  Button,
  Card,
  Chip,
  Cluster,
  Column,
  Divider,
  Field,
  Input,
  LotusMark,
  Row,
  Screen,
  Segmented,
  Skeleton,
  StatusChip,
  T,
  type AttendanceStatus,
} from '@/ui';
import { contentMaxWidth, hit, radii, sidebarWidth, space, type } from '@/theme/tokens';

// ────────────────────────────────────────────────────────────
// Mock data
// ────────────────────────────────────────────────────────────

const MOCK_ROSTER = [
  { id: '1', name: '陳美玲', ic: '2011', status: 'present' as AttendanceStatus },
  { id: '2', name: '林建宏', ic: '4423', status: 'present' as AttendanceStatus },
  { id: '3', name: '黃詩涵', ic: '7789', status: 'excused' as AttendanceStatus },
  { id: '4', name: '王志豪', ic: '1102', status: 'absent' as AttendanceStatus },
  { id: '5', name: '李佳穎', ic: '9931', status: 'present' as AttendanceStatus },
  { id: '6', name: '張哲維', ic: '5567', status: 'unmarked' as AttendanceStatus },
  { id: '7', name: '吳沛穎', ic: '3348', status: 'present' as AttendanceStatus },
  { id: '8', name: '劉宗翰', ic: '6672', status: 'unmarked' as AttendanceStatus },
];

const CLASSES = [
  '一年級甲', '一年級乙', '二年級甲', '二年級乙', '三年級甲',
  '三年級乙', '四年級甲', '四年級乙', '五年級', '六年級',
  '國中組', '高中組', '家長甲班', '家長乙班',
];

const MEMBERS = [
  { family: '陳', people: [
    { name: '陳志明', role: '家長', ic: '780412…3521', cls: '家長甲班', verified: true },
    { name: '陳美玲', role: '學員', ic: '110226…2011', cls: '一年級甲', verified: true },
    { name: '陳小華', role: '學員', ic: '150807…8842', cls: '未分班', verified: false },
  ]},
  { family: '林', people: [
    { name: '林建國', role: '家長', ic: '720905…4429', cls: '家長甲班', verified: true },
    { name: '林建宏', role: '學員', ic: '111103…4423', cls: '一年級甲', verified: true },
  ]},
  { family: '黃', people: [
    { name: '黃振宇', role: '家長', ic: '691216…9982', cls: '家長乙班', verified: false },
    { name: '黃詩涵', role: '學員', ic: '120620…7789', cls: '二年級甲', verified: true },
  ]},
];

// ────────────────────────────────────────────────────────────
// Section header
// ────────────────────────────────────────────────────────────
function Section({ id, title, subtitle, children }: { id: string; title: string; subtitle?: string; children: React.ReactNode }) {
  const { palette } = useTheme();
  return (
    <View
      // @ts-ignore web anchor
      nativeID={id}
      style={{ gap: space.x4, paddingTop: space.x8, paddingBottom: space.x6 }}
    >
      <View style={{ gap: 4 }}>
        <T v="section">{title}</T>
        {subtitle && <T v="body" muted>{subtitle}</T>}
      </View>
      <View style={{ height: 1, backgroundColor: palette.hairline }} />
      {children}
    </View>
  );
}

// ────────────────────────────────────────────────────────────
// Login preview
// ────────────────────────────────────────────────────────────
function LoginPreview() {
  const { palette } = useTheme();
  return (
    <Card meander>
      <Column gap={space.x5}>
        <View style={{ alignItems: 'center', gap: space.x3, paddingTop: space.x2 }}>
          {/* Real brand asset — peony/lotus medallion with vermillion ring */}
          <View
            style={{
              width: 108, height: 108, borderRadius: 54,
              alignItems: 'center', justifyContent: 'center',
              backgroundColor: palette.brandSoft,
              padding: 6,
              borderWidth: 1.5,
              borderColor: palette.brand,
            }}
          >
            <View style={{ width: 92, height: 92, borderRadius: 46, overflow: 'hidden', backgroundColor: palette.canvas }}>
              <Image
                source={require('../assets/flower/flower.poster.jpg')}
                style={{ width: '100%', height: '100%' }}
                resizeMode="cover"
              />
            </View>
          </View>
          <T v="caption" muted style={{ letterSpacing: 3, marginTop: 4 }}>入則孝 · 出則悌 · 謹而信 · 汎愛眾</T>
          <T v="page" style={{ textAlign: 'center' }}>弟子規家親共修班</T>
        </View>
        <Field label="身份證號碼 (IC)"><Input placeholder="例：981226075111" /></Field>
        <Field label="密碼" hint="首次登入請使用 IC 後 6 位"><Input placeholder="••••••" secureTextEntry /></Field>
        <Button label="登入" size="lg" full />
        <View style={{ alignItems: 'center' }}>
          <T v="body" color={palette.brand}>新學員報名 →</T>
        </View>
      </Column>
    </Card>
  );
}

// ────────────────────────────────────────────────────────────
// 首頁 (dashboard) preview
// ────────────────────────────────────────────────────────────
function DashboardPreview() {
  const { palette } = useTheme();
  return (
    <Column gap={space.x4}>
      {/* Hero: This Saturday */}
      <Card index={0}>
        <Column gap={space.x3}>
          <Cluster gap={space.x2}>
            <Chip label="本週六" tone="brand" active />
            <T v="caption" muted>8月29日 · 第 32 週</T>
          </Cluster>
          <T v="page">上課日 · 一年級甲</T>
          <T v="body" muted>08:30 開始 · 講師 陳老師 · 教室 A201</T>
          <Cluster gap={space.x2}>
            <Chip label="訂餐截止 週五 21:00" tone="warning" active />
            <Chip label="剩 4 小時" tone="warning" />
          </Cluster>
          <Cluster gap={space.x2}>
            <Button label="訂餐 (3 人)" size="lg" />
            <Button label="查看課表" size="lg" variant="secondary" />
          </Cluster>
        </Column>
      </Card>

      {/* Family strip */}
      <Card index={1}>
        <Column gap={space.x3}>
          <T v="card">我的家人</T>
          <Cluster gap={space.x3}>
            {[
              { n: '陳志明', c: '家長甲班', s: 'present' as const },
              { n: '陳美玲', c: '一年級甲', s: 'present' as const },
              { n: '陳小華', c: '未分班', s: 'unmarked' as const },
            ].map((p) => (
              <View
                key={p.n}
                style={{
                  minWidth: 140,
                  borderRadius: radii.md,
                  padding: space.x3,
                  backgroundColor: palette.surfaceAlt,
                  gap: 4,
                }}
              >
                <T v="bodyStrong">{p.n}</T>
                <T v="caption" muted>{p.c}</T>
                <View style={{ marginTop: 6 }}><StatusChip status={p.s} /></View>
              </View>
            ))}
          </Cluster>
        </Column>
      </Card>

      {/* Attendance history sparkline */}
      <Card index={2}>
        <Column gap={space.x3}>
          <Cluster gap={space.x2} style={{ justifyContent: 'space-between' }}>
            <T v="card">出席紀錄 · 近 8 週</T>
            <T v="caption" color={palette.brand}>查看全部 →</T>
          </Cluster>
          <Cluster gap={space.x2}>
            {['present','present','excused','present','present','absent','present','present'].map((s, i) => (
              <View
                key={i}
                style={{
                  width: 34, height: 34, borderRadius: 6,
                  backgroundColor:
                    s === 'present' ? palette.success
                    : s === 'absent' ? palette.danger
                    : palette.warning,
                  opacity: 0.85,
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <T v="caption" color={palette.onBrand} style={{ fontWeight: '700' as any }}>
                  {32 - 7 + i}
                </T>
              </View>
            ))}
          </Cluster>
          <Cluster gap={space.x3}>
            <Cluster gap={4}><View style={{ width:8,height:8,borderRadius:4,backgroundColor:palette.success }} /><T v="caption" muted>出席</T></Cluster>
            <Cluster gap={4}><View style={{ width:8,height:8,borderRadius:4,backgroundColor:palette.warning }} /><T v="caption" muted>請假</T></Cluster>
            <Cluster gap={4}><View style={{ width:8,height:8,borderRadius:4,backgroundColor:palette.danger }} /><T v="caption" muted>缺席</T></Cluster>
          </Cluster>
        </Column>
      </Card>
    </Column>
  );
}

// ────────────────────────────────────────────────────────────
// 點名 (attendance) preview — the money screen
// ────────────────────────────────────────────────────────────
function AttendancePreview() {
  const { palette } = useTheme();
  const bp = useBreakpoint();
  const isMobile = bp !== 'desktop';
  const [rows, setRows] = useState(MOCK_ROSTER);

  const counts = useMemo(() => ({
    present: rows.filter((r) => r.status === 'present').length,
    absent: rows.filter((r) => r.status === 'absent').length,
    excused: rows.filter((r) => r.status === 'excused').length,
    unmarked: rows.filter((r) => r.status === 'unmarked').length,
    total: rows.length,
  }), [rows]);

  const setAll = () => setRows(rows.map((r) => ({ ...r, status: 'present' as const })));

  return (
    <Column gap={space.x4}>
      {/* Header card */}
      <Card index={0}>
        <Column gap={space.x3}>
          <Cluster gap={space.x2} style={{ justifyContent: 'space-between' }}>
            <View>
              <T v="card">一年級甲 · 08:30 場次</T>
              <T v="caption" muted>2026年8月29日 · 陳老師</T>
            </View>
            <Chip label={`${counts.present + counts.absent + counts.excused}/${counts.total} 已點`} tone="brand" active />
          </Cluster>
          <Cluster gap={space.x2}>
            <Chip label={`出席 ${counts.present}`} tone="success" active dot />
            <Chip label={`缺席 ${counts.absent}`} tone="danger" active dot />
            <Chip label={`請假 ${counts.excused}`} tone="warning" active dot />
            <Chip label={`未點 ${counts.unmarked}`} tone="neutral" />
          </Cluster>
          <Cluster gap={space.x2}>
            <Button label="全部出席" size="lg" onPress={setAll} />
            <Button label="儲存 · 已自動保存" size="lg" variant="secondary" />
          </Cluster>
        </Column>
      </Card>

      {/* Roster */}
      <Card index={1} padded={false}>
        {rows.map((r, i) => (
          <View key={r.id} style={{
            paddingHorizontal: space.x4,
            paddingVertical: space.x3,
            borderBottomWidth: i === rows.length - 1 ? 0 : 1,
            borderBottomColor: palette.hairline,
            flexDirection: isMobile ? 'column' : 'row',
            alignItems: isMobile ? 'stretch' : 'center',
            gap: space.x3,
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.x3 }}>
              <View style={{
                width: 44, height: 44, borderRadius: 22,
                backgroundColor: palette.brandSoft,
                alignItems: 'center', justifyContent: 'center',
              }}>
                <T v="bodyStrong" color={palette.brand}>{r.name[0]}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T v="bodyStrong">{r.name}</T>
                <T v="caption" faint>IC ••••{r.ic}</T>
              </View>
            </View>
            <View style={isMobile ? { width: '100%' } : { minWidth: 300 }}>
              <Segmented
                value={r.status === 'unmarked' ? null : r.status}
                options={[
                  { value: 'present', label: '出席', tone: 'success' },
                  { value: 'excused', label: '請假', tone: 'warning' },
                  { value: 'absent', label: '缺席', tone: 'danger' },
                ]}
                onChange={(v) => setRows((prev) => prev.map((p) => p.id === r.id ? { ...p, status: v } : p))}
              />
            </View>
          </View>
        ))}
      </Card>
    </Column>
  );
}

// ────────────────────────────────────────────────────────────
// 膳食 (meals) preview
// ────────────────────────────────────────────────────────────
function MealsPreview() {
  const { palette } = useTheme();
  const [qty, setQty] = useState({ '陳志明': 1, '陳美玲': 1, '陳小華': 1 });
  const total = Object.values(qty).reduce((a, b) => a + b, 0);
  return (
    <Column gap={space.x4}>
      <Banner tone="warning" message="訂餐截止：週五 21:00 · 尚餘 4 小時" actionLabel="設定提醒" />
      <Card index={0}>
        <Column gap={space.x3}>
          <T v="card">陳家 · 本週六訂餐</T>
          {Object.entries(qty).map(([n, q]) => (
            <View key={n} style={{
              flexDirection: 'row', alignItems: 'center', gap: space.x3,
              paddingVertical: space.x2,
            }}>
              <View style={{ flex: 1 }}>
                <T v="bodyStrong">{n}</T>
                <T v="caption" muted>{n === '陳志明' ? '家長甲班' : n === '陳美玲' ? '一年級甲' : '未分班'}</T>
              </View>
              <QtyStepper value={q} onChange={(v) => setQty({ ...qty, [n]: v })} />
            </View>
          ))}
          <Divider />
          <Cluster gap={space.x2} style={{ justifyContent: 'space-between' }}>
            <T v="bodyStrong">合計</T>
            <T v="section">{total} 份</T>
          </Cluster>
          <Button label="確認訂餐" size="lg" full />
        </Column>
      </Card>

      <Card index={1}>
        <Column gap={space.x3}>
          <T v="card">場次總計 (膳食組長)</T>
          <Cluster gap={space.x3}>
            {[{k:'一年級甲',v:24},{k:'一年級乙',v:22},{k:'二年級甲',v:19},{k:'家長甲班',v:31},{k:'家長乙班',v:28}].map((s) => (
              <View key={s.k} style={{
                borderRadius: radii.md, padding: space.x3,
                backgroundColor: palette.surfaceAlt, minWidth: 120,
              }}>
                <T v="caption" muted>{s.k}</T>
                <T v="section">{s.v}</T>
              </View>
            ))}
            <View style={{
              borderRadius: radii.md, padding: space.x3,
              backgroundColor: palette.brand, minWidth: 120,
            }}>
              <T v="caption" color={palette.onBrand} style={{opacity:0.8}}>總計</T>
              <T v="section" color={palette.onBrand}>154</T>
            </View>
          </Cluster>
        </Column>
      </Card>
    </Column>
  );
}

function QtyStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { palette } = useTheme();
  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: palette.surfaceAlt, borderRadius: radii.md,
    }}>
      <Pressable
        onPress={() => onChange(Math.max(0, value - 1))}
        style={{ width: hit.min, height: hit.min, alignItems: 'center', justifyContent: 'center' }}
      >
        <T v="section" color={palette.brand}>−</T>
      </Pressable>
      <T v="bodyStrong" style={{ minWidth: 32, textAlign: 'center' }}>{value}</T>
      <Pressable
        onPress={() => onChange(value + 1)}
        style={{ width: hit.min, height: hit.min, alignItems: 'center', justifyContent: 'center' }}
      >
        <T v="section" color={palette.brand}>+</T>
      </Pressable>
    </View>
  );
}

// ────────────────────────────────────────────────────────────
// Counter mode preview — 膳食組長 領取
// ────────────────────────────────────────────────────────────
function CounterPreview() {
  const { palette } = useTheme();
  const [query, setQuery] = useState('042');
  const keys = ['1','2','3','4','5','6','7','8','9','←','0','搜尋'];
  return (
    <Column gap={space.x4}>
      <Card index={0}>
        <Column gap={space.x3}>
          <T v="caption" muted>家庭編號</T>
          <View style={{
            paddingHorizontal: space.x5, paddingVertical: space.x4,
            backgroundColor: palette.surfaceAlt, borderRadius: radii.md,
          }}>
            <T style={{ fontSize: 40, fontWeight: '700' as any, letterSpacing: 4 }}>{query || '—'}</T>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.x2 }}>
            {keys.map((k) => (
              <Pressable
                key={k}
                onPress={() => {
                  if (k === '←') setQuery(query.slice(0, -1));
                  else if (k === '搜尋') { /* noop */ }
                  else setQuery(query + k);
                }}
                style={({ hovered }: any) => ({
                  width: 96, height: hit.keypad, borderRadius: radii.md,
                  backgroundColor: k === '搜尋' ? palette.brand : hovered ? palette.hairline : palette.surfaceAlt,
                  alignItems: 'center', justifyContent: 'center',
                })}
              >
                <T v="section" color={k === '搜尋' ? palette.onBrand : palette.ink}>{k}</T>
              </Pressable>
            ))}
          </View>
        </Column>
      </Card>

      <Card index={1}>
        <Column gap={space.x3}>
          <T v="caption" muted>家庭 042</T>
          <T v="page">陳家</T>
          <Cluster gap={space.x2}>
            <Chip label="陳志明 · 家長甲班" tone="brand" />
            <Chip label="陳美玲 · 一年級甲" tone="brand" />
            <Chip label="陳小華 · 未分班" tone="brand" />
          </Cluster>
          <Cluster gap={space.x2} style={{ justifyContent: 'space-between' }}>
            <T v="body" muted>訂餐份數</T>
            <T v="page">3 份</T>
          </Cluster>
          <Button label="領取 · 3 份" size="xl" full />
        </Column>
      </Card>

      <Card index={2}>
        <Cluster gap={space.x2} style={{ justifyContent: 'space-between' }}>
          <T v="card">今日進度</T>
          <T v="section">已領 <T v="section" color={palette.success}>128</T> / 訂 154</T>
        </Cluster>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: palette.surfaceAlt, marginTop: space.x2 }}>
          <View style={{ width: `${(128/154)*100}%`, height: 8, borderRadius: 4, backgroundColor: palette.success }} />
        </View>
      </Card>
    </Column>
  );
}

// ────────────────────────────────────────────────────────────
// Admin members preview
// ────────────────────────────────────────────────────────────
function MembersPreview() {
  const { palette } = useTheme();
  const bp = useBreakpoint();
  const isMobile = bp !== 'desktop';
  const [filter, setFilter] = useState<'all' | 'unassigned' | 'unverified' | 'parents' | 'kids'>('all');
  const filters = [
    { k: 'all', l: '全部', c: 614 },
    { k: 'unassigned', l: '未分班', c: 12 },
    { k: 'unverified', l: '需驗證', c: 7 },
    { k: 'parents', l: '家長班', c: 218 },
    { k: 'kids', l: '孩子班', c: 396 },
  ];

  const table = (
    <Card style={{ flex: 1 }} padded={false} index={0}>
      {!isMobile && (
        <View style={{
          flexDirection: 'row', paddingHorizontal: space.x4, paddingVertical: space.x3,
          borderBottomWidth: 1, borderBottomColor: palette.hairline,
          backgroundColor: palette.surfaceAlt,
        }}>
          <T v="caption" muted style={{ flex: 2 }}>姓名</T>
          <T v="caption" muted style={{ flex: 1 }}>身份</T>
          <T v="caption" muted style={{ flex: 2 }}>身份證</T>
          <T v="caption" muted style={{ flex: 2 }}>班級</T>
          <T v="caption" muted style={{ width: 80 }}>狀態</T>
        </View>
      )}
      {MEMBERS.map((fam) => (
        <View key={fam.family}>
          <View style={{
            paddingHorizontal: space.x4, paddingVertical: 6,
            backgroundColor: palette.surfaceAlt, opacity: 0.6,
          }}>
            <T v="caption" muted>{fam.family} 家 · {fam.people.length} 人</T>
          </View>
          {fam.people.map((p) => (
            isMobile ? (
              // Mobile card row: name + chips row, then IC + role muted
              <View key={p.name} style={{
                paddingHorizontal: space.x4, paddingVertical: space.x3,
                borderBottomWidth: 1, borderBottomColor: palette.hairline,
                gap: space.x2,
              }}>
                <Cluster gap={space.x2} style={{ justifyContent: 'space-between' }}>
                  <T v="bodyStrong">{p.name}</T>
                  {p.verified
                    ? <Chip label="已驗證" tone="success" active />
                    : <Chip label="待驗證" tone="danger" active />}
                </Cluster>
                <Cluster gap={space.x2}>
                  <Chip label={p.role} tone="neutral" />
                  {p.cls === '未分班'
                    ? <Chip label="未分班" tone="warning" active />
                    : <Chip label={p.cls} tone="brand" />}
                </Cluster>
                <T v="caption" faint style={{ fontFamily: Platform.OS==='web'?'ui-monospace, Menlo, monospace':undefined as any }}>{p.ic}</T>
              </View>
            ) : (
              <View key={p.name} style={{
                flexDirection: 'row', alignItems: 'center',
                paddingHorizontal: space.x4, paddingVertical: space.x3,
                borderBottomWidth: 1, borderBottomColor: palette.hairline,
              }}>
                <T v="body" style={{ flex: 2, fontWeight: '500' as any }}>{p.name}</T>
                <T v="body" muted style={{ flex: 1 }}>{p.role}</T>
                <T v="body" muted style={{ flex: 2, fontFamily: Platform.OS==='web'?'ui-monospace, Menlo, monospace':undefined as any }}>{p.ic}</T>
                <View style={{ flex: 2 }}>
                  {p.cls === '未分班'
                    ? <Chip label="未分班" tone="warning" active />
                    : <T v="body">{p.cls}</T>}
                </View>
                <View style={{ width: 80 }}>
                  {p.verified
                    ? <Chip label="已驗證" tone="success" active />
                    : <Chip label="待驗證" tone="danger" active />}
                </View>
              </View>
            )
          ))}
        </View>
      ))}
    </Card>
  );

  if (isMobile) {
    return (
      <Column gap={space.x3}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.x2, paddingBottom: 4 }}>
            {filters.map((f) => (
              <Chip
                key={f.k}
                label={`${f.l} · ${f.c}`}
                tone={f.k === 'unassigned' || f.k === 'unverified' ? 'warning' : 'neutral'}
                active={filter === f.k}
                onPress={() => setFilter(f.k as any)}
              />
            ))}
          </View>
        </ScrollView>
        {table}
      </Column>
    );
  }

  return (
    <View style={{ flexDirection: 'row', gap: space.x4 }}>
      <View style={{ width: 200, gap: space.x1 }}>
        {filters.map((f) => {
          const active = filter === f.k;
          return (
            <Pressable
              key={f.k}
              onPress={() => setFilter(f.k as any)}
              style={({ hovered }: any) => ({
                flexDirection: 'row', alignItems: 'center', gap: space.x2,
                paddingHorizontal: space.x3, paddingVertical: 10,
                borderRadius: radii.sm,
                backgroundColor: active ? palette.brandSoft : hovered ? palette.surfaceAlt : 'transparent',
              })}
            >
              <T v="body" color={active ? palette.brand : palette.ink}
                 style={{ fontWeight: active ? '600' as any : '400' as any, flex: 1 }}>
                {f.l}
              </T>
              <T v="caption" faint>{f.c}</T>
            </Pressable>
          );
        })}
      </View>
      {table}
    </View>
  );
}

// ────────────────────────────────────────────────────────────
// Kanban (class assignment) preview
// ────────────────────────────────────────────────────────────
function KanbanPreview() {
  const { palette } = useTheme();
  const cols = ['未分配', ...CLASSES.slice(0, 5)];
  const students: Record<string, string[]> = {
    '未分配': ['陳小華', '王小明', '李小美'],
    '一年級甲': ['陳美玲', '林建宏', '黃詩涵'],
    '一年級乙': ['張哲維', '吳沛穎'],
    '二年級甲': ['劉宗翰', '蔡承翰', '鄭雅雯', '周家豪'],
    '二年級乙': ['許慧敏'],
    '三年級甲': ['謝俊傑', '楊佳琪', '曾宥翔'],
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', gap: space.x3 }}>
        {cols.map((c) => (
          <View key={c} style={{
            width: 220,
            backgroundColor: palette.surfaceAlt,
            borderRadius: radii.lg,
            padding: space.x3,
            gap: space.x2,
          }}>
            <Cluster gap={4} style={{ justifyContent: 'space-between' }}>
              <T v="bodyStrong">{c}</T>
              <Chip label={String(students[c]?.length ?? 0)} tone={c === '未分配' ? 'warning' : 'neutral'} active={c==='未分配'} />
            </Cluster>
            <Column gap={6}>
              {(students[c] ?? []).map((s) => (
                <View key={s} style={{
                  padding: space.x3, borderRadius: radii.md,
                  backgroundColor: palette.surface,
                  borderWidth: 1, borderColor: palette.hairline,
                }}>
                  <T v="body">{s}</T>
                </View>
              ))}
              {c === '未分配' && (
                <View style={{
                  padding: space.x3, borderRadius: radii.md,
                  borderWidth: 1, borderColor: palette.brand, borderStyle: 'dashed',
                  backgroundColor: palette.brandSoft,
                }}>
                  <T v="caption" color={palette.brand}>建議放入「一年級甲」</T>
                  <T v="body" style={{ marginTop: 4 }}>陳小華</T>
                  <Cluster gap={6} style={{ marginTop: 6 }}>
                    <Button label="接受" size="sm" />
                    <Button label="略過" size="sm" variant="ghost" />
                  </Cluster>
                </View>
              )}
            </Column>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────
// Calendar preview
// ────────────────────────────────────────────────────────────
function CalendarPreview() {
  const { palette } = useTheme();
  // 52 Saturdays, some cancelled
  const cancelled = new Set([5, 12, 24, 40]);
  const past = 32;
  return (
    <Card>
      <Column gap={space.x3}>
        <Cluster gap={space.x2} style={{ justifyContent: 'space-between' }}>
          <T v="card">2026 週六課程</T>
          <Cluster gap={space.x2}>
            <Cluster gap={4}><View style={{width:10,height:10,borderRadius:5,backgroundColor:palette.success}}/><T v="caption" muted>已上課</T></Cluster>
            <Cluster gap={4}><View style={{width:10,height:10,borderRadius:5,backgroundColor:palette.brand}}/><T v="caption" muted>本週</T></Cluster>
            <Cluster gap={4}><View style={{width:10,height:10,borderRadius:5,backgroundColor:palette.warning}}/><T v="caption" muted>停課</T></Cluster>
          </Cluster>
        </Cluster>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Array.from({ length: 52 }).map((_, i) => {
            const week = i + 1;
            const isCancelled = cancelled.has(week);
            const isPast = week < past;
            const isNow = week === past;
            const bg = isCancelled ? palette.warning
              : isNow ? palette.brand
              : isPast ? palette.success
              : palette.surfaceAlt;
            const fg = isCancelled || isNow || isPast ? palette.onBrand : palette.inkMuted;
            return (
              <View
                key={i}
                style={{
                  width: 42, height: 42, borderRadius: 8,
                  backgroundColor: bg,
                  alignItems: 'center', justifyContent: 'center',
                  opacity: isCancelled ? 0.85 : 1,
                }}
              >
                <T v="caption" color={fg} style={{
                  fontWeight: '600' as any,
                  textDecorationLine: isCancelled ? 'line-through' : 'none',
                }}>{week}</T>
              </View>
            );
          })}
        </View>
      </Column>
    </Card>
  );
}

// ────────────────────────────────────────────────────────────
// Loading / Empty / Error preview
// ────────────────────────────────────────────────────────────
function StatesPreview() {
  const { palette } = useTheme();
  return (
    <Column gap={space.x4}>
      <Card>
        <Column gap={space.x3}>
          <T v="card">Skeleton 讀取</T>
          <Skeleton w={220} h={20} />
          <Skeleton w="80%" />
          <Skeleton w="60%" />
        </Column>
      </Card>
      <Banner tone="danger" message="連線失敗 · 請確認網路後重試" actionLabel="重試" />
      <Banner tone="warning" message="尚有 12 位學員未分班" actionLabel="前往分班" />
      <Banner tone="success" message="出席已儲存 · 40/40" />
      <Card>
        <Column gap={space.x3} style={{ alignItems: 'center', padding: space.x6 }}>
          <View style={{
            width: 48, height: 48, borderRadius: 24,
            borderWidth: 1.5, borderColor: palette.inkFaint,
            alignItems: 'center', justifyContent: 'center',
          }}>
            <T v="section" color={palette.inkFaint}>—</T>
          </View>
          <T v="bodyStrong">尚無紀錄</T>
          <T v="body" muted style={{ textAlign: 'center' }}>本週還沒有訂餐資料 · 週五 21:00 前可訂餐</T>
          <Button label="立即訂餐" />
        </Column>
      </Card>
    </Column>
  );
}

// ────────────────────────────────────────────────────────────
// Root
// ────────────────────────────────────────────────────────────
const SECTIONS = [
  { id: 'login', label: '登入' },
  { id: 'dashboard', label: '首頁' },
  { id: 'attendance', label: '點名' },
  { id: 'meals', label: '訂餐' },
  { id: 'counter', label: '領取' },
  { id: 'members', label: '學員管理' },
  { id: 'kanban', label: '班級分配' },
  { id: 'calendar', label: '課程日曆' },
  { id: 'states', label: '狀態元件' },
];

export default function Preview() {
  const { palette, mode, toggle } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  const [active, setActive] = useState('login');

  const scrollTo = (id: string) => {
    setActive(id);
    if (Platform.OS === 'web') {
      const el = document.getElementById(id);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: 'DZG · Design Preview' }} />
      <Screen>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          {/* Sidebar (desktop only) */}
          {wide && (
            <View style={{
              width: sidebarWidth,
              borderRightWidth: 1, borderRightColor: palette.hairline,
              padding: space.x4, gap: space.x2,
              backgroundColor: palette.surface,
            }}>
              <Column gap={4} style={{ paddingBottom: space.x3 }}>
                <T v="card">弟子規家親共修班</T>
                <T v="caption" faint>Design Preview · v0</T>
              </Column>
              <Divider />
              <Column gap={2} style={{ paddingVertical: space.x2 }}>
                {SECTIONS.map((s) => {
                  const isActive = active === s.id;
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => scrollTo(s.id)}
                      style={({ hovered }: any) => ({
                        flexDirection: 'row', alignItems: 'center', gap: space.x2,
                        paddingHorizontal: space.x3, paddingVertical: 10,
                        borderRadius: radii.sm,
                        backgroundColor: isActive ? palette.brandSoft : hovered ? palette.surfaceAlt : 'transparent',
                      })}
                    >
                      <View style={{
                        width: 3, height: 18, borderRadius: 2,
                        backgroundColor: isActive ? palette.brand : 'transparent',
                      }} />
                      <T v="body" color={isActive ? palette.brand : palette.ink}
                         style={{ fontWeight: isActive ? '600' as any : '400' as any }}>
                        {s.label}
                      </T>
                    </Pressable>
                  );
                })}
              </Column>
              <View style={{ flex: 1 }} />
              <Divider />
              <Pressable
                onPress={toggle}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: space.x2,
                  paddingHorizontal: space.x3, paddingVertical: 10,
                  borderRadius: radii.sm,
                }}
              >
                <T v="body">{mode === 'dark' ? '☾ 深色模式' : '☀ 淺色模式'}</T>
              </Pressable>
            </View>
          )}

          {/* Content */}
          <View style={{ flex: 1 }}>
            {/* Mobile top bar */}
            {!wide && (
              <View style={{
                borderBottomWidth: 1, borderBottomColor: palette.hairline,
                backgroundColor: palette.surface,
                paddingHorizontal: space.x4, paddingTop: space.x4, paddingBottom: space.x2,
                gap: space.x2,
              }}>
                <Cluster gap={space.x2} style={{ justifyContent: 'space-between' }}>
                  <View>
                    <T v="card">弟子規家親共修班</T>
                    <T v="caption" faint>Design Preview · v0</T>
                  </View>
                  <Pressable
                    onPress={toggle}
                    style={{
                      minWidth: 48, minHeight: 48,
                      alignItems: 'center', justifyContent: 'center',
                      borderRadius: radii.md, backgroundColor: palette.surfaceAlt,
                      paddingHorizontal: space.x3,
                    }}
                  >
                    <T v="body">{mode === 'dark' ? '☾' : '☀'}</T>
                  </Pressable>
                </Cluster>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.x2, paddingVertical: 4 }}>
                    {SECTIONS.map((s) => (
                      <Chip key={s.id} label={s.label} onPress={() => scrollTo(s.id)} />
                    ))}
                  </View>
                </ScrollView>
              </View>
            )}

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{
              padding: wide ? space.x6 : space.x4,
              maxWidth: wide ? 980 : contentMaxWidth, width: '100%', alignSelf: 'center',
            }}>
            <Column gap={0}>

              <Section id="login" title="登入">
                <View style={{ maxWidth: 440, width: '100%', alignSelf: 'center' }}><LoginPreview /></View>
              </Section>

              <Section id="dashboard" title="首頁" subtitle="學員 / 家長">
                <DashboardPreview />
              </Section>

              <Section id="attendance" title="點名" subtitle="老師視角">
                <AttendancePreview />
              </Section>

              <Section id="meals" title="訂餐" subtitle="家長視角">
                <MealsPreview />
              </Section>

              <Section id="counter" title="領取模式" subtitle="膳食組長 · 現場">
                <CounterPreview />
              </Section>

              <Section id="members" title="學員管理" subtitle="管理員視角">
                <MembersPreview />
              </Section>

              <Section id="kanban" title="班級分配">
                <KanbanPreview />
              </Section>

              <Section id="calendar" title="課程日曆">
                <CalendarPreview />
              </Section>

              <Section id="states" title="狀態元件">
                <StatesPreview />
              </Section>

              <View style={{ height: space.x16 }} />
            </Column>
          </ScrollView>
          </View>
        </View>
      </Screen>
    </>
  );
}
