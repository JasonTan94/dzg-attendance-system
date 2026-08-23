import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Button, Card, Chip, Empty, Input, Row, s } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { supabase } from '@/lib/supabase';
import { RIGHTS, hasRight } from '@/lib/permissions';

interface Session {
  id: number;
  session_date: string;
  status: string;
  meal_cutoff: string | null;
}

interface Booking {
  session_id: number;
  family_id: number;
  qty: number;
  distributed_qty: number | null;
  checked_in_at: string | null;
}

interface Balance { family_id: number; distributed: number; returned: number; outstanding: number }

/**
 * 膳食 — real workflow:
 * 1. Family books meal count by WEDNESDAY 23:59 of the class week.
 * 2. Saturday counter: 膳食組 records distributed containers per family.
 * 3. Next week: family returns containers; 膳食組 keys in returned count.
 * 4. Outstanding-container report → replenishment.
 */
export default function Meals() {
  const { profile, rights } = useAuth();
  const { theme } = useTheme();
  const qc = useQueryClient();
  const [counterSession, setCounterSession] = useState<number | null>(null);
  const [returnEdits, setReturnEdits] = useState<Record<number, string>>({});

  // Am I 膳食組? (group name 膳食 + 護法/組長 bit) — admin also qualifies.
  const { data: myGroup } = useQuery({
    queryKey: ['my_group', profile?.group_id],
    enabled: profile?.group_id != null,
    queryFn: async () => {
      const { data } = await supabase.from('groups').select('name').eq('id', profile!.group_id!).single();
      return data?.name ?? null;
    },
  });
  const isMealTeam =
    hasRight(rights, RIGHTS.ADMIN) ||
    (myGroup === '膳食' && (hasRight(rights, RIGHTS.HUFA) || hasRight(rights, RIGHTS.GROUP_LEADER)));

  const { data: sessions } = useQuery({
    queryKey: ['upcoming_sessions'],
    queryFn: async (): Promise<Session[]> => {
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from('class_sessions')
        .select('id, session_date, status, meal_cutoff')
        .gte('session_date', today)
        .eq('status', 'scheduled')
        .order('session_date')
        .limit(4);
      if (error) throw error;
      return data as Session[];
    },
  });

  const { data: myBookings } = useQuery({
    queryKey: ['family_bookings', profile?.family_id],
    enabled: profile?.family_id != null,
    queryFn: async (): Promise<Record<number, number>> => {
      const { data, error } = await supabase
        .from('meal_bookings')
        .select('session_id, qty')
        .eq('family_id', profile!.family_id!);
      if (error) throw error;
      return Object.fromEntries(data.map((b) => [b.session_id, b.qty]));
    },
  });

  const setQty = useMutation({
    mutationFn: async ({ sessionId, qty }: { sessionId: number; qty: number }) => {
      const { error } = await supabase.from('meal_bookings').upsert(
        {
          session_id: sessionId,
          family_id: profile!.family_id!,
          qty,
          booked_by: profile!.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'session_id,family_id' },
      );
      if (error) throw error;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['family_bookings'] });
      qc.invalidateQueries({ queryKey: ['counter_bookings'] });
    },
  });

  // 簽到 — family confirms receipt at the counter on class day
  const { data: myCheckins } = useQuery({
    queryKey: ['my_checkins', profile?.family_id],
    enabled: profile?.family_id != null,
    queryFn: async (): Promise<Set<number>> => {
      const { data, error } = await supabase
        .from('meal_bookings')
        .select('session_id, checked_in_at')
        .eq('family_id', profile!.family_id!)
        .not('checked_in_at', 'is', null);
      if (error) throw error;
      return new Set(data.map((b) => b.session_id));
    },
  });

  const checkIn = useMutation({
    mutationFn: async (sessionId: number) => {
      const { error } = await supabase.rpc('meal_check_in', { p_session: sessionId });
      if (error) throw error;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['my_checkins'] });
      qc.invalidateQueries({ queryKey: ['counter_bookings'] });
    },
  });

  // ── 膳食組: totals + counter operations ─────────────────
  const { data: counterBookings } = useQuery({
    queryKey: ['counter_bookings', counterSession],
    enabled: isMealTeam && counterSession != null,
    queryFn: async (): Promise<Booking[]> => {
      const { data, error } = await supabase
        .from('meal_bookings')
        .select('session_id, family_id, qty, distributed_qty, checked_in_at')
        .eq('session_id', counterSession!)
        .order('family_id');
      if (error) throw error;
      return data as Booking[];
    },
  });

  const { data: totals } = useQuery({
    queryKey: ['meal_totals'],
    enabled: isMealTeam,
    queryFn: async (): Promise<Record<number, number>> => {
      const { data, error } = await supabase.from('meal_bookings').select('session_id, qty');
      if (error) throw error;
      const agg: Record<number, number> = {};
      for (const b of data) agg[b.session_id] = (agg[b.session_id] ?? 0) + b.qty;
      return agg;
    },
  });

  const { data: balances } = useQuery({
    queryKey: ['container_balances'],
    enabled: isMealTeam,
    queryFn: async (): Promise<Balance[]> => {
      const { data, error } = await supabase
        .from('container_balances').select('*').order('outstanding', { ascending: false });
      if (error) throw error;
      return data as Balance[];
    },
  });

  const distribute = useMutation({
    mutationFn: async ({ b, qty }: { b: Booking; qty: number }) => {
      const { error } = await supabase
        .from('meal_bookings')
        .update({ distributed_qty: qty, distributed_by: profile!.id, distributed_at: new Date().toISOString() })
        .eq('session_id', b.session_id)
        .eq('family_id', b.family_id);
      if (error) throw error;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['counter_bookings'] });
      qc.invalidateQueries({ queryKey: ['container_balances'] });
    },
  });

  const recordReturn = useMutation({
    mutationFn: async ({ familyId, qty }: { familyId: number; qty: number }) => {
      const { error } = await supabase.from('container_returns').upsert(
        { session_id: counterSession!, family_id: familyId, returned_qty: qty, recorded_by: profile!.id },
        { onConflict: 'session_id,family_id' },
      );
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['container_balances'] }),
  });

  const totalOutstanding = balances?.reduce((sum, b) => sum + b.outstanding, 0) ?? 0;

  return (
    <ScrollView contentContainerStyle={s.screen}>
      {/* ── Family booking ── */}
      <Card title="全家訂餐（截止：當週星期三 11:59pm）" index={0}>
        {!sessions?.length && <Empty text="目前沒有可訂餐的場次" />}
        {sessions?.map((session) => {
          const qty = myBookings?.[session.id] ?? 0;
          const closed = session.meal_cutoff != null && new Date(session.meal_cutoff) < new Date();
          const isToday = session.session_date === new Date().toISOString().slice(0, 10);
          const checkedIn = myCheckins?.has(session.id) ?? false;
          return (
            <Row key={session.id}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: theme.text }}>
                  {session.session_date}（六）
                </Text>
                <Text style={{ fontSize: 12, color: closed ? theme.danger : theme.textFaint }}>
                  {closed
                    ? '已截止'
                    : `截止：${session.meal_cutoff ? new Date(session.meal_cutoff).toLocaleString('zh-TW') : '—'}`}
                </Text>
              </View>
              {isToday && qty > 0 ? (
                checkedIn ? (
                  <Text style={{ color: theme.success, fontWeight: '700' }}>✓ 已簽到（{qty} 份）</Text>
                ) : (
                  <Button label={`簽到領餐（${qty} 份）`} busy={checkIn.isPending}
                    onPress={() => checkIn.mutate(session.id)} />
                )
              ) : (
                <View style={s.row}>
                  <QtyBtn icon="remove" disabled={closed || qty === 0} theme={theme}
                    onPress={() => setQty.mutate({ sessionId: session.id, qty: qty - 1 })} />
                  <Text style={{ fontSize: 15, minWidth: 46, textAlign: 'center', color: theme.text }}>{qty} 份</Text>
                  <QtyBtn icon="add" disabled={closed} theme={theme}
                    onPress={() => setQty.mutate({ sessionId: session.id, qty: qty + 1 })} />
                </View>
              )}
            </Row>
          );
        })}
        <Text style={{ fontSize: 12, color: theme.textFaint }}>
          上課當天到櫃檯領餐時按「簽到」；餐盒請於下週歸還。
        </Text>
        <Text style={{ fontSize: 12, color: theme.textFaint }}>
          週六到櫃檯出示訂餐份數領取；餐盒請於下週歸還櫃檯。
        </Text>
      </Card>

      {/* ── 膳食組 ── */}
      {isMealTeam && (
        <>
          <Card title="膳食組 — 各場次總數" index={1}>
            {sessions?.map((session) => (
              <Row key={session.id}>
                <Text style={{ fontWeight: '600', color: theme.text }}>{session.session_date}</Text>
                <Text style={{ fontSize: 16, fontWeight: '700', color: theme.accent }}>
                  {totals?.[session.id] ?? 0} 份
                </Text>
              </Row>
            ))}
          </Card>

          <Card title="櫃檯作業（選擇場次）" index={2}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {sessions?.map((session) => (
                <Chip
                  key={session.id}
                  label={session.session_date}
                  active={counterSession === session.id}
                  onPress={() => setCounterSession(session.id)}
                />
              ))}
            </View>

            {counterSession != null && (
              <>
                <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textMuted, marginTop: 6 }}>
                  發放（按家庭）
                </Text>
                {!counterBookings?.length && <Empty text="此場次沒有訂餐" />}
                {counterBookings?.map((b) => (
                  <Row key={b.family_id}>
                    <Text style={{ flex: 1, color: theme.text }}>
                      家庭 {b.family_id}
                      <Text style={{ color: theme.textMuted }}>（訂 {b.qty} 份）</Text>
                      {b.checked_in_at && (
                        <Text style={{ color: theme.success, fontSize: 12 }}>  ✓已簽到</Text>
                      )}
                    </Text>
                    {b.distributed_qty != null ? (
                      <Text style={{ color: theme.success, fontWeight: '600' }}>
                        已發 {b.distributed_qty}
                      </Text>
                    ) : (
                      <Chip
                        label={`發放 ${b.qty} 份`}
                        activeColor={theme.success}
                        active
                        onPress={() => distribute.mutate({ b, qty: b.qty })}
                      />
                    )}
                  </Row>
                ))}

                <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textMuted, marginTop: 10 }}>
                  餐盒歸還（輸入家庭歸還數）
                </Text>
                {balances?.filter((x) => x.outstanding > 0).map((bal) => (
                  <Row key={bal.family_id}>
                    <Text style={{ flex: 1, color: theme.text }}>
                      家庭 {bal.family_id}
                      <Text style={{ color: theme.danger }}>（欠 {bal.outstanding}）</Text>
                    </Text>
                    <Input
                      keyboardType="number-pad"
                      placeholder="0"
                      value={returnEdits[bal.family_id] ?? ''}
                      onChangeText={(v) => setReturnEdits((e) => ({ ...e, [bal.family_id]: v }))}
                      style={{ width: 70, textAlign: 'center' }}
                    />
                    <Button
                      label="記錄"
                      onPress={() => {
                        const qty = parseInt(returnEdits[bal.family_id] ?? '0', 10) || 0;
                        if (qty > 0) recordReturn.mutate({ familyId: bal.family_id, qty });
                      }}
                    />
                  </Row>
                ))}
              </>
            )}
          </Card>

          <Card title={`餐盒追蹤（未歸還共 ${totalOutstanding} 個）`} index={3}>
            {!balances?.length && <Empty text="所有餐盒已歸還" />}
            {balances?.map((bal) => (
              <Row key={bal.family_id}>
                <Text style={{ color: theme.text }}>家庭 {bal.family_id}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                  發 {bal.distributed} · 還 {bal.returned} ·{' '}
                  <Text style={{ color: bal.outstanding > 0 ? theme.danger : theme.success, fontWeight: '700' }}>
                    欠 {bal.outstanding}
                  </Text>
                </Text>
              </Row>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

function QtyBtn({ icon, disabled, onPress, theme }: {
  icon: 'add' | 'remove';
  disabled: boolean;
  onPress: () => void;
  theme: { surfaceAlt: string; accent: string; textFaint: string; onAccent: string };
}) {
  return (
    <TouchableOpacity
      disabled={disabled}
      onPress={onPress}
      activeOpacity={0.75}
      style={{
        width: 34, height: 34, borderRadius: 17,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: disabled ? theme.surfaceAlt : theme.accent,
      }}
    >
      <Ionicons name={icon} size={20} color={disabled ? theme.textFaint : theme.onAccent} />
    </TouchableOpacity>
  );
}
