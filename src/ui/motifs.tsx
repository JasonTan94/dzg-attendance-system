/**
 * Chinese cultural motif components.
 * All are SVG-based so they scale crisply on web + native (via react-native-svg).
 *
 * Light mode → 米紙 (rice paper) texture + 雷紋 (meander / thunder-pattern) trims
 * Dark mode  → 水墨 (ink-wash) soft brush washes
 */
import React, { useMemo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, {
  Defs,
  Pattern,
  Path,
  Rect,
  RadialGradient,
  LinearGradient,
  Stop,
  Circle,
  G,
  Filter,
  FeTurbulence,
  FeColorMatrix,
  FeBlend,
} from 'react-native-svg';
import { useTheme } from '@/hooks/useTheme';

// ────────────────────────────────────────────────────────────
// Rice-paper texture (light) / ink-wash background (dark)
// Full-bleed backdrop, absolutely-positioned, non-interactive.
// ────────────────────────────────────────────────────────────

export function PaperBackdrop({ style }: { style?: ViewStyle }) {
  const { mode, palette } = useTheme();

  if (mode === 'light') {
    // Rice paper: warm ivory + very soft top vignette. No SVG noise filter —
    // react-native-svg on web renders it too heavy and darkens the page.
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
        <Svg width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <RadialGradient id="paperVignette" cx="50%" cy="30%" r="90%">
              <Stop offset="0%" stopColor="#fffaef" stopOpacity="1" />
              <Stop offset="60%" stopColor={palette.canvas} stopOpacity="1" />
              <Stop offset="100%" stopColor="#efe0c4" stopOpacity="1" />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#paperVignette)" />
        </Svg>
      </View>
    );
  }

  // Dark: ink-wash — deep slate with soft radial washes (calligraphy paper feel)
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <RadialGradient id="inkWashTop" cx="20%" cy="10%" r="70%">
            <Stop offset="0%" stopColor="#2b3346" stopOpacity="0.9" />
            <Stop offset="100%" stopColor={palette.canvas} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="inkWashBot" cx="85%" cy="90%" r="80%">
            <Stop offset="0%" stopColor="#1a2030" stopOpacity="0.9" />
            <Stop offset="100%" stopColor={palette.canvas} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={palette.canvas} />
        <Rect width="100%" height="100%" fill="url(#inkWashTop)" />
        <Rect width="100%" height="100%" fill="url(#inkWashBot)" />
      </Svg>
    </View>
  );
}

// ────────────────────────────────────────────────────────────
// 雷紋 Meander (Greek key / Chinese thunder pattern) as a repeating tile
// Used as a decorative top/bottom band on cards, headers, dividers.
// ────────────────────────────────────────────────────────────

export function MeanderBand({
  height = 16,
  color,
  opacity = 0.65,
  style,
}: {
  height?: number;
  color?: string;
  opacity?: number;
  style?: ViewStyle;
}) {
  const { palette } = useTheme();
  const stroke = color ?? palette.brand;
  // Canonical Greek-key / 回字紋 unit — 24×12 pixel tile, drawn in screen units
  // so it ALWAYS tiles at 1:1 with the container width. No viewBox, no
  // preserveAspectRatio slicing — that was the alignment bug.
  const TILE = 24;
  const path =
    // Right-facing squared spiral, tucks into the next unit cleanly
    'M 0 10 H 24 M 3 10 V 3 H 21 V 10 M 6 10 V 6 H 18 V 10 M 9 10 V 9 H 15 V 10';
  return (
    <View style={[{ height, width: '100%', overflow: 'hidden' }, style]} pointerEvents="none">
      <Svg width="100%" height={height}>
        <Defs>
          <Pattern id="meander" x="0" y="0" width={TILE} height={height} patternUnits="userSpaceOnUse">
            <Path d={path} fill="none" stroke={stroke} strokeWidth={1} strokeLinejoin="miter" strokeLinecap="square" opacity={opacity} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height={height} fill="url(#meander)" />
      </Svg>
    </View>
  );
}

