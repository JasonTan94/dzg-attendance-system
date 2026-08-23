import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Particles } from '@/components/Particles';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Input } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { radii } from '@/theme';

export default function Login() {
  const { signInWithIc } = useAuth();
  const { theme } = useTheme();
  const [ic, setIc] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Entrance: emblem breathes in, then title, then card.
  const emblemAnim = useRef(new Animated.Value(0)).current;
  const titleAnim = useRef(new Animated.Value(0)).current;
  const cardAnim = useRef(new Animated.Value(0)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.stagger(160, [
      Animated.spring(emblemAnim, { toValue: 1, friction: 7, tension: 40, useNativeDriver: true }),
      Animated.timing(titleAnim, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(cardAnim, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    ).start();
  }, []);

  const rise = (v: Animated.Value, from = 22) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }],
  });

  const onSubmit = async () => {
    setError(null);
    setBusy(true);
    const { error: err } = await signInWithIc(ic.trim(), password);
    setBusy(false);
    if (err) setError(err);
  };

  const dark = theme.mode === 'dark';

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      <LinearGradient colors={theme.bgGradient} style={StyleSheet.absoluteFill} />
      {dark && <Particles count={16} />}
      <ThemeToggle style={styles.toggle} />

      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Emblem */}
        <Animated.View
          style={[
            styles.emblemWrap,
            { opacity: emblemAnim, transform: [{ scale: emblemAnim }] },
          ]}
        >
          <Animated.View
            style={[
              styles.emblemGlow,
              {
                backgroundColor: theme.accent,
                opacity: glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.10, 0.22] }),
                transform: [{ scale: glowAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }],
              },
            ]}
          />
          <View style={[styles.emblem, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
            <Ionicons name="flower-outline" size={40} color={theme.accent} />
          </View>
        </Animated.View>

        {/* Title */}
        <Animated.View style={[styles.titleBlock, rise(titleAnim)]}>
          <Text style={[styles.kicker, { color: theme.textMuted }]}>入則孝 · 出則悌 · 謹而信 · 汎愛眾</Text>
          <Text style={[styles.title, { color: theme.text }]}>弟子規家親共修班</Text>
        </Animated.View>

        {/* Login card */}
        <Animated.View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border, shadowColor: theme.shadow },
            rise(cardAnim, 32),
          ]}
        >
          <Input
            label="身份證號碼 (IC)"
            placeholder="例：981226075111"
            autoCapitalize="none"
            autoCorrect={false}
            value={ic}
            onChangeText={setIc}
          />
          <Input
            label="密碼"
            placeholder="首次登入：IC 後 6 位"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={onSubmit}
          />

          {error && <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}

          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.accent }]}
            onPress={onSubmit}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy
              ? <ActivityIndicator color={theme.onAccent} />
              : <Text style={[styles.buttonText, { color: theme.onAccent }]}>登入</Text>}
          </TouchableOpacity>

          <Link
            href="/(auth)/register"
            style={[styles.link, { color: theme.accent, paddingVertical: 12 }]}
          >
            新學員報名 →
          </Link>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  toggle: { position: 'absolute', top: 18, right: 18, zIndex: 10 },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 22,
  },
  emblemWrap: { alignItems: 'center', justifyContent: 'center' },
  emblemGlow: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
  },
  emblem: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: { alignItems: 'center', gap: 8 },
  kicker: { fontSize: 13, letterSpacing: 3 },
  title: { fontSize: 30, fontWeight: '700', letterSpacing: 1, textAlign: 'center' },
  card: {
    width: '100%',
    maxWidth: 380,
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: 22,
    gap: 12,
    shadowOpacity: 1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  error: { textAlign: 'center' },
  button: {
    borderRadius: radii.sm,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 2,
  },
  buttonText: { fontSize: 16, fontWeight: '600' },
  link: { textAlign: 'center', marginTop: 8, fontSize: 14 },
});
