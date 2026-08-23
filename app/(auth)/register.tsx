import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button, Input } from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';
import { toTraditional } from '@/lib/opencc';
import { icToEmail } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';
import { radii } from '@/theme';

const schema = z.object({
  ic: z.string().min(6, '請輸入有效的身份證號碼'),
  nameZh: z.string().min(2, '請輸入中文姓名'),
  nameEn: z.string().min(2, '請輸入英文姓名'),
  phone: z.string().min(8, '請輸入聯絡號碼'),
  relationship: z.string().min(1, '請輸入家庭關係（如：父親/母親/孩子）'),
  password: z.string().min(6, '密碼至少 6 位'),
});

export default function Register() {
  const { theme } = useTheme();

  const { data: open, isLoading } = useQuery({
    queryKey: ['registration_open'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'registration_open')
        .single();
      if (error) throw error;
      return data.value === true;
    },
  });

  const [form, setForm] = useState({
    ic: '', nameZh: '', nameEn: '', phone: '', relationship: '', password: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const set = (k: keyof typeof form) => (v: string) =>
    setForm((f) => ({ ...f, [k]: k === 'nameZh' || k === 'relationship' ? toTraditional(v) : v }));

  const submit = useMutation({
    mutationFn: async () => {
      const parsed = schema.safeParse(form);
      if (!parsed.success) throw new Error(parsed.error.issues[0].message);
      const { ic, nameZh, nameEn, relationship, password } = parsed.data;

      const { data: auth, error: signUpErr } = await supabase.auth.signUp({
        email: icToEmail(ic),
        password,
      });
      if (signUpErr) throw new Error('註冊失敗：' + signUpErr.message);
      if (!auth.user) throw new Error('註冊失敗，請稍後再試');

      const { error: profileErr } = await supabase.from('profiles').insert({
        id: auth.user.id,
        ic: ic.replace(/[^0-9A-Za-z]/g, '').toUpperCase(),
        name_zh: nameZh,
        name_en: nameEn.toUpperCase(),
        relationship,
        status: 'pending',
        year_joined: new Date().getFullYear(),
      });
      if (profileErr) throw new Error('資料儲存失敗：' + profileErr.message);
    },
    onSuccess: () => setDone(true),
    onError: (e: Error) => setError(e.message),
  });

  if (isLoading) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;

  if (!open || done) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <ThemeToggle style={styles.toggle} />
        <Text style={[styles.title, { color: theme.text }]}>
          {done ? '報名已提交' : '報名尚未開放'}
        </Text>
        <Text style={[styles.body, { color: theme.textMuted }]}>
          {done
            ? '您的資料已送出，待管理員審核並分配班級後即可使用。'
            : '每年報名時間約為九月至十二月，請留意通知。'}
        </Text>
        <Link href="/(auth)/login" style={[styles.link, { color: theme.accent }]}>返回登入</Link>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ThemeToggle style={styles.toggle} />
      <ScrollView contentContainerStyle={styles.formWrap}>
      <Link href="/(auth)/login" style={[styles.link, { color: theme.accent, textAlign: 'left' }]}>
        ← 返回登入
      </Link>
      <Text style={[styles.title, { color: theme.text }]}>新學員報名</Text>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border, shadowColor: theme.shadow }]}>
        <Field label="身份證號碼 (IC) — 將作為登入帳號" theme={theme}>
          <Input autoCapitalize="characters" value={form.ic} onChangeText={set('ic')} />
        </Field>
        <Field label="中文姓名（自動轉為繁體，請確認無誤）" theme={theme}>
          <Input value={form.nameZh} onChangeText={set('nameZh')} />
        </Field>
        <Field label="英文姓名" theme={theme}>
          <Input autoCapitalize="characters" value={form.nameEn} onChangeText={set('nameEn')} />
        </Field>
        <Field label="聯絡號碼" theme={theme}>
          <Input keyboardType="phone-pad" value={form.phone} onChangeText={set('phone')} />
        </Field>
        <Field label="家庭關係（父親／母親／孩子…）" theme={theme}>
          <Input value={form.relationship} onChangeText={set('relationship')} />
        </Field>
        <Field label="設定密碼" theme={theme}>
          <Input secureTextEntry value={form.password} onChangeText={set('password')} />
        </Field>

        {error && <Text style={{ color: theme.danger, textAlign: 'center' }}>{error}</Text>}
        <Button
          label="提交報名"
          busy={submit.isPending}
          onPress={() => { setError(null); submit.mutate(); }}
        />
      </View>

      <Link href="/(auth)/login" style={[styles.link, { color: theme.accent }]}>← 返回登入</Link>
      </ScrollView>
    </View>
  );
}

function Field({ label, theme, children }: {
  label: string;
  theme: { textMuted: string };
  children: React.ReactNode;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13, color: theme.textMuted }}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  toggle: { position: 'absolute', top: 18, right: 18, zIndex: 10 },
  formWrap: {
    padding: 24,
    paddingTop: 56,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    gap: 18,
    paddingBottom: 48,
  },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 16, textAlign: 'center', maxWidth: 320 },
  card: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 20,
    gap: 14,
    shadowOpacity: 1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  link: { textAlign: 'center', fontSize: 14 },
});
