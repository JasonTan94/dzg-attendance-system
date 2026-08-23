import { ScrollView } from 'react-native';
import { Card, Empty, s } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';

/**
 * 組務 — 護法組長 only. Content scoped by profiles.group_id:
 * 膳食組長 → meal totals; 維修組長 → repair items; 系統/電腦/秩序 → their tools.
 */
export default function Group() {
  const { profile } = useAuth();

  return (
    <ScrollView contentContainerStyle={s.screen}>
      <Card title={`組務管理（組別 #${profile?.group_id ?? '—'}）`} index={0}>
        <Empty text="Phase 2：組員名單、依組別顯示工具面板" />
      </Card>
    </ScrollView>
  );
}
