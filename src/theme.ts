/**
 * Two-mode design system.
 * Accent stays steel-blue (#2c5c88 family) across both modes;
 * dark mode is a deep "night garden", light mode is warm paper.
 */
export interface Theme {
  mode: 'light' | 'dark';
  bg: string;           // screen background
  bgGradient: [string, string];
  surface: string;      // cards, headers, tab bar
  surfaceAlt: string;   // inputs, chips
  border: string;
  text: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentSoft: string;   // tinted backgrounds
  onAccent: string;
  success: string;
  danger: string;
  warning: string;
  shadow: string;
}

export const lightTheme: Theme = {
  mode: 'light',
  bg: '#f4f6f9',
  bgGradient: ['#fdfefe', '#eef2f7'],
  surface: '#ffffff',
  surfaceAlt: '#f1f4f8',
  border: '#e3e8ef',
  text: '#1a202c',
  textMuted: '#5b6472',
  textFaint: '#9aa3b2',
  accent: '#2c5c88',
  accentSoft: 'rgba(44, 92, 136, 0.10)',
  onAccent: '#ffffff',
  success: '#2f855a',
  danger: '#c0392b',
  warning: '#b7791f',
  shadow: 'rgba(15, 23, 42, 0.08)',
};

export const darkTheme: Theme = {
  mode: 'dark',
  bg: '#0b0d12',
  bgGradient: ['#0e1420', '#08090d'],
  surface: '#151a24',
  surfaceAlt: '#1d2430',
  border: '#2a3342',
  text: '#eef1f6',
  textMuted: '#a7b0bf',
  textFaint: '#6b7585',
  accent: '#5b93c4',
  accentSoft: 'rgba(91, 147, 196, 0.14)',
  onAccent: '#ffffff',
  success: '#48a97a',
  danger: '#e06456',
  warning: '#d9a441',
  shadow: 'rgba(0, 0, 0, 0.45)',
};

export const radii = { sm: 10, md: 14, lg: 18, xl: 26 } as const;
