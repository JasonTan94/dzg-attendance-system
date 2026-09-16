import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import { darkTheme, lightTheme, type Theme } from '@/theme';
import { palettes, type Palette, type Mode } from '@/theme/tokens';

const STORAGE_KEY = 'dzg-theme-mode';

interface ThemeState {
  theme: Theme;
  /** New design-system palette. Prefer this in new screens/primitives. */
  palette: Palette;
  mode: Mode;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeState | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme(); // follows OS until the user chooses
  const [mode, setMode] = useState<'light' | 'dark' | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => {
      if (saved === 'light' || saved === 'dark') setMode(saved);
      else setMode('light'); // default to light (elderly audience)
    });
  }, []);

  const toggle = () => {
    setMode((m) => {
      const next = m === 'dark' ? 'light' : 'dark';
      AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
      return next;
    });
  };

  const resolvedMode: Mode = (mode ?? 'light') === 'dark' ? 'dark' : 'light';
  const theme = resolvedMode === 'dark' ? darkTheme : lightTheme;
  const palette = palettes[resolvedMode];

  return <ThemeContext.Provider value={{ theme, palette, mode: resolvedMode, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
