import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { radii } from '@/theme';

/** Card that fades + rises into place on mount (staggered via `index`). */
export function Card({ title, children, style, index = 0 }: {
  title?: string;
  children: React.ReactNode;
  style?: ViewStyle;
  index?: number;
}) {
  const { theme } = useTheme();
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 500,
      delay: index * 90,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, []);

  return (
    <Animated.View
      style={[
        s.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          shadowColor: theme.shadow,
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
        },
        style,
      ]}
    >
      {title != null && (
        <View style={s.cardHeader}>
          <View style={[s.cardAccent, { backgroundColor: theme.accent }]} />
          <Text style={[s.cardTitle, { color: theme.text }]}>{title}</Text>
        </View>
      )}
      {children}
    </Animated.View>
  );
}

export function Button({ label, onPress, variant = 'primary', busy, disabled }: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'danger' | 'ghost';
  busy?: boolean;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  const bg = variant === 'primary' ? theme.accent : variant === 'danger' ? theme.danger : 'transparent';
  const fg = variant === 'ghost' ? theme.accent : theme.onAccent;
  return (
    <TouchableOpacity
      style={[s.button, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }]}
      onPress={onPress}
      disabled={disabled || busy}
      activeOpacity={0.8}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.buttonText, { color: fg }]}>{label}</Text>}
    </TouchableOpacity>
  );
}

/** Theme-aware text input, with optional label and password visibility toggle. */
export function Input({ label, ...props }: TextInputProps & { label?: string }) {
  const { theme } = useTheme();
  const [hidden, setHidden] = React.useState(true);
  const isPassword = props.secureTextEntry === true;

  const input = (
    <TextInput
      placeholderTextColor={theme.textFaint}
      {...props}
      secureTextEntry={isPassword ? hidden : false}
      style={[
        s.input,
        { backgroundColor: theme.surfaceAlt, borderColor: theme.border, color: theme.text },
        isPassword && { paddingRight: 46 },
        props.style,
      ]}
    />
  );

  const field = isPassword ? (
    <View>
      {input}
      <TouchableOpacity
        onPress={() => setHidden((h) => !h)}
        style={{ position: 'absolute', right: 4, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 10 }}
        accessibilityLabel={hidden ? '顯示密碼' : '隱藏密碼'}
      >
        <Text style={{ color: theme.textMuted, fontSize: 15 }}>{hidden ? '顯示' : '隱藏'}</Text>
      </TouchableOpacity>
    </View>
  ) : input;

  if (!label) return field;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, color: theme.textMuted, fontWeight: '500' }}>{label}</Text>
      {field}
    </View>
  );
}

/** Selectable pill (class chips, status buttons). */
export function Chip({ label, active, onPress, activeColor }: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  activeColor?: string;
}) {
  const { theme } = useTheme();
  const bg = active ? (activeColor ?? theme.accent) : theme.surfaceAlt;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={[s.chip, { backgroundColor: bg, borderColor: active ? (activeColor ?? theme.accent) : theme.border }]}
    >
      <Text style={{ color: active ? theme.onAccent : theme.textMuted, fontSize: 14, fontWeight: active ? '600' : '400' }}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

/** Standard list row with a bottom hairline. */
export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { theme } = useTheme();
  return <View style={[s.listRow, { borderBottomColor: theme.border }, style]}>{children}</View>;
}

export function Empty({ text }: { text: string }) {
  const { theme } = useTheme();
  return <Text style={{ color: theme.textFaint, fontStyle: 'italic', paddingVertical: 4 }}>{text}</Text>;
}

export function Loading() {
  const { theme } = useTheme();
  return (
    <View style={s.center}>
      <ActivityIndicator size="large" color={theme.accent} />
    </View>
  );
}

export const s = StyleSheet.create({
  screen: {
    padding: 16,
    gap: 14,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 32,
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 18,
    gap: 10,
    shadowOpacity: 1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  cardAccent: { width: 4, height: 16, borderRadius: 2 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  button: {
    borderRadius: radii.sm,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 11,   // ≥44px touch target incl. font height
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

// Back-compat alias for screens still importing `ui`
export const ui = s;
