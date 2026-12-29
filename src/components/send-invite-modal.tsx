import { pace as palette } from '@/constants/pace';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  KeyboardAvoidingView,
  TextInput,
  View,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Runner } from '@/types/runner';
import { RunningRoute } from '@/types/route';
import { Radius } from '@/constants/theme';
import { useRunMode } from '@/context/mode-context';
import { apiClient } from '@/api/client';
import { MeetingSpotPickerModal, MeetingSpot, PRESET_SPOTS } from './meeting-spot-picker-modal';

interface SendInviteModalProps {
  visible: boolean;
  runner: Pick<Runner,"name"|"id"> | null;
  initialMeetingSpot?: string;
  previous?: {meeting_lat:number;meeting_lng:number;run_mode:'pace_partner'|'running_date'};
  initialDistanceKm?: number;
  onClose: () => void;
  onSuccess: () => void;
}

function nextDates(){
 return Array.from({length:14},(_,offset)=>{
 const day=new Date();
 day.setDate(day.getDate()+offset+1);
 return day.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
 });
}
const PRESET_TIMES = ['06:00 AM', '06:30 AM', '07:00 AM', '07:30 AM', '06:00 PM'];

const PRESET_POST_RUN = [
  'Artisan espresso at Blue Tokai',
  'Cold-pressed green juice',
  'Post-run breakfast & smoothie bowl',
  'Recovery hydration & stretch',
];

