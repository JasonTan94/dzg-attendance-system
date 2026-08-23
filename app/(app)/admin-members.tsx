import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, Empty, Input, Row, s } from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types/database';

/**
 * 學員管理 — successor to the old PHP admin (family_edit/family_new):
 * search by 家庭編號 / 姓名 / IC → family view → edit member / add member (creates
 * the auth account via the create-member Edge Function with the default password).
 */
export default function AdminMembers() {
  const { theme } = useTheme();
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [familyId, setFamilyId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Partial<Profile> | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: results } = useQuery({
    queryKey: ['member_search', query],
    enabled: query.trim().length >= 2,
    queryFn: async (): Promise<Profile[]> => {
      const q = query.trim();
      let req = supabase.from('profiles')
        .select('id, member_id, family_id, name_zh, name_en, ic, relationship, phone, status, active')
        .limit(25);
      if (/^\d{1,5}$/.test(q)) req = req.eq('family_id', Number(q));
      else if (/^\d{6,}$/.test(q)) req = req.ilike('ic', `${q}%`);
      else req = req.or(`name_zh.ilike.*${q}*,name_en.ilike.*${q}*`);
      const { data, error } = await req;
      if (error) throw error;
      return data as Profile[];
    },
  });

  const { data: family } = useQuery({
    queryKey: ['family_detail', familyId],
    enabled: familyId != null,
    queryFn: async (): Promise<Profile[]> => {
      const { data, error } = await supabase
        .from('profiles').select('*').eq('family_id', familyId!).order('member_id');
      if (error) throw error;
      return data as Profile[];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      setNotice(null);
      if (editing.id) {
        // update existing member
        const { id, ...fields } = editing;
        const { error } = await supabase.from('profiles').update(fields).eq('id', id);
        if (error) throw error;
      } else {
        // new member → Edge Function creates auth user + profile
        const { data, error } = await supabase.functions.invoke('create-member', {
          body: { ...editing, family_id: familyId },
        });
        if (error) throw new Error(error.message);
        if (data?.error) throw new Error(data.error);
        setNotice(`帳號已建立 — IC: ${data.ic}，預設密碼: ${data.password}`);
      }
      setEditing(null);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['family_detail'] });
      qc.invalidateQueries({ queryKey: ['member_search'] });
    },
    onError: (e: Error) => setNotice('錯誤：' + e.message),
  });

  const field = (label: string, key: keyof Profile, props: object = {}) => (
    <View style={{ gap: 4 }}>
      <Text style={{ fontSize: 12, color: theme.textMuted }}>{label}</Text>
      <Input
        value={String(editing?.[key] ?? '')}
        onChangeText={(v) => setEditing((e) => ({ ...e, [key]: v }))}
        {...props}
      />
    </View>
  );

  return (
    <ScrollView contentContainerStyle={s.screen}>
      <Card title="搜索（家庭編號 / 姓名 / IC）" index={0}>
        <Input
          placeholder="例：186、陳大文、981226…"
          value={query}
          onChangeText={(v) => { setQuery(v); setFamilyId(null); setEditing(null); }}
        />
        {results?.map((m) => (
          <Row key={m.id}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '600' }}>
                {m.name_zh ?? m.name_en}
                <Text style={{ color: theme.textFaint, fontWeight: '400' }}>
                  {'  '}家庭 {m.family_id ?? '—'} · IC {m.ic}
                </Text>
              </Text>
            </View>
            <Chip label="查看家庭" onPress={() => setFamilyId(m.family_id ?? null)} />
          </Row>
        ))}
        {query.trim().length >= 2 && results?.length === 0 && <Empty text="搜索不到資料" />}
      </Card>

      {familyId != null && (
        <Card title={`家庭 ${familyId} 的成員`} index={1}>
          {family?.map((m) => (
            <Row key={m.id}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>
                  {m.name_zh ?? m.name_en}
                  {!m.active && <Text style={{ color: theme.danger }}>（停用）</Text>}
                </Text>
                <Text style={{ fontSize: 12, color: theme.textMuted }}>
                  {m.relationship ?? '—'} · IC {m.ic} · {m.phone ?? '無電話'}
                </Text>
              </View>
              <Chip label="編輯" onPress={() => setEditing(m)} />
            </Row>
          ))}
          <Button label="＋ 新增成員（建立帳號）" variant="ghost" onPress={() => setEditing({})} />
        </Card>
      )}

      {editing && (
        <Card title={editing.id ? '編輯成員' : '新增成員'} index={2}>
          {!editing.id && field('身份證號碼 IC（必填，作為登入帳號）', 'ic', { autoCapitalize: 'characters' })}
          {field('中文姓名', 'name_zh')}
          {field('英文姓名', 'name_en', { autoCapitalize: 'characters' })}
          {field('家庭關係（父親/母親/孩子…）', 'relationship')}
          {field('聯絡電話', 'phone', { keyboardType: 'phone-pad' })}
          {field('職業', 'occupation')}
          {field('學校（孩子）', 'school')}
          {field('年級（孩子）', 'grade')}
          {field('衣服號碼', 'shirt_size')}
          {field('備註', 'remark')}
          <View style={s.row}>
            <Button label="儲存" busy={save.isPending} onPress={() => save.mutate()} />
            <Button label="取消" variant="ghost" onPress={() => setEditing(null)} />
          </View>
        </Card>
      )}

      {notice && (
        <Card index={3}>
          <Text style={{ color: notice.startsWith('錯誤') ? theme.danger : theme.success }}>
            {notice}
          </Text>
        </Card>
      )}
    </ScrollView>
  );
}
