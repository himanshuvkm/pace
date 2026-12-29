import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { apiClient } from '@/api/client';
import { clockTime } from '@/components/runner-card';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  TextInput,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
const vibes = [
  'Easy miles',
  'Training',
  'Social',
  'Coffee after',
  'Travel',
  'Photography',
  'Trail runs',
  'Breakfast',
  'Cycling',
];

export default function OnboardingScreen() {
  const { user, completeOnboarding } = useAuth();
  const [step, setStep] = useState(0);
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset>();
  const [level, setLevel] = useState('Regular');
  const [goal, setGoal] = useState('Stay active');
  async function choosePhoto() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.75,
        base64: true,
      });
      if (!result.canceled) setPhoto(result.assets[0]);
    } catch {
      setError('Could not select a photo. Try again.');
    }
  }
  const [mode, setMode] = useState<OnboardingParams['mode_preference']>('both');
  const [pace, setPace] = useState(5.5);
  const [distance, setDistance] = useState(5);
  const [time, setTime] = useState<OnboardingParams['preferred_time_slot']>('morning');
  const [selectedVibes, setSelectedVibes] = useState<string[]>(['Easy miles', 'Social']);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function finish() {
    setError('');
    if (step === 0 && (!Number.isInteger(Number(age)) || Number(age) < 18 || Number(age) > 120))
      return setError('Enter your age. PACE is for adults aged 18 and older.');
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    setLoading(true);
    try {
      if (photo?.base64)
        await apiClient('/api/users/avatar', {
          method: 'POST',
          body: JSON.stringify({
            image_base64: photo.base64,
            mime_type: photo.mimeType || 'image/jpeg',
          }),
        });
      await completeOnboarding({
        age: Number(age),
        gender,
        mode_preference: mode,
        pace_min_per_km: pace,
        preferred_distance_km: distance,
        preferred_time_slot: time,
        running_vibe: [level, goal, ...selectedVibes.slice(0, 8)],
      });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not save your profile. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.eyebrow}>PACE / {step + 1} OF 4</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginVertical: 14 }}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 5,
                borderRadius: 4,
                backgroundColor: i <= step ? authColors.accent : authColors.border,
              }}
            />
          ))}
        </View>
        <Text style={styles.title}>
          {
            [
              'Hi, ' + (user?.name.split(' ')[0] || 'runner') + '.',
              'Find your rhythm',
              'What drives you?',
              'Choose your mode',
            ][step]
          }
        </Text>
        <Text style={styles.subtitle}>
          {
            [
              'Introduce yourself to nearby runners.',
              'Pick a pace you could hold while chatting.',
              'Share what makes a run worth waking up for.',
              'Switch between modes any time in Discover.',
            ][step]
          }
        </Text>
        {step === 0 && (
          <>
            <Section title="Profile photo">
              <Pressable onPress={choosePhoto} style={{ minHeight: 44, justifyContent: 'center' }}>
                {photo && (
                  <Image source={photo.uri} style={{ width: 84, height: 84, borderRadius: 42 }} />
                )}
                <Text style={styles.chipTextSelected}>{photo ? 'Change photo' : 'Add a photo'}</Text>
              </Pressable>
            </Section>
            <Section title="Age">
              <TextInput
                style={styles.choice}
                placeholder="18+"
                keyboardType="number-pad"
                maxLength={3}
                value={age}
                onChangeText={setAge}
              />
            </Section>
            <Section title="Gender">
              <Chips
                values={['Woman', 'Man', 'Nonbinary', 'Prefer not to say']}
                selected={gender}
                onSelect={setGender}
              />
            </Section>
          </>
        )}
        {step === 1 && (
          <>
            <Section title="Experience">
              <Chips
                values={['Beginner', 'Regular', 'Experienced']}
                selected={level}
                onSelect={setLevel}
              />
            </Section>
            <Section title="Your comfortable pace">
              <Chips
                values={paces.map((value) => clockTime(value * 60) + ' /km')}
                selected={clockTime(pace * 60) + ' /km'}
                onSelect={(value) =>
                  setPace(paces.find((p) => clockTime(p * 60) + ' /km' === value) ?? 5.5)
                }
              />
            </Section>

            <Section title="Usual distance">
              <Chips
                values={distances.map((value) => `${value} km`)}
                selected={`${distance} km`}
                onSelect={(value) => setDistance(Number(value.split(' ')[0]))}
              />
            </Section>

            <Section title="Best time to run">
              <Chips
                values={times}
                selected={time}
                onSelect={(value) => setTime(value as OnboardingParams['preferred_time_slot'])}
              />
            </Section>
          </>
        )}
        {step === 2 && (
          <>
            <Section title="Goal">
              <Chips
                values={['Stay active', 'Meet people', 'Race training', 'Get faster']}
                selected={goal}
                onSelect={setGoal}
              />
            </Section>
            <Section title="Your kind of run">
              <View style={styles.chips}>
                {vibes.map((vibe) => {
                  const selected = selectedVibes.includes(vibe);
                  return (
                    <Pressable
                      key={vibe}
                      onPress={() =>
                        setSelectedVibes((current) =>
                          selected ? current.filter((value) => value !== vibe) : [...current, vibe],
                        )
                      }
                      style={[styles.chip, selected && styles.chipSelected]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{vibe}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Section>
          </>
        )}
        {step === 3 && (
          <>
            <Section title="What are you looking for?">
              <View style={styles.modeList}>
                {modes.map((item) => (
                  <Choice
                    key={item.value}
                    label={item.title}
                    detail={item.detail}
                    selected={mode === item.value}
                    onPress={() => setMode(item.value)}
                  />
                ))}
              </View>
            </Section>

            <Section title="Nearby discovery">
              <Text style={styles.subtitle}>
                Use your location to find runners nearby. Others see your approximate area. You can also
                move the map pin.
              </Text>
              <Pressable
                style={{ minHeight: 44 }}
                onPress={async () => {
                  try {
                    const permission = await Location.requestForegroundPermissionsAsync();
                    setError(
                      permission.granted
                        ? 'Location access enabled'
                        : 'You can select an area manually.',
                    );
                  } catch {
                    setError('Location unavailable. Choose an area on the map.');
                  }
                }}
              >
                <Text style={styles.chipTextSelected}>Allow location access</Text>
              </Pressable>
            </Section>
          </>
        )}
        {step > 0 && (
          <Pressable
            disabled={loading}
            onPress={() => {
              setError('');
              setStep(step - 1);
            }}
            style={{ minHeight: 44 }}
          >
            <Text style={styles.chipText}>← Back</Text>
          </Pressable>
        )}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={finish}
          style={({ pressed }) => [styles.submit, pressed && styles.pressed, loading && styles.disabled]}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitText}>{step === 3 ? 'Discover runners' : 'Continue'}</Text>
          )}
        </Pressable>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Section({ title, children }: React.PropsWithChildren<{ title: string }>) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Choice({
  label,
  detail,
  selected,
  onPress,
}: {
  label: string;
  detail: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}>
      <View style={styles.choiceCopy}>
        <Text style={styles.choiceTitle}>{label}</Text>
        <Text style={styles.choiceDetail}>{detail}</Text>
      </View>
      <View style={[styles.radio, selected && styles.radioSelected]} />
    </Pressable>
  );
}

function Chips({
  values,
  selected,
  onSelect,
}: {
  values: string[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <View style={styles.chips}>
      {values.map((value) => (
        <Pressable
          key={value}
          onPress={() => onSelect(value)}
          style={[styles.chip, selected === value && styles.chipSelected]}
        >
          <Text style={[styles.chipText, selected === value && styles.chipTextSelected]}>{value}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: authColors.background },
  content: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  eyebrow: { color: authColors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  title: {
    color: authColors.text,
    fontSize: 34,
    letterSpacing: -1,
    lineHeight: 40,
    fontFamily: 'Chivo_700Bold',
    marginTop: 10,
  },
  subtitle: { color: authColors.muted, fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 24 },
  section: {
    borderRadius: 16,
    backgroundColor: authColors.surface,
    borderWidth: 1,
    borderColor: authColors.border,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: { color: authColors.text, fontSize: 15, fontWeight: '700', marginBottom: 13 },
  modeList: { gap: 8 },
  choice: {
    minHeight: 64,
    borderWidth: 1,
    borderColor: authColors.border,
    borderRadius: Radius.button,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  choiceSelected: { borderColor: authColors.accent, backgroundColor: '#FBE5DE' },
  choiceCopy: { flex: 1 },
  choiceTitle: { color: authColors.text, fontWeight: '700', fontSize: 14 },
  choiceDetail: { color: authColors.muted, marginTop: 3, fontSize: 13 },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: '#A1A1AA' },
  radioSelected: { borderWidth: 6, borderColor: authColors.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: authColors.border,
    paddingHorizontal: 12,
    paddingVertical: 13,
  },
  chipSelected: { borderColor: authColors.accent, backgroundColor: '#FBE5DE' },
  chipText: { color: authColors.muted, fontSize: 13, fontWeight: '600' },
  chipTextSelected: { color: authColors.accent },
  error: { color: authColors.danger, marginVertical: 10 },
  submit: {
    minHeight: 54,
    borderRadius: Radius.button,
    backgroundColor: authColors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 3,
  },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
});