export function SendInviteModal({
  visible,
  runner,
  initialMeetingSpot,previous,
  initialDistanceKm,
  onClose,
  onSuccess,
}: SendInviteModalProps) {
  const { mode:currentMode, theme, route } = useRunMode();
  const planned=previous?null:route;
  const mode=previous?.run_mode??currentMode;
  const insets = useSafeAreaInsets();

  const [dates]=useState(nextDates);
  const [targetDate,setTargetDate]=useState(dates[0]);
  const [message,setMessage]=useState('');
  const [targetTime, setTargetTime] = useState('06:30 AM');
  const [meetingSpot, setMeetingSpot] = useState(planned?.location_name || initialMeetingSpot || 'Gate 2, Nehru Park');
  const [meetingCoords, setMeetingCoords] = useState<{ lat: number; lng: number }>(() => {
    if(previous)return {lat:previous.meeting_lat,lng:previous.meeting_lng};
    if(planned?.waypoints[0])return planned.waypoints[0];
    const found = PRESET_SPOTS.find((s) => s.name === (initialMeetingSpot || 'Gate 2, Nehru Park'));
    return found ? { lat: found.lat, lng: found.lng } : { lat: 28.598, lng: 77.198 };
  });
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [distanceKm, setDistanceKm] = useState(initialDistanceKm || 5.0);
  const [postRunPlan, setPostRunPlan] = useState('Artisan espresso at Blue Tokai');
  const [routes, setRoutes] = useState<RunningRoute[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(planned?.id??null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    async function loadRoutes() {
      try {
        const res = await apiClient<{ routes: RunningRoute[] }>('/api/routes');
        if (!cancelled) setRoutes(res.routes || []);
      } catch {
        // Non-blocking
      }
    }
    void loadRoutes();
    return () => {
      cancelled = true;
    };
  }, [visible]);

  if (!runner) return null;

  const handleSelectRoute = (route: RunningRoute | null) => {
    if (!route) {
      setSelectedRouteId(null);
      return;
    }
    setSelectedRouteId(route.id);
    setDistanceKm(route.distance_km);
    if (route.waypoints && route.waypoints.length > 0) {
      const start = route.waypoints[0];
      setMeetingSpot(start.label ? `${start.label} (${route.title})` : route.location_name);
      setMeetingCoords({ lat: start.lat, lng: start.lng });
    }
  };

  const handleSelectPresetSpot = (spot: MeetingSpot) => {
    setMeetingSpot(spot.name);
    setMeetingCoords({ lat: spot.lat, lng: spot.lng });
  };

  const handleSpotPicked = (spot: MeetingSpot) => {
    setMeetingSpot(spot.name);
    setMeetingCoords({ lat: spot.lat, lng: spot.lng });
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      await apiClient('/api/invites', {
        method: 'POST',
        body: JSON.stringify({
          message:message.trim()||undefined,
          receiver_id: runner.id,
          run_mode: mode,
          target_date: targetDate,
          target_time: targetTime,
          meeting_spot_name: meetingSpot,
          meeting_lat: meetingCoords.lat,
          meeting_lng: meetingCoords.lng,
          planned_distance_km: distanceKm,
          post_run_plan: postRunPlan,
          route_id: selectedRouteId || undefined,
        }),
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Could not send run proposal');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Modal visible={visible} onRequestClose={onClose} animationType="slide" transparent>
        <KeyboardAvoidingView behavior="padding" style={[styles.overlay, { paddingTop: insets.top }]}>
          <View style={styles.sheet}>
            {/* Header */}
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.kicker, { color: theme.primary }]}>
                  {mode === 'pace_partner' ? 'RUN PARTNER' : 'RUN DATE'}
                </Text>
                <Text style={styles.title}>Invite {runner.name}</Text>
              </View>
              <Pressable onPress={onClose} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>✕</Text>
              </Pressable>
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} showsVerticalScrollIndicator={false}>
              {/* 1. Target Date */}
              <Text style={styles.label}>Day</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
                {dates.map((date) => (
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
              </ScrollView>

              {/* 2. Target Time */}
              <Text style={styles.label}>Start time</Text>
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
              <View style={styles.spotHeaderRow}>
                <Text style={styles.label}>Meet at</Text>
                <Pressable
                  onPress={() => setShowMapPicker(true)}
                  style={[styles.mapPickerTrigger, { borderColor: theme.primary }]}>
                  <Text style={[styles.mapPickerTriggerText, { color: theme.primary }]}>
                    Choose on map
                  </Text>
                </Pressable>
              </View>

              {/* Active spot card */}
              <View style={[styles.activeSpotCard, { borderColor: theme.light }]}>
                <View style={styles.activeSpotLeft}>
                  <Text style={styles.activeSpotIcon}></Text>
                  <View style={styles.activeSpotDetails}>
                    <Text style={styles.activeSpotName}>{meetingSpot}</Text>
                    <Text style={styles.activeSpotCoords}>
                      GPS: {meetingCoords.lat.toFixed(4)}, {meetingCoords.lng.toFixed(4)}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => setShowMapPicker(true)}
                  style={[styles.changePinBtn, { backgroundColor: theme.primary }]}>
                  <Text style={styles.changePinBtnText}>Change Pin</Text>
                </Pressable>
              </View>

              <View style={styles.pillRow}>
                {PRESET_SPOTS.map((spot) => (
                  <Pressable
                    key={spot.name}
                    onPress={() => handleSelectPresetSpot(spot)}
                    style={[
                      styles.optionPill,
                      meetingSpot === spot.name && { backgroundColor: theme.primary, borderColor: theme.primary },
                    ]}>
                    <Text style={[styles.optionPillText, meetingSpot === spot.name && styles.selectedPillText]}>
                      {spot.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                style={styles.customInput}
                value={meetingSpot}
                onChangeText={setMeetingSpot}
                placeholder="Or specify custom meeting point details..."
                placeholderTextColor="#94A3B8"
              />

              {/* 4. Planned Distance */}
              <Text style={styles.label}>Distance (km)</Text>
              <View style={styles.pillRow}>
                {[3.0, 5.0, 7.5, 10.0, 15.0].map((dist) => (
                  <Pressable
                    key={dist}
                    onPress={() => {setDistanceKm(dist);setSelectedRouteId(null)}}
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
              <Text style={styles.label}>After the run</Text>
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
                      {plan}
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

              {/* 6. Attach Curated / Custom Route (Optional) */}
              {routes.length > 0 ? (
                <>
                  <Text style={styles.label}>Route (optional)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.routeScroll}>
                    <Pressable
                      onPress={() => handleSelectRoute(null)}
                      style={[
                        styles.optionPill,
                        selectedRouteId === null && { backgroundColor: theme.primary, borderColor: theme.primary },
                      ]}>
                      <Text style={[styles.optionPillText, selectedRouteId === null && styles.selectedPillText]}>
                        Freeform Run
                      </Text>
                    </Pressable>
                    {routes.map((route) => {
                      const active = selectedRouteId === route.id;
                      return (
                        <Pressable
                          key={route.id}
                          onPress={() => handleSelectRoute(route)}
                          style={[
                            styles.optionPill,
                            active && { backgroundColor: theme.primary, borderColor: theme.primary },
                          ]}>
                          <Text style={[styles.optionPillText, active && styles.selectedPillText]}>
                            {route.title} ({route.distance_km} km)
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </>
              ) : null}
              <Text style={styles.label}>Personal message (optional)</Text>
              <TextInput value={message} onChangeText={setMessage} maxLength={240} style={styles.customInput} placeholder="Want to take the shaded loop?" />
              <Text style={styles.label}>{targetDate} · {targetTime} · {distanceKm} km</Text>
              <Text style={styles.label}>{meetingSpot}</Text>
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
                <Text style={styles.submitBtnText}>Send invite   ↗</Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Map Picker Modal */}
      {showMapPicker && (
        <MeetingSpotPickerModal
          key={`${meetingSpot}-${meetingCoords.lat}-${meetingCoords.lng}`}
          visible={showMapPicker}
          initialSpot={{
            name: meetingSpot,
            lat: meetingCoords.lat,
            lng: meetingCoords.lng,
          }}
          onClose={() => setShowMapPicker(false)}
          onSelectSpot={handleSpotPicked}
        />
      )}
    </>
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
    marginBottom: 16,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 26, letterSpacing: -0.8,
    fontWeight: '900',
    color: palette.ink,
    marginTop: 2,
  },
  closeBtn: {
    backgroundColor: palette.paper, borderRadius: 24, padding: 12,
  },
  closeBtnText: {
    fontSize: 18,
    color: palette.muted,
    fontWeight: '700',
  },
  errorText: {
    backgroundColor: '#FEE2E2',
    color: '#B91C1C',
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
    fontSize: 13,
  },
  scroll: {
    flexShrink: 1,
    maxHeight: 460,
  },
  label: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.secondary,
    letterSpacing: 0.8,
    marginTop: 14,
    marginBottom: 8,
  },
  spotHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 8,
  },
  mapPickerTrigger: {
    borderWidth: 1,
    borderRadius: Radius.button,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  mapPickerTriggerText: {
    fontSize: 12,
    fontWeight: '700',
  },
  activeSpotCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: palette.paper,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  activeSpotLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  activeSpotIcon: {
    fontSize: 22,
    marginRight: 10,
  },
  activeSpotDetails: {
    flex: 1,
  },
  activeSpotName: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.ink,
  },
  activeSpotCoords: {
    fontSize: 11,
    color: palette.muted,
    marginTop: 2,
    fontFamily: 'monospace',
  },
  changePinBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.button,
  },
  changePinBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  optionPill: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: Radius.button,
    backgroundColor: palette.paper,
    borderWidth: 1,
    borderColor: palette.line,
  },
  optionPillText: {
    fontSize: 13,
    color: palette.secondary,
    fontWeight: '600',
  },
  selectedPillText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  customInput: {
    backgroundColor: palette.paper,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink,
    marginBottom: 6,
  },
  routeScroll: {
    flexGrow: 0,
    marginBottom: 8,
  },
  submitBtn: {
    paddingVertical: 14,
    borderRadius: Radius.button,
    alignItems: 'center',
    marginTop: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  disabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
