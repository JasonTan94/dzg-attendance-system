import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, Chip, Empty, Input, Row, s } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { supabase } from '@/lib/supabase';

interface ClassRow {
  id: number;
  name: string;
  category: '家長班' | '孩子班';
  path_order: number | null;
}

interface MemberRow {
  id: string;
  name_zh: string | null;
  name_en: string | null;
  family_id: number | null;
  relationship: string | null;
}

/**
 * 班級分配 — per-year assignment with auto-advance suggestions:
 * parents follow 愛→仁→福→和→平 (path_order + 1); kids stay manual.
 */
export default function AdminAssign() {
  const { theme } = useTheme();
  const { profile } = useAuth();
  const qc = useQueryClient();
  const year = new Date().getFullYear();
  const [selected, setSelected] = useState<MemberRow | null>(null);

  const { data: classes } = useQuery({
    queryKey: ['classes'],
    queryFn: async (): Promise<ClassRow[]> => {
      const { data, error } = await supabase
        .from('classes').select('id, name, category, path_order').eq('active', true).order('id');
      if (error) throw error;
      return data as ClassRow[];
    },
  });

  const { data: assignments } = useQuery({
    queryKey: ['assignments', year],
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase
        .from('assignments').select('profile_id, class_id').eq('year', year);
      if (error) throw error;
      return Object.fromEntries(data.map((a) => [a.profile_id, a.class_id]));
    },
  });

  const { data: lastYear } = useQuery({
    queryKey: ['assignments', year - 1],
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase
        .from('assignments').select('profile_id, class_id').eq('year', year - 1);
      if (error) throw error;
      return Object.fromEntries(data.map((a) => [a.profile_id, a.class_id]));
    },
  });

  const { data: unassigned } = useQuery({
    queryKey: ['unassigned', year, assignments && Object.keys(assignments).length],
    enabled: assignments != null,
    queryFn: async (): Promise<MemberRow[]> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name_zh, name_en, family_id, relationship')
        .eq('active', true).eq('status', 'approved')
        .order('family_id')
        .limit(400);
      if (error) throw error;
      return (data as MemberRow[]).filter((m) => !(m.id in (assignments ?? {})));
    },
  });

  /** Suggested next class: previous year's parent class → path_order + 1. */
  const suggestionFor = (memberId: string): ClassRow | null => {
    const prevClassId = lastYear?.[memberId];
    if (!prevClassId || !classes) return null;
    const prev = classes.find((c) => c.id === prevClassId);
    if (!prev?.path_order) return null;
    return classes.find((c) => c.path_order === prev.path_order + 1) ?? prev; // 平班 repeats
  };

  const assign = useMutation({
    mutationFn: async ({ memberId, classId }: { memberId: string; classId: number }) => {
      const { error } = await supabase.from('assignments').upsert(
        { profile_id: memberId, class_id: classId, year, assigned_by: profile!.id },
        { onConflict: 'profile_id,year' },
      );
      if (error) throw error;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['assignments', year] });
      setSelected(null);
    },
  });

  const counts: Record<number, number> = {};
  for (const cid of Object.values(assignments ?? {})) counts[cid] = (counts[cid] ?? 0) + 1;

  // ── Teacher management ───────────────────────────────────
  const [teacherClass, setTeacherClass] = useState<number | null>(null);
  const [teacherQuery, setTeacherQuery] = useState('');

  const { data: classTeachers } = useQuery({
    queryKey: ['class_teachers', teacherClass, year],
    enabled: teacherClass != null,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('class_teachers')
        .select('profile_id, profiles(name_zh, name_en)')
        .eq('class_id', teacherClass!).eq('year', year);
      if (error) throw error;
      return data as unknown as { profile_id: string; profiles: { name_zh: string | null; name_en: string | null } | null }[];
    },
  });

  const { data: teacherResults } = useQuery({
    queryKey: ['teacher_search', teacherQuery],
    enabled: teacherQuery.trim().length >= 2,
    queryFn: async (): Promise<MemberRow[]> => {
      const q = teacherQuery.trim();
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name_zh, name_en, family_id, relationship')
        .or(`name_zh.ilike.*${q}*,name_en.ilike.*${q}*`)
        .eq('active', true)
        .limit(8);
      if (error) throw error;
      return data as MemberRow[];
    },
  });

  const addTeacher = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.from('class_teachers')
        .upsert({ class_id: teacherClass!, profile_id: memberId, year });
      if (error) throw error;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['class_teachers', teacherClass, year] });
      setTeacherQuery('');
    },
  });

  const removeTeacher = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.from('class_teachers')
        .delete().eq('class_id', teacherClass!).eq('profile_id', memberId).eq('year', year);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['class_teachers', teacherClass, year] }),
  });

  return (
    <ScrollView contentContainerStyle={s.screen}>
      <Card title={`${year} 年度 — 班級人數`} index={0}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {classes?.map((c) => (
            <Chip key={c.id} label={`${c.name} ${counts[c.id] ?? 0}人`} />
          ))}
        </View>
      </Card>

      <Card title={`待分配（${unassigned?.length ?? 0} 人）`} index={1}>
        {!unassigned?.length && <Empty text="所有啟用成員都已分配班級" />}
        {unassigned?.slice(0, 30).map((m) => {
          const suggestion = suggestionFor(m.id);
          return (
            <Row key={m.id}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>
                  {m.name_zh ?? m.name_en}
                  <Text style={{ color: theme.textFaint, fontWeight: '400' }}>
                    {'  '}家庭 {m.family_id ?? '—'} · {m.relationship ?? '—'}
                  </Text>
                </Text>
              </View>
              {suggestion && (
                <Chip
                  label={`建議 → ${suggestion.name}`}
                  activeColor={theme.success}
                  active
                  onPress={() => assign.mutate({ memberId: m.id, classId: suggestion.id })}
                />
              )}
              <Chip
                label="選班"
                active={selected?.id === m.id}
                onPress={() => setSelected(selected?.id === m.id ? null : m)}
              />
            </Row>
          );
        })}
        {(unassigned?.length ?? 0) > 30 && (
          <Empty text={`還有 ${unassigned!.length - 30} 人未顯示 — 先處理以上名單`} />
        )}
      </Card>

      <Card title={`老師指派（${year}）`} index={2}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {classes?.map((c) => (
            <Chip key={c.id} label={c.name} active={teacherClass === c.id}
              onPress={() => setTeacherClass(teacherClass === c.id ? null : c.id)} />
          ))}
        </View>
        {teacherClass != null && (
          <>
            <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textMuted, marginTop: 4 }}>
              現任老師（點擊移除）
            </Text>
            {!classTeachers?.length && <Empty text="此班尚無老師" />}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {classTeachers?.map((t) => (
                <Chip
                  key={t.profile_id}
                  label={`${t.profiles?.name_zh ?? t.profiles?.name_en} ✕`}
                  active
                  onPress={() => removeTeacher.mutate(t.profile_id)}
                />
              ))}
            </View>
            <Input
              placeholder="搜索姓名以新增老師…"
              value={teacherQuery}
              onChangeText={setTeacherQuery}
            />
            {teacherResults?.map((m) => (
              <Row key={m.id}>
                <Text style={{ flex: 1, color: theme.text }}>
                  {m.name_zh ?? m.name_en}
                  <Text style={{ color: theme.textFaint }}>  家庭 {m.family_id ?? '—'}</Text>
                </Text>
                <Chip label="＋ 指派為老師" activeColor={theme.success} active
                  onPress={() => addTeacher.mutate(m.id)} />
              </Row>
            ))}
          </>
        )}
      </Card>

      {selected && (
        <Card title={`分配 ${selected.name_zh ?? selected.name_en} 到：`} index={3}>
          <Text style={{ fontSize: 12, color: theme.textMuted }}>家長班</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {classes?.filter((c) => c.category === '家長班').map((c) => (
              <Chip key={c.id} label={c.name} onPress={() => assign.mutate({ memberId: selected.id, classId: c.id })} />
            ))}
          </View>
          <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 6 }}>孩子班</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {classes?.filter((c) => c.category === '孩子班').map((c) => (
              <Chip key={c.id} label={c.name} onPress={() => assign.mutate({ memberId: selected.id, classId: c.id })} />
            ))}
          </View>
        </Card>
      )}
    </ScrollView>
  );
}
