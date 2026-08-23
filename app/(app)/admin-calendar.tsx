import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, Empty, Row, s } from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';
import { supabase } from '@/lib/supabase';

interface Session {
  id: number;
  session_date: string;
  status: 'scheduled' | 'cancelled' | 'done';
  meal_cutoff: string | null;
  note: string | null;
}

/**
 * 課程日曆 — generate the year's Saturdays in one tap, cancel event weeks.
 * Meal cutoff is auto-set to Wednesday 23:59 of each class week.
 */
export default function AdminCalendar() {
  const { theme } = useTheme();
  const qc = useQueryClient();
  const year = new Date().getFullYear();
  const [message, setMessage] = useState<string | null>(null);

  const { data: sessions } = useQuery({
    queryKey: ['all_sessions', year],
    queryFn: async (): Promise<Session[]> => {
      const { data, error } = await supabase
        .from('class_sessions')
        .select('*')
        .gte('session_date', `${year}-01-01`)
        .lte('session_date', `${year}-12-31`)
        .order('session_date');
      if (error) throw error;
      return data as Session[];
    },
  });

  const generate = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('generate_saturdays', { p_year: year });
      if (error) throw error;
      return data as number;
    },
    onSuccess: (n) => setMessage(`已生成 ${year} 年的週六場次（共 ${n} 個）`),
    onError: (e: Error) => setMessage('錯誤：' + e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ['all_sessions', year] }),
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: Session['status'] }) => {
      const { error } = await supabase.from('class_sessions').update({ status }).eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['all_sessions', year] }),
  });

  const upcoming = sessions?.filter((x) => x.session_date >= new Date().toISOString().slice(0, 10));
  const past = sessions?.filter((x) => x.session_date < new Date().toISOString().slice(0, 10));

  const SessionRow = ({ session }: { session: Session }) => (
    <Row>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            color: session.status === 'cancelled' ? theme.textFaint : theme.text,
            fontWeight: '600',
            textDecorationLine: session.status === 'cancelled' ? 'line-through' : 'none',
          }}
        >
          {session.session_date}（六）
        </Text>
        <Text style={{ fontSize: 12, color: theme.textFaint }}>
          訂餐截止：{session.meal_cutoff ? new Date(session.meal_cutoff).toLocaleString('zh-TW') : '—'}
        </Text>
      </View>
      {session.status === 'cancelled' ? (
        <Chip label="恢復" onPress={() => setStatus.mutate({ id: session.id, status: 'scheduled' })} />
      ) : (
        <Chip
          label="取消（活動週）"
          activeColor={theme.danger}
          onPress={() => setStatus.mutate({ id: session.id, status: 'cancelled' })}
        />
      )}
    </Row>
  );

  return (
    <ScrollView contentContainerStyle={s.screen}>
      <Card title={`${year} 年課程日曆`} index={0}>
        <Text style={{ fontSize: 13, color: theme.textMuted }}>
          每週六 3:30–5:45pm，全部 14 班同時上課。一鍵生成全年週六，遇場地活動再取消該週。
        </Text>
        <Button
          label={sessions?.length ? '重新檢查／補生成' : `生成 ${year} 年全部週六`}
          busy={generate.isPending}
          onPress={() => generate.mutate()}
        />
        {message && (
          <Text style={{ color: message.startsWith('錯誤') ? theme.danger : theme.success }}>
            {message}
          </Text>
        )}
      </Card>

      <Card title={`未來場次（${upcoming?.length ?? 0}）`} index={1}>
        {!upcoming?.length && <Empty text="尚未生成場次" />}
        {upcoming?.map((x) => <SessionRow key={x.id} session={x} />)}
      </Card>

      {!!past?.length && (
        <Card title={`過往場次（${past.length}）`} index={2}>
          {past.slice(-8).map((x) => <SessionRow key={x.id} session={x} />)}
        </Card>
      )}
    </ScrollView>
  );
}
