import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
} from 'react-native';
import { Runner } from '@/types/runner';
import { useRunMode } from '@/context/mode-context';
import { apiClient } from '@/api/client';

interface SendInviteModalProps {
  visible: boolean;
  runner: Runner | null;
  initialMeetingSpot?: string;
  initialDistanceKm?: number;
  onClose: () => void;
  onSuccess: () => void;
}

const PRESET_DATES = ['Tomorrow Morning', 'This Saturday', 'This Sunday', 'Next Monday'];
const PRESET_TIMES = ['06:00 AM', '06:30 AM', '07:00 AM', '07:30 AM', '06:00 PM'];
const PRESET_SPOTS = [
  { name: 'Gate 2, Nehru Park', lat: 28.598, lng: 77.198 },
  { name: 'Main Gate 1, Lodhi Gardens', lat: 28.593, lng: 77.218 },
  { name: 'India Gate Canopy', lat: 28.612, lng: 77.229 },
  { name: 'Siri Fort Sports Entrance', lat: 28.552, lng: 77.221 },
];
const PRESET_POST_RUN = [
  'Artisan espresso at Blue Tokai',
  'Cold-pressed green juice',
  'Post-run breakfast & smoothie bowl',
  'Recovery hydration & stretch',
];

export function SendInviteModal({
  visible,
  runner,
  initialMeetingSpot,
  initialDistanceKm,
  onClose,
  onSuccess,
}: SendInviteModalProps) {
  const { mode, theme } = useRunMode();

  const [targetDate, setTargetDate] = useState('Tomorrow Morning');
  const [targetTime, setTargetTime] = useState('06:30 AM');
  const [meetingSpot, setMeetingSpot] = useState(initialMeetingSpot || 'Gate 2, Nehru Park');
  const [distanceKm, setDistanceKm] = useState(initialDistanceKm || 5.0);
  const [postRunPlan, setPostRunPlan] = useState('Artisan espresso at Blue Tokai');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!runner) return null;

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      const selectedSpot = PRESET_SPOTS.find((s) => s.name === meetingSpot);
      const lat = selectedSpot ? selectedSpot.lat : runner.last_lat;
      const lng = selectedSpot ? selectedSpot.lng : runner.last_lng;

      await apiClient('/api/invites', {
        method: 'POST',
        body: JSON.stringify({
          receiver_id: runner.id,
          run_mode: mode,
          target_date: targetDate,
          target_time: targetTime,
          meeting_spot_name: meetingSpot,
          meeting_lat: lat,
          meeting_lng: lng,
          planned_distance_km: distanceKm,
          post_run_plan: postRunPlan,
        }),
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Could not send rendezvous proposal');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.kicker, { color: theme.primary }]}>
                {mode === 'pace_partner' ? '⚡ ATHLETIC PROPOSAL' : '❤️ RUNNING DATE INVITATION'}
              </Text>
              <Text style={styles.title}>Rendezvous with {runner.name}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {/* 1. Target Date */}
            <Text style={styles.label}>1. TARGET DATE</Text>
            <View style={styles.pillRow}>
              {PRESET_DATES.map((date) => (
                <Pressable
                  key={date}
                  onPress={() => setTargetDate(date)}
                  style={[
                    styles.optionPill,
                    targetDate === date && { backgroundColor: theme.primary, borderColor: theme.primary },
                  ]}>
                  <Text style={[styles.optionPillText, targetDate === date && styles.selectedPillText]}>
                    {date}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* 2. Target Time */}
            <Text style={styles.label}>2. TARGET TIME</Text>
            <View style={styles.pillRow}>
              {PRESET_TIMES.map((time) => (
                <Pressable
                  key={time}
                  onPress={() => setTargetTime(time)}
                  style={[
                    styles.optionPill,
                    targetTime === time && { backgroundColor: theme.primary, borderColor: theme.primary },
                  ]}>
                  <Text style={[styles.optionPillText, targetTime === time && styles.selectedPillText]}>
                    {time}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* 3. Meeting Spot */}
            <Text style={styles.label}>3. RENDEZVOUS MEETING SPOT</Text>
            <View style={styles.pillRow}>
              {PRESET_SPOTS.map((spot) => (
                <Pressable
                  key={spot.name}
                  onPress={() => setMeetingSpot(spot.name)}
                  style={[
                    styles.optionPill,
                    meetingSpot === spot.name && { backgroundColor: theme.primary, borderColor: theme.primary },
                  ]}>
                  <Text style={[styles.optionPillText, meetingSpot === spot.name && styles.selectedPillText]}>
                    📍 {spot.name}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={styles.customInput}
              value={meetingSpot}
              onChangeText={setMeetingSpot}
              placeholder="Or enter custom meeting location..."
              placeholderTextColor="#94A3B8"
            />

            {/* 4. Planned Distance */}
            <Text style={styles.label}>4. PLANNED DISTANCE (KM)</Text>
            <View style={styles.pillRow}>
              {[3.0, 5.0, 7.5, 10.0, 15.0].map((dist) => (
                <Pressable
                  key={dist}
                  onPress={() => setDistanceKm(dist)}
                  style={[
                    styles.optionPill,
                    distanceKm === dist && { backgroundColor: theme.primary, borderColor: theme.primary },
                  ]}>
                  <Text style={[styles.optionPillText, distanceKm === dist && styles.selectedPillText]}>
                    {dist} km
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* 5. Post-Run Plan */}
            <Text style={styles.label}>5. POST-RUN CONNECTION PLAN</Text>
            <View style={styles.pillRow}>
              {PRESET_POST_RUN.map((plan) => (
                <Pressable
                  key={plan}
                  onPress={() => setPostRunPlan(plan)}
                  style={[
                    styles.optionPill,
                    postRunPlan === plan && { backgroundColor: theme.primary, borderColor: theme.primary },
                  ]}>
                  <Text style={[styles.optionPillText, postRunPlan === plan && styles.selectedPillText]}>
                    ☕ {plan}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={styles.customInput}
              value={postRunPlan}
              onChangeText={setPostRunPlan}
              placeholder="Custom post-run plan..."
              placeholderTextColor="#94A3B8"
            />
          </ScrollView>

          {/* Action CTA */}
          <Pressable
            accessibilityRole="button"
            onPress={handleSubmit}
            disabled={loading}
            style={[
              styles.submitBtn,
              { backgroundColor: theme.primary },
              loading && styles.disabled,
            ]}>
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>Dispatch 5-Point Proposal</Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  closeBtn: {
    padding: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 20,
  },
  closeBtnText: {
    fontSize: 16,
    color: '#64748B',
    fontWeight: '700',
  },
  errorText: {
    color: '#EF4444',
    fontSize: 13,
    marginBottom: 10,
    fontWeight: '600',
  },
  scroll: {
    marginVertical: 10,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 1,
    marginTop: 14,
    marginBottom: 8,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionPill: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  optionPillText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '600',
  },
  selectedPillText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  customInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 8,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  submitBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 10,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.6,
  },
});
