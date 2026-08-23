import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { BarChart, RateDonut, StatusLegend } from '@/components/charts';
import { Button, Card, Chip, Empty, Row, s } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { exportPdf, exportXlsx, reportHtml } from '@/lib/exports';
import { supabase } from '@/lib/supabase';

const STATUSES = ['出席', '缺席', '請假'] as const;
type Status = (typeof STATUSES)[number];

interface TeachingClass { class_id: number; classes: { name: string } | null }
interface RosterRow { profile_id: string; profiles: { name_zh: string | null; name_en: string | null } | null }
interface Session { id: number; session_date: string }
interface Mark { session_id: number; profile_id: string; status: Status }

export default function Attendance() {
  const { profile } = useAuth();
  const { theme } = useTheme();
  const qc = useQueryClient();
  const year = new Date().getFullYear();
  const today = new Date().toISOString().slice(0, 10);
  const [classId, setClassId] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [detailStudent, setDetailStudent] = useState<RosterRow | null>(null);

  const statusColor: Record<Status, string> = {
    出席: theme.success, 缺席: theme.danger, 請假: theme.warning,
  };

  const { data: myClasses } = useQuery({
    queryKey: ['teaching', profile?.id, year],
    enabled: profile?.id != null,
    queryFn: async (): Promise<TeachingClass[]> => {
      const { data, error } = await supabase
        .from('class_teachers').select('class_id, classes(name)')
        .eq('profile_id', profile!.id).eq('year', year);
      if (error) throw error;
      return data as unknown as TeachingClass[];
    },
  });

  // This year's past+today sessions (for charts + history), newest last
  const { data: sessions } = useQuery({
    queryKey: ['year_sessions', year],
    queryFn: async (): Promise<Session[]> => {
      const { data, error } = await supabase
        .from('class_sessions').select('id, session_date')
        .gte('session_date', `${year}-01-01`).lte('session_date', today)
        .eq('status', 'scheduled').order('session_date');
      if (error) throw error;
      return data as Session[];
    },
  });
  const recent = sessions?.slice(-3) ?? [];
  const activeSession = sessionId ?? recent[recent.length - 1]?.id ?? null;

  const { data: roster } = useQuery({
    queryKey: ['roster', classId, year],
    enabled: classId != null,
    queryFn: async (): Promise<RosterRow[]> => {
      const { data, error } = await supabase
        .from('assignments').select('profile_id, profiles(name_zh, name_en)')
        .eq('class_id', classId!).eq('year', year);
      if (error) throw error;
      return data as unknown as RosterRow[];
    },
  });
  const rosterIds = roster?.map((r) => String(r.profile_id)) ?? [];

  // ALL marks for this class this year (powers today's marking + charts + detail)
  const { data: allMarks } = useQuery({
    queryKey: ['class_attendance', classId, year, rosterIds.length],
    enabled: classId != null && rosterIds.length > 0,
    queryFn: async (): Promise<Mark[]> => {
      const { data, error } = await supabase
        .from('attendance').select('session_id, profile_id, status')
        .in('profile_id', rosterIds);
      if (error) throw error;
      return data as Mark[];
    },
  });

  const { data: leaveRequests } = useQuery({
    queryKey: ['leave_requests', activeSession],
    enabled: activeSession != null,
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase
        .from('leave_requests').select('profile_id').eq('session_id', activeSession!);
      if (error) throw error;
      return new Set(data.map((r) => String(r.profile_id)));
    },
  });

  const todayMarks: Record<string, Status> = {};
  for (const m of allMarks ?? []) {
    if (m.session_id === activeSession) todayMarks[String(m.profile_id)] = m.status;
  }

  const mark = useMutation({
    mutationFn: async (rows: { profile_id: string; status: Status }[]) => {
      const { error } = await supabase.from('attendance').upsert(
        rows.map((r) => ({ ...r, session_id: activeSession!, marked_by: profile!.id })),
        { onConflict: 'session_id,profile_id' },
      );
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['class_attendance', classId] }),
  });

  const bulkMarkAll = () => {
    const rows = rosterIds
      .filter((pid) => !todayMarks[pid])
      .map((pid) => ({
        profile_id: pid,
        status: (leaveRequests?.has(pid) ? '請假' : '出席') as Status,
      }));
    if (rows.length) mark.mutate(rows);
  };

  // ── Chart data: attendance % per session (last 8) ────────
  const chartData = (sessions ?? []).slice(-8).map((session) => {
    const marksFor = (allMarks ?? []).filter((m) => m.session_id === session.id);
    const present = marksFor.filter((m) => m.status === '出席').length;
    return {
      label: session.session_date,
      value: rosterIds.length ? (present / rosterIds.length) * 100 : 0,
    };
  });

  const todayCounts = {
    出席: Object.values(todayMarks).filter((v) => v === '出席').length,
    缺席: Object.values(todayMarks).filter((v) => v === '缺席').length,
    請假: Object.values(todayMarks).filter((v) => v === '請假').length,
  };
  const unmarked = rosterIds.length - Object.keys(todayMarks).length;

  // ── Exports (teacher) ────────────────────────────────────
  const className = myClasses?.find((c) => c.class_id === classId)?.classes?.name ?? '班級';
  const symbol: Record<Status, string> = { 出席: '✓', 缺席: '✗', 請假: '假' };

  const exportExcel = async () => {
    const rows: (string | number | null)[][] = [
      ['姓名', ...(sessions ?? []).map((x) => x.session_date.slice(5)), '出席', '缺席', '請假', '出席率'],
    ];
    for (const r of roster ?? []) {
      const pid = String(r.profile_id);
      const marks = (sessions ?? []).map(
        (x) => (allMarks ?? []).find((m) => m.session_id === x.id && String(m.profile_id) === pid)?.status ?? null,
      );
      const counts = { 出席: 0, 缺席: 0, 請假: 0 };
      for (const m of marks) if (m) counts[m]++;
      const total = counts.出席 + counts.缺席 + counts.請假;
      rows.push([
        r.profiles?.name_zh ?? r.profiles?.name_en ?? pid,
        ...marks.map((m) => (m ? symbol[m] : null)),
        counts.出席, counts.缺席, counts.請假,
        total ? `${Math.round((counts.出席 / total) * 100)}%` : '—',
      ]);
    }
    await exportXlsx(`${className}_出席表_${year}.xlsx`, [{ name: className, rows }]);
  };

  const exportReport = async () => {
    const header = `<tr><th>姓名</th>${(sessions ?? [])
      .map((x) => `<th>${x.session_date.slice(5)}</th>`).join('')}<th>出席率</th></tr>`;
    const bodyRows = (roster ?? []).map((r) => {
      const pid = String(r.profile_id);
      const marks = (sessions ?? []).map(
        (x) => (allMarks ?? []).find((m) => m.session_id === x.id && String(m.profile_id) === pid)?.status ?? null,
      );
      const present = marks.filter((m) => m === '出席').length;
      const total = marks.filter(Boolean).length;
      const cells = marks.map((m) =>
        m === '出席' ? '<td class="ok">✓</td>'
        : m === '缺席' ? '<td class="no">✗</td>'
        : m === '請假' ? '<td class="lv">假</td>' : '<td></td>').join('');
      return `<tr><td>${r.profiles?.name_zh ?? r.profiles?.name_en ?? pid}</td>${cells}<td class="num">${total ? Math.round((present / total) * 100) : 0}%</td></tr>`;
    }).join('');
    const avg = chartData.length
      ? Math.round(chartData.reduce((a, b) => a + b.value, 0) / chartData.length) : 0;
    await exportPdf(
      `${className}_報告_${year}.pdf`,
      reportHtml(
        `${className} 出席報告`,
        `${year} 年度 · 學員 ${roster?.length ?? 0} 人 · 近 8 週平均出席率 ${avg}%`,
        `<table>${header}${bodyRows}</table>`,
      ),
    );
  };

  // ── Student detail data ──────────────────────────────────
  const detailId = detailStudent ? String(detailStudent.profile_id) : null;
  const detailHistory = detailId
    ? (sessions ?? []).map((session) => ({
        date: session.session_date,
        status: (allMarks ?? []).find(
          (m) => m.session_id === session.id && String(m.profile_id) === detailId,
        )?.status ?? null,
      }))
    : [];
  const detailMarked = detailHistory.filter((h) => h.status != null);
  const detailRate = detailMarked.length
    ? (detailMarked.filter((h) => h.status === '出席').length / detailMarked.length) * 100
    : 0;

  return (
    <ScrollView contentContainerStyle={s.screen}>
      <Card title="我的班級" index={0}>
        {!myClasses?.length && <Empty text={`${year} 年尚未被指派任何班級`} />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {myClasses?.map((c) => (
            <Chip key={c.class_id} label={c.classes?.name ?? String(c.class_id)}
              active={classId === c.class_id}
              onPress={() => { setClassId(c.class_id); setDetailStudent(null); }} />
          ))}
        </View>
      </Card>

      {classId != null && (
        <>
          {/* Class analytics */}
          <Card title="出席率（近 8 週）" index={1}>
            {chartData.every((d) => d.value === 0)
              ? <Empty text="還沒有點名記錄" />
              : <BarChart data={chartData} />}
            <View style={s.row}>
              <Button label="匯出出席表 Excel" variant="ghost" onPress={exportExcel} />
              <Button label="匯出報告 PDF" variant="ghost" onPress={exportReport} />
            </View>
          </Card>

          {/* Session picker + bulk actions */}
          <Card title="點名場次" index={2}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {recent.map((session) => (
                <Chip key={session.id} label={session.session_date}
                  active={activeSession === session.id}
                  onPress={() => setSessionId(session.id)} />
              ))}
            </View>
            {activeSession != null && (
              <>
                <StatusLegend counts={[
                  { label: '出席', value: todayCounts.出席, color: theme.success },
                  { label: '缺席', value: todayCounts.缺席, color: theme.danger },
                  { label: '請假', value: todayCounts.請假, color: theme.warning },
                  { label: '未點', value: unmarked, color: theme.textFaint },
                ]} />
                {unmarked > 0 && (
                  <Button
                    label={`全部出席（${unmarked} 人未點${leaveRequests?.size ? `，${leaveRequests.size} 人已申請請假` : ''}）`}
                    busy={mark.isPending}
                    onPress={bulkMarkAll}
                  />
                )}
              </>
            )}
          </Card>

          {/* Roster */}
          {activeSession != null && (
            <Card title="學員名單（點姓名看詳情）" index={3}>
              {!roster?.length && <Empty text="此班本年度尚無學員" />}
              {roster?.map((r) => {
                const pid = String(r.profile_id);
                const current = todayMarks[pid];
                const requested = leaveRequests?.has(pid);
                return (
                  <Row key={pid}>
                    <TouchableOpacity style={{ flex: 1 }} onPress={() => setDetailStudent(r)}>
                      <Text style={{ fontSize: 15, color: theme.accent, fontWeight: '500' }}>
                        {r.profiles?.name_zh ?? r.profiles?.name_en ?? pid}
                        {requested && (
                          <Text style={{ fontSize: 12, color: theme.warning }}>  ⚑ 已申請請假</Text>
                        )}
                      </Text>
                    </TouchableOpacity>
                    <View style={s.row}>
                      {STATUSES.map((st) => (
                        <Chip key={st} label={st} active={current === st}
                          activeColor={statusColor[st]}
                          onPress={() => mark.mutate([{ profile_id: pid, status: st }])} />
                      ))}
                    </View>
                  </Row>
                );
              })}
            </Card>
          )}

          {/* Student detail */}
          {detailStudent && (
            <Card
              title={`${detailStudent.profiles?.name_zh ?? detailStudent.profiles?.name_en} — 全年出席記錄`}
              index={4}
            >
              <View style={[s.row, { gap: 20 }]}>
                <RateDonut value={detailRate} label="出席率" />
                <View style={{ flex: 1 }}>
                  <StatusLegend counts={[
                    { label: '出席', value: detailMarked.filter((h) => h.status === '出席').length, color: theme.success },
                    { label: '缺席', value: detailMarked.filter((h) => h.status === '缺席').length, color: theme.danger },
                    { label: '請假', value: detailMarked.filter((h) => h.status === '請假').length, color: theme.warning },
                  ]} />
                  <Text style={{ fontSize: 12, color: theme.textFaint, marginTop: 6 }}>
                    共 {detailHistory.length} 堂，已記錄 {detailMarked.length} 堂
                  </Text>
                </View>
              </View>

              {detailHistory.map((h) => (
                <Row key={h.date}>
                  <Text style={{ color: theme.text }}>{h.date}</Text>
                  <Text style={{
                    fontWeight: '600',
                    color: h.status ? statusColor[h.status] : theme.textFaint,
                  }}>
                    {h.status ?? '未記錄'}
                  </Text>
                </Row>
              ))}
              <Button label="關閉詳情" variant="ghost" onPress={() => setDetailStudent(null)} />
            </Card>
          )}
        </>
      )}
    </ScrollView>
  );
}
