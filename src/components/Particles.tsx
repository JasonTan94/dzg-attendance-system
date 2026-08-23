import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

/**
 * Floating white star-dust particles (from the flower design spec):
 * slow drift, random size 0.5–2px-ish, opacity 0.2–0.8, wrap-around feel
 * approximated with looping drift + fade animations.
 */
function Particle({ w, h, index }: { w: number; h: number; index: number }) {
  const x = useRef(Math.random() * w).current;
  const y = useRef(Math.random() * h).current;
  const size = useRef(Math.random() * 3 + 1.5).current;
  const baseOpacity = useRef(Math.random() * 0.5 + 0.2).current;
  const drift = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(baseOpacity)).current;

  useEffect(() => {
    const duration = 6000 + Math.random() * 8000;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const twinkle = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: baseOpacity * 0.3, duration: duration / 2, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: baseOpacity, duration: duration / 2, useNativeDriver: true }),
      ]),
    );
    const t = setTimeout(() => { loop.start(); twinkle.start(); }, index * 180);
    return () => { clearTimeout(t); loop.stop(); twinkle.stop(); };
  }, []);

  const translateX = drift.interpolate({ inputRange: [0, 1], outputRange: [0, (Math.random() - 0.5) * 60] });
  const translateY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, (Math.random() - 0.5) * 80] });

  return (
    <Animated.View
      style={[
        styles.dot,
        {
          left: x, top: y, width: size, height: size, borderRadius: size / 2,
          opacity, transform: [{ translateX }, { translateY }],
        },
      ]}
    />
  );
}

export function Particles({ count = 18 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: count }, (_, i) => (
        <Particle key={i} w={width} h={height} index={i} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', backgroundColor: '#ffffff' },
});
