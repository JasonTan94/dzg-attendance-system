import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, Empty, Input, Row, s } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { describeRights } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';

interface FamilyMember {
  id: string;
  name_zh: string | null;
  name_en: string | null;
  relationship: string | null;
}

interface AssignmentRow {
  profile_id: string;
  year: number;
  classes: { name: string; category: string; courses: { name: string } | null } | null;
}

export default function Dashboard() {
  const { profile, rights } = useAuth();
  const { theme } = useTheme();
  const qc = useQueryClient();
  const year = new Date().getFullYear();

  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  const { data: family } = useQuery({
    queryKey: ['family_members', profile?.family_id],
    enabled: profile?.family_id != null,
    queryFn: async (): Promise<FamilyMember[]> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name_zh, name_en, relationship')
        .eq('family_id', profile!.family_id!)
        .order('member_id');
      if (error) throw error;
      return data;
    },
  });

  const familyIds = family?.map((m) => m.id) ?? [];
  const { data: assignments } = useQuery({
    queryKey: ['family_assignments', year, familyIds.length],
    enabled: familyIds.length > 0,
    queryFn: async (): Promise<AssignmentRow[]> => {
      const { data, error } = await supabase
        .from('assignments')
        .select('profile_id, year, classes(name, category, courses(name))')
        .in('profile_id', familyIds)
        .eq('year', year);
      if (error) throw error;
      return data as unknown as AssignmentRow[];
    },
  });

  // Upcoming Saturdays for 請假 requests
  const { data: upcoming } = useQuery({
    queryKey: ['upcoming_for_leave'],
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from('class_sessions').select('id, session_date')
        .gte('session_date', today).eq('status', 'scheduled')
        .order('session_date').limit(2);
      if (error) throw error;
      return data as { id: number; session_date: string }[];
    },
  });

  const { data: myLeave } = useQuery({
    queryKey: ['family_leave', familyIds.length],
    enabled: familyIds.length > 0,
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase
        .from('leave_requests').select('session_id, profile_id')
        .in('profile_id', familyIds);
      if (error) throw error;
      return new Set(data.map((r) => `${r.session_id}:${r.profile_id}`));
    },
  });

  const toggleLeave = useMutation({
    mutationFn: async ({ sessionId, memberId, has }: { sessionId: number; memberId: string; has: boolean }) => {
      if (has) {
        const { error } = await supabase.from('leave_requests')
          .delete().eq('session_id', sessionId).eq('profile_id', memberId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('leave_requests')
          .insert({ session_id: sessionId, profile_id: memberId, created_by: profile!.id });
        if (error) throw error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['family_leave'] }),
  });

  const changePassword = useMutation({
    mutationFn: async () => {
      if (pw1.length < 6) throw new Error('密碼至少 6 位');
      if (pw1 !== pw2) throw new Error('兩次輸入的密碼不一致');
      const { error } = await supabase.auth.updateUser({ password: pw1 });
      if (error) throw error;
      await supabase.from('profiles').update({ must_change_password: false }).eq('id', profile!.id);
    },
    onSuccess: () => qc.invalidateQueries(),
    onError: (e: Error) => setPwError(e.message),
  });

  const verifyInfo = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('profiles')
        .update({ info_verified_at: new Date().toISOString() })
        .eq('id', profile!.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries(),
  });

  const myClass = assignments?.find((a) => a.profile_id === profile?.id);
  const infoRow = (label: string, value: string | number | null | undefined) => (
    <Row key={label}>
      <Text style={{ color: theme.textMuted }}>{label}</Text>
      <Text style={{ color: theme.text, fontWeight: '500' }}>{value ?? '—'}</Text>
    </Row>
  );

  return (
    <ScrollView contentContainerStyle={s.screen}>
      <View style={{ gap: 4, paddingVertical: 6 }}>
        <Text style={{ fontSize: 24, fontWeight: '700', color: theme.text }}>
          {profile?.name_zh ?? profile?.name_en ?? '學員'}，您好
        </Text>
        <Text style={{ fontSize: 14, color: theme.textMuted }}>
          身份：{describeRights(rights).join('、')}
        </Text>
      </View>

      {/* First login step 1: forced password change */}
      {profile?.must_change_password && (
        <Card title="請設定新密碼（首次登入）" index={0}>
          <Text style={{ fontSize: 13, color: theme.textMuted }}>
            您目前使用預設密碼，為了帳號安全請立即更改。
          </Text>
          <Input placeholder="新密碼（至少 6 位）" secureTextEntry value={pw1} onChangeText={setPw1} />
          <Input placeholder="再次輸入新密碼" secureTextEntry value={pw2} onChangeText={setPw2} />
          {pwError && <Text style={{ color: theme.danger }}>{pwError}</Text>}
          <Button
            label="更改密碼"
            busy={changePassword.isPending}
            onPress={() => { setPwError(null); changePassword.mutate(); }}
          />
        </Card>
      )}

      {/* First login step 2: verify recorded info */}
      {profile && !profile.must_change_password && !profile.info_verified_at && (
        <Card title="請核對您的資料" index={0}>
          {infoRow('中文姓名', profile.name_zh)}
          {infoRow('英文姓名', profile.name_en)}
          {infoRow('身份證號碼', profile.ic)}
          {infoRow('家庭關係', profile.relationship)}
          {infoRow('聯絡電話', profile.phone)}
          <Text style={{ fontSize: 13, color: theme.textMuted }}>
            如有錯誤請聯絡管理員更正；確認無誤請按下方按鈕。
          </Text>
          <Button label="資料正確 ✓" busy={verifyInfo.isPending} onPress={() => verifyInfo.mutate()} />
        </Card>
      )}

      <Card title={`我的班級（${year}）`} index={1}>
        {myClass?.classes ? (
          <Text style={{ fontSize: 18, fontWeight: '700', color: theme.accent }}>
            {myClass.classes.name}
            <Text style={{ fontSize: 14, color: theme.textMuted, fontWeight: '400' }}>
              {'  '}{myClass.classes.courses?.name}
            </Text>
          </Text>
        ) : (
          <Empty text="本年度尚未分配班級" />
        )}
      </Card>

      <Card title={`我的家庭（家庭編號 ${profile?.family_id ?? '—'}）`} index={2}>
        {!family?.length && <Empty text="尚無家庭成員資料" />}
        {family?.map((m) => {
          const a = assignments?.find((x) => x.profile_id === m.id);
          return (
            <Row key={m.id}>
              <Text style={{ fontSize: 15, fontWeight: '500', color: theme.text }}>
                {m.name_zh ?? m.name_en}
                {m.id === profile?.id && <Text style={{ color: theme.accent, fontSize: 13 }}>（本人）</Text>}
              </Text>
              <Text style={{ color: theme.textMuted }}>
                {a?.classes?.name ?? '未分配'}
              </Text>
            </Row>
          );
        })}
      </Card>

      {/* 請假申請 — tell the teacher before Saturday */}
      {!!upcoming?.length && !!family?.length && (
        <Card title="請假申請（點選要請假的成員）" index={3}>
          {upcoming.map((session) => (
            <View key={session.id} style={{ gap: 6 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textMuted }}>
                {session.session_date}（六）
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {family.map((m) => {
                  const has = myLeave?.has(`${session.id}:${m.id}`) ?? false;
                  return (
                    <Chip
                      key={m.id}
                      label={`${m.name_zh ?? m.name_en}${has ? ' ✓已請假' : ''}`}
                      active={has}
                      activeColor={theme.warning}
                      onPress={() => toggleLeave.mutate({ sessionId: session.id, memberId: m.id, has })}
                    />
                  );
                })}
              </View>
            </View>
          ))}
          <Text style={{ fontSize: 12, color: theme.textFaint }}>
            老師點名時會看到請假申請；再點一次可取消。
          </Text>
        </Card>
      )}

    </ScrollView>
  );
}