// ────────────────────────────────────────────────────────────
// 蓮花 Lotus mark — simple geometric lotus/petal glyph for the brand
// ────────────────────────────────────────────────────────────

export function LotusMark({ size = 40, color }: { size?: number; color?: string }) {
  const { palette } = useTheme();
  const c = color ?? palette.brand;
  // 8-petal lotus: 3 back layer (wider), 5 front layer, seed pod at base.
  // Each petal is a symmetric almond via cubic-Bezier.
  const petal = (rotate: number, scale: number, opacity: number) => (
    <Path
      key={`${rotate}-${scale}`}
      d="M 32 52 C 24 44 24 30 32 14 C 40 30 40 44 32 52 Z"
      fill={c}
      opacity={opacity}
      transform={`rotate(${rotate} 32 46) scale(${scale} ${scale}) translate(${(32 * (1 - scale)) / scale} ${(46 * (1 - scale)) / scale})`}
    />
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {/* Water line */}
      <Path d="M4 52 Q32 47 60 52" stroke={c} strokeWidth="1.2" fill="none" opacity="0.3" />
      {/* Back layer petals — wider spread, softer */}
      {petal(-55, 0.95, 0.45)}
      {petal(  0, 0.95, 0.5)}
      {petal( 55, 0.95, 0.45)}
      {/* Front layer petals */}
      {petal(-30, 0.85, 0.85)}
      {petal(  0, 0.9,  1)}
      {petal( 30, 0.85, 0.85)}
      {/* Center seed pod */}
      <Circle cx="32" cy="48" r="3.5" fill={c} />
      <Circle cx="32" cy="48" r="1.5" fill={palette.canvas} opacity="0.7" />
    </Svg>
  );
}

// ────────────────────────────────────────────────────────────
// InkBrushCircle — soft brush stroke medallion, used as avatar/icon backdrop
// Dark mode: shuimo wash; Light mode: vermillion seal-stamp feel
// ────────────────────────────────────────────────────────────

export function InkBrushCircle({ size = 44, color }: { size?: number; color?: string }) {
  const { palette, mode } = useTheme();
  const c = color ?? palette.brand;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <RadialGradient id="ink" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={c} stopOpacity={mode === 'dark' ? 0.4 : 0.18} />
          <Stop offset="70%" stopColor={c} stopOpacity={mode === 'dark' ? 0.25 : 0.12} />
          <Stop offset="100%" stopColor={c} stopOpacity="0" />
        </RadialGradient>
        <Filter id="brushEdge">
          <FeTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" />
          <FeColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.4 0" />
          <FeBlend in2="SourceGraphic" mode="multiply" />
        </Filter>
      </Defs>
      <Circle cx="32" cy="32" r="28" fill="url(#ink)" />
      <Circle cx="32" cy="32" r="26" fill="none" stroke={c} strokeWidth="1.2" opacity="0.5" filter="url(#brushEdge)" />
    </Svg>
  );
}

// ────────────────────────────────────────────────────────────
// SealStamp — 印章 for CTAs / titles. Vermillion square with rounded corners
// and Chinese-style seal edge (light shadow, hairline inset). Optional character.
// ────────────────────────────────────────────────────────────

export function SealStamp({
  size = 40,
  color,
  char,
}: {
  size?: number;
  color?: string;
  char?: string;
}) {
  const { palette, mode } = useTheme();
  const c = color ?? (mode === 'dark' ? palette.brand : '#8a2a1f');
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 40 40" style={StyleSheet.absoluteFill}>
        <Defs>
          <Filter id="sealTexture">
            <FeTurbulence type="fractalNoise" baseFrequency="1.8" numOctaves="2" seed="9" />
            <FeColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.4 0" />
            <FeBlend in2="SourceGraphic" mode="screen" />
          </Filter>
        </Defs>
        <Rect x="2" y="2" width="36" height="36" rx="4" fill={c} filter="url(#sealTexture)" />
        <Rect x="4" y="4" width="32" height="32" rx="3" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
      </Svg>
    </View>
  );
}
