import Icon from '@expo/vector-icons/MaterialIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pace } from '@/constants/pace';
import { useRunMode } from '@/context/mode-context';

type Props<T extends string | number> = {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
};

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  compact,
}: Props<T>) {
  const { theme, colors } = useRunMode();
  return (
    <View style={[styles.track, compact && styles.compact, { backgroundColor: colors.surface }]}>
      {options.map(([key, label]) => {
        const selected = value === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(key)}
            style={({ pressed }) => [
              styles.button,
              compact && { minHeight: 40 },
              selected && { backgroundColor: compact ? colors.white : theme.primary },
              pressed && styles.pressed,
            ]}
          >
            {(key === 'pace_partner' || key === 'running_date') && (
              <Icon
                name={key === 'pace_partner' ? 'directions-run' : 'local-cafe'}
                size={18}
                color={selected ? 'white' : colors.secondary}
              />
            )}
            <Text
              style={[
                styles.label,
                { color: colors.secondary },
                compact && styles.small,
                selected && { color: compact ? colors.ink : pace.white },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', backgroundColor: pace.white, borderRadius: 28, padding: 4 },
  compact: { backgroundColor: '#E3E6F1', padding: 2 },
  button: {
    flexDirection: 'row',
    gap: 4,
    flex: 1,
    minHeight: 44,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  pressed: { opacity: 0.75 },
  label: {
    flexShrink: 1,
    fontFamily: 'Outfit_600SemiBold',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: pace.secondary,
  },
  small: { fontSize: 12 },
});
