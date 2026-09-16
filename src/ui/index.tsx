/**
 * Design-system primitives — Cal.com / Notion hybrid.
 * Uses tokens from @/theme/tokens via useTheme().palette.
 *
 * DO NOT introduce decorative color here; every color comes from Palette.
 * Every interactive element has focus ring (web) and ≥48px hit target.
 */
import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type TextInputProps,
  type TextProps,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { hit, radii, space, type, typeFor } from '@/theme/tokens';
import { MeanderBand as Meander, PaperBackdrop, LotusMark, InkBrushCircle, SealStamp } from './motifs';

// ────────────────────────────────────────────────────────────
// Layout primitives
// ────────────────────────────────────────────────────────────

export function Screen({ children, style, plain }: ViewProps & { plain?: boolean }) {
  const { palette } = useTheme();
  return (
    <View style={[{ flex: 1, backgroundColor: palette.canvas }, style]}>
      {!plain && <PaperBackdrop />}
      {children}
    </View>
  );
}

export function Column({ gap = space.x3, style, ...rest }: ViewProps & { gap?: number }) {
  return <View {...rest} style={[{ gap }, style]} />;
}

export function Cluster({ gap = space.x2, style, ...rest }: ViewProps & { gap?: number }) {
  return (
    <View
      {...rest}
      style={[{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap }, style]}
    />
  );
}

export function Divider() {
  const { palette } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: palette.hairline }} />;
}

// ────────────────────────────────────────────────────────────
// Text
// ────────────────────────────────────────────────────────────

type Variant = keyof typeof type;

export function T({
  v = 'body',
  muted,
  faint,
  color,
  style,
  ...rest
}: TextProps & { v?: Variant; muted?: boolean; faint?: boolean; color?: string }) {
  const { palette } = useTheme();
  const bp = useBreakpoint();
  const t = typeFor(bp)[v];
  const c = color ?? (faint ? palette.inkFaint : muted ? palette.inkMuted : palette.ink);
  return (
    <Text
      {...rest}
      style={[{ fontSize: t.size, fontWeight: t.weight, lineHeight: t.line, color: c }, style]}
    />
  );
}

// ────────────────────────────────────────────────────────────
// Card
// ────────────────────────────────────────────────────────────

export function Card({
  children,
  style,
  index = 0,
  padded = true,
  meander = false,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  /** Stagger index for mount animation. */
  index?: number;
  padded?: boolean;
  /** Show a 雷紋 meander band along the top edge (hero cards). */
  meander?: boolean;
}) {
  const { palette } = useTheme();
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 320,
      delay: index * 60,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, []);
  return (
    <Animated.View
      style={[
        {
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderWidth: 1,
          borderRadius: radii.lg,
          overflow: 'hidden',
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        },
        style,
      ]}
    >
      {meander && (
        <View style={{ height: 18, borderBottomWidth: 1, borderBottomColor: palette.hairline, overflow: 'hidden' }}>
          <Meander color={palette.brand} opacity={0.55} height={18} />
        </View>
      )}
      <View style={{ padding: padded ? space.x5 : 0 }}>{children}</View>
    </Animated.View>
  );
}

// ────────────────────────────────────────────────────────────
// Button — primary / secondary / ghost / danger, sm/md/lg
// ────────────────────────────────────────────────────────────

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type BtnSize = 'sm' | 'md' | 'lg' | 'xl';

