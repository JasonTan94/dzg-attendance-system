import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Empty, Input, Row, s } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useTheme } from '@/hooks/useTheme';
import { describeRights } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';

interface FamilyMember {
  id: string;
  name_zh: string | null;
  name_en: string | null;
}

/**
 * 我的 — profile hub: personal info, 家庭出席表 (the report every user could
 * see in the old app), password change, logout.
 */
export default function Profile() {
  const { profile, rights, signOut } = useAuth();
  const { theme } = useTheme();
  const isPhone = useBreakpoint() !== 'desktop'; // sidebar owns logout on desktop
  const qc = useQueryClient();
  const year = new Date().getFullYear();
  const today = new Date().toISOString().slice(0, 10);

  const [showPw, setShowPw] = useState(false);
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);

  const { data: family } = useQuery({
    queryKey: ['family_members', profile?.family_id],
    enabled: profile?.family_id != null,
    queryFn: async (): Promise<FamilyMember[]> => {
      const { data, error } = await supabase
        .from('profiles').select('id, name_zh, name_en')
        .eq('family_id', profile!.family_id!).order('member_id');
      if (error) throw error;
      return data;
    },
  });
  const familyIds = family?.map((m) => m.id) ?? [];

  // 家庭出席表 — recent 8 sessions × family members
  const { data: recentSessions } = useQuery({
    queryKey: ['recent_sessions_report', year],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('class_sessions').select('id, session_date')
        .gte('session_date', `${year}-01-01`).lte('session_date', today)
        .eq('status', 'scheduled').order('session_date', { ascending: false }).limit(8);
      if (error) throw error;
      return (data ?? []).reverse() as { id: number; session_date: string }[];
    },
  });

  const { data: familyMarks } = useQuery({
    queryKey: ['family_attendance', familyIds.length],
    enabled: familyIds.length > 0,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase
        .from('attendance').select('session_id, profile_id, status')
        .in('profile_id', familyIds);
      if (error) throw error;
      return Object.fromEntries(data.map((a) => [`${a.session_id}:${a.profile_id}`, a.status]));
    },
  });

  const changePassword = useMutation({
    mutationFn: async () => {
      if (pw1.length < 6) throw new Error('密碼至少 6 位');
      if (pw1 !== pw2) throw new Error('兩次輸入的密碼不一致');
      const { error } = await supabase.auth.updateUser({ password: pw1 });
      if (error) throw error;
      await supabase.from('profiles').update({ must_change_password: false }).eq('id', profile!.id);
    },
    onSuccess: () => {
      setPwMsg('密碼已更改');
      setPw1(''); setPw2(''); setShowPw(false);
      qc.invalidateQueries();
    },
    onError: (e: Error) => setPwMsg(e.message),
  });

  const info = (label: string, value: string | number | null | undefined) => (
    <Row key={label}>
      <Text style={{ color: theme.textMuted }}>{label}</Text>
      <Text style={{ color: theme.text, fontWeight: '500' }}>{value ?? '—'}</Text>
    </Row>
  );

  const statusMark: Record<string, { t: string; c: string }> = {
    出席: { t: '✓', c: theme.success },
    缺席: { t: '✗', c: theme.danger },
    請假: { t: '假', c: theme.warning },
  };

  return (
    <ScrollView contentContainerStyle={s.screen}>
      <Card title="我的資料" index={0}>
        {info('中文姓名', profile?.name_zh)}
        {info('英文姓名', profile?.name_en)}
        {info('身份證號碼', profile?.ic)}
        {info('家庭編號', profile?.family_id)}
        {info('聯絡電話', profile?.phone)}
        {info('身份', describeRights(rights).join('、'))}
        <Text style={{ fontSize: 12, color: theme.textFaint }}>
          資料有誤請聯絡管理員更正。
        </Text>
      </Card>

      <Card title={`家庭出席表（${year}）`} index={1}>
        {!recentSessions?.length && <Empty text="本年度尚無場次記錄" />}
        {!!recentSessions?.length && family?.map((m) => (
          <View key={m.id} style={{ gap: 4 }}>
            <Text style={{ fontWeight: '600', color: theme.text }}>
              {m.name_zh ?? m.name_en}
              {m.id === profile?.id && <Text style={{ color: theme.accent, fontSize: 12 }}>（本人）</Text>}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
              {recentSessions.map((session) => {
                const mark = familyMarks?.[`${session.id}:${m.id}`];
                const sm = mark ? statusMark[mark] : null;
                return (
                  <View
                    key={session.id}
                    style={{
                      minWidth: 52, alignItems: 'center', paddingVertical: 5,
                      borderRadius: 8, backgroundColor: theme.surfaceAlt,
                    }}
                  >
                    <Text style={{ fontSize: 10, color: theme.textFaint }}>
                      {session.session_date.slice(5)}
                    </Text>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: sm?.c ?? theme.textFaint }}>
                      {sm?.t ?? '·'}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </Card>

      <Card title="帳號" index={2}>
        {!showPw ? (
          <Button label="更改密碼" variant="ghost" onPress={() => setShowPw(true)} />
        ) : (
          <>
            <Input label="新密碼（至少 6 位）" secureTextEntry value={pw1} onChangeText={setPw1} />
            <Input label="再次輸入新密碼" secureTextEntry value={pw2} onChangeText={setPw2} />
            {pwMsg && (
              <Text style={{ color: pwMsg === '密碼已更改' ? theme.success : theme.danger }}>{pwMsg}</Text>
            )}
            <View style={s.row}>
              <Button label="確認更改" busy={changePassword.isPending}
                onPress={() => { setPwMsg(null); changePassword.mutate(); }} />
              <Button label="取消" variant="ghost" onPress={() => setShowPw(false)} />
            </View>
          </>
        )}
        {pwMsg === '密碼已更改' && !showPw && (
          <Text style={{ color: theme.success }}>{pwMsg}</Text>
        )}
        {isPhone && <Button label="登出" variant="danger" onPress={signOut} />}
      </Card>
    </ScrollView>
  );
}
