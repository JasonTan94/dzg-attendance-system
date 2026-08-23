import { Text, View } from 'react-native';
import Svg, { Circle, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/hooks/useTheme';

/** Vertical bar chart — attendance % per session. Pure SVG: web/iOS/Android. */
export function BarChart({ data, height = 140 }: {
  data: { label: string; value: number; color?: string }[];
  height?: number;
}) {
  const { theme } = useTheme();
  if (!data.length) return null;
  const barW = 26;
  const gap = 14;
  const chartH = height - 34;
  const width = data.length * (barW + gap) + gap;

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={width} height={height}>
        {data.map((d, i) => {
          const h = Math.max(2, (d.value / 100) * chartH);
          const x = gap + i * (barW + gap);
          return (
            <View key={i}>
              <Rect
                x={x} y={chartH - h} width={barW} height={h} rx={5}
                fill={d.color ?? theme.accent}
                opacity={0.9}
              />
              <SvgText
                x={x + barW / 2} y={chartH - h - 5}
                fontSize={10} fill={theme.textMuted} textAnchor="middle"
              >
                {`${Math.round(d.value)}%`}
              </SvgText>
              <SvgText
                x={x + barW / 2} y={height - 16}
                fontSize={9} fill={theme.textFaint} textAnchor="middle"
              >
                {d.label.slice(5)}
              </SvgText>
            </View>
          );
        })}
      </Svg>
    </View>
  );
}

/** Donut showing a single rate (0-100) with a center label. */
export function RateDonut({ value, size = 92, label }: {
  value: number;
  size?: number;
  label?: string;
}) {
  const { theme } = useTheme();
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const color = pct >= 80 ? theme.success : pct >= 50 ? theme.warning : theme.danger;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.surfaceAlt} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2} cy={size / 2} r={r}
          stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={`${(pct / 100) * c} ${c}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={{ fontSize: 18, fontWeight: '700', color: theme.text }}>{Math.round(pct)}%</Text>
      {label && <Text style={{ fontSize: 10, color: theme.textMuted }}>{label}</Text>}
    </View>
  );
}

/** Horizontal mini legend of counts (出席/缺席/請假/未點). */
export function StatusLegend({ counts }: { counts: { label: string; value: number; color: string }[] }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
      {counts.map((c) => (
        <View key={c.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
          <Text style={{ fontSize: 13, color: theme.textMuted }}>
            {c.label} <Text style={{ fontWeight: '700', color: theme.text }}>{c.value}</Text>
          </Text>
        </View>
      ))}
    </View>
  );
}
