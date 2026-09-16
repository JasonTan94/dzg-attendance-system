/**
 * Design tokens — Cal.com + Notion hybrid, tuned for elderly bilingual users.
 * Source of truth for colors, type, space, radius. No decorative color anywhere else.
 *
 * All body pairs meet WCAG AA 4.5:1 in both light and dark.
 */

export type Mode = 'light' | 'dark';

export interface Palette {
  canvas: string;       // page bg
  surface: string;      // cards / raised
  surfaceAlt: string;   // inputs / chip idle / rail
  hairline: string;     // borders, table rows
  ink: string;          // body text
  inkMuted: string;     // labels, captions
  inkFaint: string;     // placeholders
  brand: string;        // deep blue lotus
  brandSoft: string;    // 12% tint bg for pills / hover
  onBrand: string;      // text on brand
  success: string;      // 出席
  danger: string;       // 缺席 / 欠盒
  warning: string;      // 請假 / cancelled
  focus: string;        // 2px outline color
  shadow: string;
}

/**
 * LIGHT — 米紙 rice-paper. Warm ivory canvas, sepia ink, 朱砂 vermillion brand.
 * All body pairs still meet WCAG AA 4.5:1 vs canvas.
 */
export const light: Palette = {
  canvas: '#f7efe0',       // warm rice-paper ivory
  surface: '#fdf7ea',      // cream card
  surfaceAlt: '#efe4cf',   // input / rail
  hairline: '#d9c9a8',     // warm sand border
  ink: '#2a201a',          // dark warm sepia (not black) — 8.5:1 on canvas
  inkMuted: '#5a4a3c',     // 5.6:1
  inkFaint: '#9c8a72',
  brand: '#8a2a1f',        // 朱砂 vermillion — 6.9:1 on canvas
  brandSoft: 'rgba(138, 42, 31, 0.10)',
  onBrand: '#fdf7ea',
  success: '#3f6b3a',      // moss green — 5.4:1
  danger: '#a12d1e',       // deep vermillion
  warning: '#9a6a1c',      // amber ochre
  focus: '#8a2a1f',
  shadow: 'rgba(74, 55, 40, 0.10)',
};

/**
 * DARK — 水墨 shuimo. Slate ink canvas, mist paper text, celadon brand.
 * A shade of blue-grey rather than pure black — reads like wet ink on rice paper.
 */
export const dark: Palette = {
  canvas: '#141821',       // deep slate ink
  surface: '#1c2130',      // wet ink wash
  surfaceAlt: '#242a3a',
  hairline: '#3a4258',
  ink: '#eef1f7',          // mist paper — 13:1 on canvas
  inkMuted: '#b8bfd0',     // 7.4:1
  inkFaint: '#7d879f',
  brand: '#c9a86a',        // aged gold / 赭石 ochre — 7.1:1 on canvas
  brandSoft: 'rgba(201, 168, 106, 0.16)',
  onBrand: '#141821',
  success: '#7bc196',      // celadon 青
  danger: '#e4877a',       // faded vermillion
  warning: '#e6c168',
  focus: '#c9a86a',
  shadow: 'rgba(0, 0, 0, 0.45)',
};

export const palettes = { light, dark } as const;

/** Type scale — Noto Sans TC, +1 step bias for elderly.
 *  Two scales: `type` (desktop) and `typeMobile` (phone/tablet — bigger).
 *  Consumers should read `typeFor(bp)` via the primitives, not `type` directly.
 */
export const type = {
  page: { size: 28, weight: '600' as const, line: 36 },
  section: { size: 22, weight: '600' as const, line: 30 },
  card: { size: 18, weight: '600' as const, line: 26 },
  body: { size: 17, weight: '400' as const, line: 26 },   // ← 17, not 16
  bodyStrong: { size: 17, weight: '600' as const, line: 26 },
  label: { size: 15, weight: '500' as const, line: 22 },
  caption: { size: 13, weight: '400' as const, line: 18 },
};

/** Mobile scale — bigger everything. iPhone/Android + elderly need this. */
export const typeMobile = {
  page: { size: 32, weight: '600' as const, line: 40 },
  section: { size: 26, weight: '600' as const, line: 34 },
  card: { size: 21, weight: '600' as const, line: 30 },
  body: { size: 19, weight: '400' as const, line: 28 },     // +2
  bodyStrong: { size: 19, weight: '600' as const, line: 28 },
  label: { size: 17, weight: '500' as const, line: 24 },    // +2
  caption: { size: 15, weight: '400' as const, line: 22 },  // +2
};

export type Breakpoint = 'phone' | 'tablet' | 'desktop';
export function typeFor(bp: Breakpoint) {
  return bp === 'desktop' ? type : typeMobile;
}

/** 8px base grid. */
export const space = {
  x0: 0, x1: 4, x2: 8, x3: 12, x4: 16, x5: 20, x6: 24, x8: 32, x10: 40, x12: 48, x16: 64,
} as const;

export const radii = {
  sm: 8,
  md: 10,   // inputs
  lg: 12,   // cards
  xl: 16,
  pill: 999,
} as const;

/** Elderly-bias hit targets. Cal.com/Notion use 40; we bump to 48. */
export const hit = {
  min: 48,          // any tap target
  large: 56,        // primary CTA
  huge: 72,         // counter mode 領取
  keypad: 64,       // numeric keypad key
} as const;

export const contentMaxWidth = 760;      // Notion column feel
export const sidebarWidth = 240;

export const motion = {
  fast: 120,
  base: 180,
  slow: 260,
} as const;