// Desktop / mobile sizes — mobile bumps CTA height so thumbs land.
const btnHeightDesktop: Record<BtnSize, number> = { sm: 40, md: hit.min, lg: hit.large, xl: hit.huge };
const btnHeightMobile:  Record<BtnSize, number> = { sm: 44, md: 52,      lg: 60,        xl: 76 };
const btnFontDesktop:   Record<BtnSize, number> = { sm: 14, md: 16, lg: 17, xl: 20 };
const btnFontMobile:    Record<BtnSize, number> = { sm: 16, md: 18, lg: 19, xl: 22 };

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  busy,
  disabled,
  full,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: BtnVariant;
  size?: BtnSize;
  busy?: boolean;
  disabled?: boolean;
  full?: boolean;
  style?: ViewStyle;
}) {
  const { palette } = useTheme();
  const bp = useBreakpoint();
  const isMobile = bp !== 'desktop';
  const btnHeight = isMobile ? btnHeightMobile : btnHeightDesktop;
  const btnFont = isMobile ? btnFontMobile : btnFontDesktop;
  const isDisabled = disabled || busy;

  const bg =
    variant === 'primary' ? palette.brand
    : variant === 'danger' ? palette.danger
    : variant === 'secondary' ? palette.surfaceAlt
    : 'transparent';
  const border =
    variant === 'secondary' ? palette.hairline
    : variant === 'ghost' ? 'transparent'
    : 'transparent';
  const fg =
    variant === 'primary' || variant === 'danger' ? palette.onBrand
    : variant === 'secondary' ? palette.ink
    : palette.brand;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed, hovered, focused }: any) => [
        {
          height: btnHeight[size],
          borderRadius: radii.md,
          paddingHorizontal: space.x5,
          backgroundColor: bg,
          borderWidth: variant === 'secondary' ? 1 : 0,
          borderColor: border,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: isDisabled ? 0.5 : hovered ? 0.92 : pressed ? 0.85 : 1,
          alignSelf: full ? 'stretch' : 'flex-start',
          outlineWidth: focused ? 2 : 0,
          outlineColor: palette.focus,
          outlineStyle: 'solid',
          outlineOffset: 2,
        } as any,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={{ color: fg, fontSize: btnFont[size], fontWeight: '600' }}>{label}</Text>
      )}
    </Pressable>
  );
}

// ────────────────────────────────────────────────────────────
// Field (label + input + hint/error)
// ────────────────────────────────────────────────────────────

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  const { palette } = useTheme();
  return (
    <View style={{ gap: space.x1 }}>
      {label && <T v="label" muted>{label}</T>}
      {children}
      {error ? (
        <T v="caption" color={palette.danger}>{error}</T>
      ) : hint ? (
        <T v="caption" faint>{hint}</T>
      ) : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  const { palette } = useTheme();
  return (
    <TextInput
      placeholderTextColor={palette.inkMuted}
      {...props}
      style={[
        {
          minHeight: hit.min,
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderWidth: 1,
          borderRadius: radii.md,
          paddingHorizontal: space.x4,
          paddingVertical: space.x3,
          color: palette.ink,
          fontSize: type.body.size,
        },
        props.style,
      ]}
    />
  );
}

// ────────────────────────────────────────────────────────────
// Chip — pill w/ semantic dot. `tone` picks status color.
// ────────────────────────────────────────────────────────────

export type Tone = 'neutral' | 'brand' | 'success' | 'danger' | 'warning';

export function Chip({
  label,
  tone = 'neutral',
  active,
  onPress,
  dot = true,
}: {
  label: string;
  tone?: Tone;
  active?: boolean;
  onPress?: () => void;
  dot?: boolean;
}) {
  const { palette } = useTheme();
  const toneColor = {
    neutral: palette.inkMuted,
    brand: palette.brand,
    success: palette.success,
    danger: palette.danger,
    warning: palette.warning,
  }[tone];
  const bg = active
    ? tone === 'neutral' ? palette.brand : withAlpha(toneColor, 0.16)
    : palette.surfaceAlt;
  const fg = active
    ? tone === 'neutral' ? palette.onBrand : toneColor
    : palette.ink;

  const Wrap: any = onPress ? Pressable : View;
  return (
    <Wrap
      onPress={onPress}
      style={({ focused }: any) => ({
        minHeight: 36,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: radii.pill,
        paddingHorizontal: space.x3,
        paddingVertical: 6,
        backgroundColor: bg,
        borderWidth: active ? 0 : 1,
        borderColor: palette.hairline,
        outlineWidth: focused ? 2 : 0,
        outlineColor: palette.focus,
      })}
    >
      {dot && tone !== 'neutral' && (
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: toneColor }} />
      )}
      <Text style={{ color: fg, fontSize: type.label.size, fontWeight: active ? '600' : '500' }}>
        {label}
      </Text>
    </Wrap>
  );
}

