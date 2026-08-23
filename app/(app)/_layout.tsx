import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, usePathname, useRouter } from 'expo-router';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/hooks/useAuth';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useTheme } from '@/hooks/useTheme';
import { RIGHTS, hasRight } from '@/lib/permissions';

type IconName = keyof typeof Ionicons.glyphMap;

const NAV: {
  name: string;
  title: string;
  icon: IconName;
  iconActive: IconName;
  need?: number;
}[] = [
  { name: 'dashboard',  title: '首頁', icon: 'home-outline',       iconActive: 'home' },
  { name: 'meals',      title: '膳食', icon: 'restaurant-outline', iconActive: 'restaurant' },
  { name: 'attendance', title: '點名', icon: 'checkbox-outline',   iconActive: 'checkbox', need: RIGHTS.TEACHER },
  { name: 'group',      title: '組務', icon: 'people-outline',     iconActive: 'people',   need: RIGHTS.GROUP_LEADER },
  { name: 'admin',      title: '管理', icon: 'settings-outline',   iconActive: 'settings', need: RIGHTS.ADMIN },
  { name: 'profile',    title: '我的', icon: 'person-outline',     iconActive: 'person' },
];

const HIDDEN = ['admin-members', 'admin-assign', 'admin-calendar'];

function Sidebar({ rights }: { rights: number }) {
  const { theme } = useTheme();
  const { profile, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  return (
    <View
      style={{
        width: 232,
        backgroundColor: theme.surface,
        borderRightWidth: 1,
        borderRightColor: theme.border,
        paddingVertical: 20,
        paddingHorizontal: 12,
        justifyContent: 'space-between',
      }}
    >
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginBottom: 12 }}>
          <View
            style={{
              width: 38, height: 38, borderRadius: 19,
              backgroundColor: theme.accentSoft,
              alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Ionicons name="flower-outline" size={22} color={theme.accent} />
          </View>
          <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text, flex: 1 }}>
            弟子規家親共修班
          </Text>
        </View>

        {NAV.filter((n) => !n.need || hasRight(rights, n.need as never)).map((n) => {
          const active = pathname.startsWith(`/${n.name}`) ||
            (n.name === 'admin' && pathname.startsWith('/admin'));
          return (
            <TouchableOpacity
              key={n.name}
              onPress={() => router.push(`/(app)/${n.name}` as never)}
              activeOpacity={0.7}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 12,
                paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12,
                backgroundColor: active ? theme.accentSoft : 'transparent',
              }}
            >
              <Ionicons
                name={active ? n.iconActive : n.icon}
                size={20}
                color={active ? theme.accent : theme.textMuted}
              />
              <Text style={{
                fontSize: 15,
                fontWeight: active ? '700' : '500',
                color: active ? theme.accent : theme.textMuted,
              }}>
                {n.title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 }}>
          <Text style={{ flex: 1, fontSize: 13, color: theme.textMuted }} numberOfLines={1}>
            {profile?.name_zh ?? profile?.name_en ?? ''}
          </Text>
          <ThemeToggle />
        </View>
        <TouchableOpacity
          onPress={signOut}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row', alignItems: 'center', gap: 12,
            paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12,
          }}
        >
          <Ionicons name="log-out-outline" size={20} color={theme.danger} />
          <Text style={{ fontSize: 15, fontWeight: '500', color: theme.danger }}>登出</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function AppLayout() {
  const { session, loading, rights } = useAuth();
  const { theme } = useTheme();
  const breakpoint = useBreakpoint();
  const desktop = breakpoint === 'desktop';

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg }}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }
  if (!session) return <Redirect href="/(auth)/login" />;

  const tabs = (
    <Tabs
      screenOptions={{
        headerShown: !desktop,
        headerTitleStyle: { fontWeight: '700', color: theme.text },
        headerStyle: { backgroundColor: theme.surface },
        headerShadowVisible: false,
        headerRight: () => (!desktop ? <ThemeToggle style={{ marginRight: 8 }} /> : null),
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.textFaint,
        tabBarStyle: desktop
          ? { display: 'none' }
          : { backgroundColor: theme.surface, borderTopColor: theme.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '500' },
        sceneStyle: { backgroundColor: theme.bg },
      }}
    >
      {NAV.map((n) => (
        <Tabs.Screen
          key={n.name}
          name={n.name}
          options={{
            title: n.title,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? n.iconActive : n.icon} size={22} color={color} />
            ),
            href: !n.need || hasRight(rights, n.need as never) ? (`/(app)/${n.name}` as never) : null,
          }}
        />
      ))}
      {HIDDEN.map((name) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: { 'admin-members': '學員管理', 'admin-assign': '班級分配', 'admin-calendar': '課程日曆' }[name],
            href: null,
          }}
        />
      ))}
    </Tabs>
  );

  if (!desktop) return tabs;

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: theme.bg }}>
      <Sidebar rights={rights} />
      <View style={{ flex: 1 }}>{tabs}</View>
    </View>
  );
}
