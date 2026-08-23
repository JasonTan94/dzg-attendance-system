import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Button, Card, s } from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';
import { exportPdf, exportXlsx, reportHtml } from '@/lib/exports';
import { buildAttendanceWorkbook, buildClassSummaryBody, buildUsersWorkbook } from '@/lib/reports';
import { supabase } from '@/lib/supabase';

const TOOLS = [
  {
    href: '/(app)/admin-members' as const,
    icon: 'people-circle-outline' as const,
    title: '學員管理',
    desc: '搜索、新增、修改家庭與成員資料，建立帳號',
  },
  {
    href: '/(app)/admin-assign' as const,
    icon: 'git-branch-outline' as const,
    title: '班級分配',
    desc: '每年度分配班級（含自動晉升建議）、指派老師',
  },
  {
    href: '/(app)/admin-calendar' as const,
    icon: 'calendar-outline' as const,
    title: '課程日曆',
    desc: '生成全年週六場次、取消活動週',
  },
];

export default function Admin() {
  const { theme } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const year = new Date().getFullYear();
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const runExport = async (key: string, fn: () => Promise<void>) => {
    setExporting(key);
    setExportMsg(null);
    try {
      await fn();
      setExportMsg('匯出完成');
    } catch (e) {
      setExportMsg('匯出失敗：' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setExporting(null);
    }
  };

  const { data: registrationOpen } = useQuery({
    queryKey: ['registration_open'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_settings').select('value').eq('key', 'registration_open').single();
      if (error) throw error;
      return data.value === true;
    },
  });

  const toggleRegistration = useMutation({
    mutationFn: async (open: boolean) => {
      const { error } = await supabase
        .from('app_settings').update({ value: open }).eq('key', 'registration_open');
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['registration_open'] }),
  });

  return (
    <ScrollView contentContainerStyle={s.screen}>
      {TOOLS.map((t, i) => (
        <Card key={t.href} index={i}>
          <TouchableOpacity onPress={() => router.push(t.href)} activeOpacity={0.7}>
            <View style={[s.row, { gap: 14 }]}>
              <View
                style={{
                  width: 46, height: 46, borderRadius: 23,
                  backgroundColor: theme.accentSoft,
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <Ionicons name={t.icon} size={24} color={theme.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text }}>{t.title}</Text>
                <Text style={{ fontSize: 13, color: theme.textMuted }}>{t.desc}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.textFaint} />
            </View>
          </TouchableOpacity>
        </Card>
      ))}

      <Card title="報表匯出" index={3}>
        <Text style={{ fontSize: 13, color: theme.textMuted }}>
          報名截止後匯出全體學員名冊，方便在 Excel 中排班；出席記錄可隨時匯出。
        </Text>
        <Button
          label={`匯出全體學員名冊 Excel（${year}）`}
          busy={exporting === 'users'}
          onPress={() => runExport('users', async () => {
            await exportXlsx(`學員名冊_${year}.xlsx`, await buildUsersWorkbook(year));
          })}
        />
        <Button
          label={`匯出全年出席記錄 Excel（每班一頁）`}
          busy={exporting === 'attendance'}
          onPress={() => runExport('attendance', async () => {
            await exportXlsx(`出席記錄_${year}.xlsx`, await buildAttendanceWorkbook(year));
          })}
        />
        <Button
          label="匯出班級出席總結 PDF"
          variant="ghost"
          busy={exporting === 'pdf'}
          onPress={() => runExport('pdf', async () => {
            await exportPdf(
              `班級總結_${year}.pdf`,
              reportHtml('班級出席總結', `${year} 年度 · 全部 14 班`, await buildClassSummaryBody(year)),
            );
          })}
        />
        {exportMsg && (
          <Text style={{ color: exportMsg.startsWith('匯出失敗') ? theme.danger : theme.success }}>
            {exportMsg}
          </Text>
        )}
      </Card>

      <Card index={4}>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text }}>開放報名</Text>
            <Text style={{ fontSize: 12, color: theme.textFaint }}>
              未來線上報名用；目前報名以紙本進行，由管理員輸入資料
            </Text>
          </View>
          <Switch
            value={registrationOpen ?? false}
            onValueChange={(v) => toggleRegistration.mutate(v)}
            trackColor={{ true: theme.accent }}
          />
        </View>
      </Card>
    </ScrollView>
  );
}
