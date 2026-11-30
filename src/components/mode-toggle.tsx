import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Radius } from '@/constants/theme';
import { useRunMode } from '@/context/mode-context';

export function ModeToggle() {
  const { mode, setMode } = useRunMode();

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        onPress={() => setMode('pace_partner')}
        style={[
          styles.pill,
          mode === 'pace_partner' && styles.paceActive,
        ]}>
        <Text
          style={[
            styles.pillText,
            mode === 'pace_partner' ? styles.paceActiveText : styles.inactiveText,
          ]}>
          ⚡ Pace Partner
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => setMode('running_date')}
        style={[
          styles.pill,
          mode === 'running_date' && styles.dateActive,
        ]}>
        <Text
          style={[
            styles.pillText,
            mode === 'running_date' ? styles.dateActiveText : styles.inactiveText,
          ]}>
          ❤️ Running Date
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    width: '100%',
    backgroundColor: '#F1F5F9',
    borderRadius: Radius.control,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 10,
    marginBottom: 6,
  },
  pill: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paceActive: {
    backgroundColor: '#10B981',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  dateActive: {
    backgroundColor: '#F43F5E',
    shadowColor: '#F43F5E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  paceActiveText: {
    color: '#FFFFFF',
  },
  dateActiveText: {
    color: '#FFFFFF',
  },
  inactiveText: {
    color: '#64748B',
  },
});
