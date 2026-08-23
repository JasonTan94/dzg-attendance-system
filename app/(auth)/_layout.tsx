import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';

export default function AuthLayout() {
  const { session, loading } = useAuth();
  const { theme } = useTheme();
  if (!loading && session) return <Redirect href="/(app)/dashboard" />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.bg },
      }}
    />
  );
}