function withAlpha(hex: string, a: number): string {
  // supports #rgb, #rrggbb, or already rgba() — if not hex, return as-is
  if (!hex.startsWith('#')) return hex;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// ────────────────────────────────────────────────────────────
// Row (list item)
// ────────────────────────────────────────────────────────────

export function Row({
  children,
  onPress,
  style,
  last,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  last?: boolean;
}) {
  const { palette } = useTheme();
  const Wrap: any = onPress ? Pressable : View;
  return (
    <Wrap
      onPress={onPress}
      style={({ hovered, pressed, focused }: any) => [
        {
          minHeight: hit.min,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.x3,
          paddingHorizontal: space.x4,
          paddingVertical: space.x3,
          borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: palette.hairline,
          backgroundColor: onPress && hovered ? palette.surfaceAlt : 'transparent',
          opacity: pressed ? 0.85 : 1,
          outlineWidth: focused ? 2 : 0,
          outlineColor: palette.focus,
          outlineOffset: -2,
        },
        style,
      ]}
    >
      {children}
    </Wrap>
  );
}

// ────────────────────────────────────────────────────────────
// Skeleton — shimmer using opacity loop (respects reduce-motion? kept subtle)
// ────────────────────────────────────────────────────────────

export function Skeleton({ w = '100%', h = 16, r = 6 }: { w?: number | string; h?: number; r?: number }) {
  const { palette } = useTheme();
  const anim = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 0.7, duration: 700, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Animated.View
      style={{
        width: w as any,
        height: h,
        borderRadius: r,
        backgroundColor: palette.surfaceAlt,
        opacity: anim,
      }}
    />
  );
}

// ────────────────────────────────────────────────────────────
// StatusChip — pre-baked semantic pills for 出席/缺席/請假
// ────────────────────────────────────────────────────────────

export type AttendanceStatus = 'present' | 'absent' | 'excused' | 'unmarked';

export function StatusChip({ status }: { status: AttendanceStatus }) {
  if (status === 'present') return <Chip label="出席" tone="success" active />;
  if (status === 'absent') return <Chip label="缺席" tone="danger" active />;
  if (status === 'excused') return <Chip label="請假" tone="warning" active />;
  return <Chip label="未點" tone="neutral" />;
}

// ────────────────────────────────────────────────────────────
// Banner (errors, info) — hairline top-of-content bar
// ────────────────────────────────────────────────────────────

export function Banner({
  tone = 'danger',
  message,
  actionLabel,
  onAction,
}: {
  tone?: 'danger' | 'warning' | 'success' | 'brand';
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { palette } = useTheme();
  const c = tone === 'danger' ? palette.danger
    : tone === 'warning' ? palette.warning
    : tone === 'success' ? palette.success
    : palette.brand;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.x3,
        paddingHorizontal: space.x4,
        paddingVertical: space.x3,
        borderLeftWidth: 3,
        borderLeftColor: c,
        backgroundColor: withAlpha(c as string, 0.08),
        borderRadius: radii.md,
      }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} />
      <Text style={{ flex: 1, color: palette.ink, fontSize: type.body.size }}>{message}</Text>
      {actionLabel && (
        <Pressable onPress={onAction} style={{ paddingHorizontal: space.x3, paddingVertical: 6 }}>
          <Text style={{ color: c, fontWeight: '600' }}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

// ────────────────────────────────────────────────────────────
// Segmented control — attendance tri-state
// ────────────────────────────────────────────────────────────

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T | null;
  options: { value: T; label: string; tone?: Tone }[];
  onChange: (v: T) => void;
}) {
  const { palette } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: palette.surfaceAlt,
        borderRadius: radii.md,
        padding: 4,
        gap: 4,
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        const tone = o.tone ?? 'neutral';
        const toneColor = {
          neutral: palette.brand,
          brand: palette.brand,
          success: palette.success,
          danger: palette.danger,
          warning: palette.warning,
        }[tone];
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={({ hovered }: any) => ({
              flex: 1,
              minHeight: 40,
              borderRadius: radii.sm,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: active ? toneColor : hovered ? palette.hairline : 'transparent',
            })}
          >
            <Text
              style={{
                color: active ? palette.onBrand : palette.ink,
                fontSize: type.body.size,
                fontWeight: active ? '700' : '500',
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ────────────────────────────────────────────────────────────
// Loading fallback (kept for router)
// ────────────────────────────────────────────────────────────

export function Loading() {
  const { palette } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator size="large" color={palette.brand} />
    </View>
  );
}

export { space, radii, type as typography, hit };
export { MeanderBand, PaperBackdrop, LotusMark, InkBrushCircle, SealStamp } from './motifs';
