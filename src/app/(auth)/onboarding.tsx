import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth-shell';
import { Radius } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import type { OnboardingParams } from '@/types/auth';

const modes: { value: OnboardingParams['mode_preference']; title: string; detail: string }[] = [
  { value: 'pace_partner', title: 'Pace partner', detail: 'Find a training buddy' },
  { value: 'running_date', title: 'Running date', detail: 'Meet someone new' },
  { value: 'both', title: 'Both', detail: 'Keep every option open' },
];
const paces = [4.5, 5, 5.5, 6, 6.5];
const distances = [3, 5, 7.5, 10, 15];
const times: OnboardingParams['preferred_time_slot'][] = ['morning', 'evening', 'flexible'];
const vibes = ['Easy miles', 'Training', 'Social', 'Coffee after'];

export default function OnboardingScreen() {
  const { user, completeOnboarding } = useAuth();
  const [mode, setMode] = useState<OnboardingParams['mode_preference']>('both');
  const [pace, setPace] = useState(5.5);
  const [distance, setDistance] = useState(5);
  const [time, setTime] = useState<OnboardingParams['preferred_time_slot']>('morning');
  const [selectedVibes, setSelectedVibes] = useState<string[]>(['Easy miles', 'Social']);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function finish() {
    setError('');
    setLoading(true);
    try {
      await completeOnboarding({
        mode_preference: mode,
        pace_min_per_km: pace,
        preferred_distance_km: distance,
        preferred_time_slot: time,
        running_vibe: selectedVibes,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your profile. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>ONE QUICK STEP</Text>
      <Text style={styles.title}>Set your running rhythm</Text>
      <Text style={styles.subtitle}>Welcome, {user?.name?.split(' ')[0] ?? 'runner'}. You can change these preferences later.</Text>

      <Section title="What are you looking for?">
        <View style={styles.modeList}>
          {modes.map((item) => <Choice key={item.value} label={item.title} detail={item.detail} selected={mode === item.value} onPress={() => setMode(item.value)} />)}
        </View>
      </Section>

      <Section title="Your comfortable pace">
        <Chips values={paces.map((value) => `${value.toFixed(1)} min/km`)} selected={`${pace.toFixed(1)} min/km`} onSelect={(value) => setPace(Number(value.split(' ')[0]))} />
      </Section>

      <Section title="Usual distance">
        <Chips values={distances.map((value) => `${value} km`)} selected={`${distance} km`} onSelect={(value) => setDistance(Number(value.split(' ')[0]))} />
      </Section>

      <Section title="Best time to run">
        <Chips values={times} selected={time} onSelect={(value) => setTime(value as OnboardingParams['preferred_time_slot'])} />
      </Section>

      <Section title="Your kind of run">
        <View style={styles.chips}>
          {vibes.map((vibe) => {
            const selected = selectedVibes.includes(vibe);
            return <Pressable key={vibe} onPress={() => setSelectedVibes((current) => selected ? current.filter((value) => value !== vibe) : [...current, vibe])} style={[styles.chip, selected && styles.chipSelected]}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{vibe}</Text></Pressable>;
          })}
        </View>
      </Section>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={loading} onPress={finish} style={({ pressed }) => [styles.submit, pressed && styles.pressed, loading && styles.disabled]}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Save and continue</Text>}
      </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: React.PropsWithChildren<{ title: string }>) {
  return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text>{children}</View>;
}

function Choice({ label, detail, selected, onPress }: { label: string; detail: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><View style={styles.choiceCopy}><Text style={styles.choiceTitle}>{label}</Text><Text style={styles.choiceDetail}>{detail}</Text></View><View style={[styles.radio, selected && styles.radioSelected]} /></Pressable>;
}

function Chips({ values, selected, onSelect }: { values: string[]; selected: string; onSelect: (value: string) => void }) {
  return <View style={styles.chips}>{values.map((value) => <Pressable key={value} onPress={() => onSelect(value)} style={[styles.chip, selected === value && styles.chipSelected]}><Text style={[styles.chipText, selected === value && styles.chipTextSelected]}>{value}</Text></Pressable>)}</View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: authColors.background },
  content: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40, width: '100%', maxWidth: 600, alignSelf: 'center' },
  eyebrow: { color: authColors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  title: { color: authColors.text, fontSize: 29, lineHeight: 36, fontWeight: '800', marginTop: 10 },
  subtitle: { color: authColors.muted, fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 24 },
  section: { borderRadius: 16, backgroundColor: authColors.surface, borderWidth: 1, borderColor: authColors.border, padding: 16, marginBottom: 14 },
  sectionTitle: { color: authColors.text, fontSize: 15, fontWeight: '700', marginBottom: 13 },
  modeList: { gap: 8 },
  choice: { minHeight: 64, borderWidth: 1, borderColor: authColors.border, borderRadius: Radius.button, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center' },
  choiceSelected: { borderColor: authColors.accent, backgroundColor: '#F4F2FF' },
  choiceCopy: { flex: 1 },
  choiceTitle: { color: authColors.text, fontWeight: '700', fontSize: 14 },
  choiceDetail: { color: authColors.muted, marginTop: 3, fontSize: 13 },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: '#A1A1AA' },
  radioSelected: { borderWidth: 6, borderColor: authColors.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: Radius.button, borderWidth: 1, borderColor: authColors.border, paddingHorizontal: 12, paddingVertical: 9 },
  chipSelected: { borderColor: authColors.accent, backgroundColor: '#F4F2FF' },
  chipText: { color: authColors.muted, fontSize: 13, fontWeight: '600' },
  chipTextSelected: { color: authColors.accent },
  error: { color: authColors.danger, marginVertical: 10 },
  submit: { minHeight: 54, borderRadius: Radius.button, backgroundColor: authColors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
});
