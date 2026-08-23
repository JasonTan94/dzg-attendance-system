import {
  NotoSansTC_400Regular,
  NotoSansTC_500Medium,
  NotoSansTC_700Bold,
  useFonts,
} from '@expo-google-fonts/noto-sans-tc';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { AuthProvider } from '@/hooks/useAuth';
import { ThemeProvider, useTheme } from '@/hooks/useTheme';

const queryClient = new QueryClient();

/** On web, apply Noto Sans TC globally once loaded (native TC fonts are already good). */
function useGlobalWebFont(loaded: boolean) {
  useEffect(() => {
    if (!loaded || Platform.OS !== 'web') return;
    const style = document.createElement('style');
    style.textContent = `
      * { font-family: 'NotoSansTC_400Regular', 'PingFang TC', 'Microsoft JhengHei', sans-serif; }
    `;
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, [loaded]);
}

function ThemedStack() {
  const { theme } = useTheme();
  return (
    <>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    NotoSansTC_400Regular,
    NotoSansTC_500Medium,
    NotoSansTC_700Bold,
  });
  useGlobalWebFont(fontsLoaded);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <ThemedStack />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
