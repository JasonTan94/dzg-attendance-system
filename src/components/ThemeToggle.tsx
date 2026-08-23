import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

export function ThemeToggle({ style }: { style?: object }) {
  const { theme, toggle } = useTheme();
  return (
    <TouchableOpacity
      onPress={toggle}
      style={[{ padding: 8, borderRadius: 20 }, style]}
      accessibilityLabel={theme.mode === 'dark' ? '切換淺色模式' : '切換深色模式'}
    >
      <Ionicons
        name={theme.mode === 'dark' ? 'sunny-outline' : 'moon-outline'}
        size={22}
        color={theme.textMuted}
      />
    </TouchableOpacity>
  );
}
