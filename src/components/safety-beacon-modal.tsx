import { pace as palette } from '@/constants/pace';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Radius } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { apiClient } from '@/api/client';
import type { SafetyTimer } from '@/types/safety';
import {
  cancelScheduledSafetyNotifications,
  scheduleSafetyCheckInNotifications,
} from '@/utils/notifications';

interface SafetyBeaconModalProps {
  visible: boolean;
  onClose: () => void;
  inviteId?: string;
  partnerName?: string;
  meetingSpot?: string;
  meetingTime?: string;
  targetDate?: string;
  lat?: number;
  lng?: number;
  onTimerUpdated?: (timer: SafetyTimer | null) => void;
}

const DURATION_PRESETS = [30, 45, 60, 90];

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function SafetyBeaconModal({
  visible,
  onClose,
  inviteId,
  partnerName = 'Run Partner',
  meetingSpot = 'Nehru Park Gate 2',
  meetingTime = '06:30 AM',
  targetDate = 'Today',
  lat,
  lng,
  onTimerUpdated,
}: SafetyBeaconModalProps) {
  const { user } = useAuth();

  const [selectedDuration, setSelectedDuration] = useState(45);
  const [activeTimer, setActiveTimer] = useState<SafetyTimer | null>(null);
  const [loadingTimer, setLoadingTimer] = useState(false);
  const [timerError, setTimerError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const scheduledIdsRef = useRef<string[]>([]);
  const autoDispatchedIdRef = useRef<string | null>(null);

  const currentLat = lat ?? user?.last_lat ?? 28.6139;
  const currentLng = lng ?? user?.last_lng ?? 77.2090;
  const emergencyPhone = user?.emergency_contact || '';

  const mapsLink = `https://maps.google.com/?q=${currentLat},${currentLng}`;

  const dispatchMessage = `PACE SAFETY BEACON
Runner: ${user?.name || 'PACE User'}
Status: Rendezvous Run Active
Partner: ${partnerName}
Spot: ${meetingSpot}
Scheduled: ${targetDate} at ${meetingTime}
Last available coordinates: ${currentLat.toFixed(5)}, ${currentLng.toFixed(5)}
Map Link: ${mapsLink}
Emergency Contact: ${emergencyPhone}`;

  const sendWhatsApp = useCallback(async (message: string) => {
    const encoded = encodeURIComponent(message);
    const cleanPhone = emergencyPhone.replace(/[^0-9]/g, '');
    const url = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    try {
      await Linking.openURL(url);
    } catch {
      setTimerError("Could not open the messaging app.");
    }
  }, [emergencyPhone]);

  const sendSMS = useCallback(async (message: string) => {
    const encoded = encodeURIComponent(message);
    const url = `sms:${emergencyPhone}?body=${encoded}`;
    try {
      await Linking.openURL(url);
    } catch {
      setTimerError("Could not open the messaging app.");
    }
  }, [emergencyPhone]);

  const fetchActiveTimer = useCallback(async () => {
    try {
      const res = await apiClient<{ timer: SafetyTimer | null }>('/api/safety/timers/active');
      setTimerError(null);
      setActiveTimer(res.timer);
      setNowMs(Date.now());
      onTimerUpdated?.(res.timer);

      if (
        res.timer?.dispatch_failed &&
        res.timer.dispatch_payload &&
        autoDispatchedIdRef.current !== res.timer.id
      ) {
        autoDispatchedIdRef.current = res.timer.id;
        void sendSMS(res.timer.dispatch_payload);
      }
    } catch {
      // Non-fatal
    }
  }, [onTimerUpdated, sendSMS]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await apiClient<{ timer: SafetyTimer | null }>('/api/safety/timers/active');
        if (cancelled) return;
        setTimerError(null);
        setActiveTimer(res.timer);
        setNowMs(Date.now());
        onTimerUpdated?.(res.timer);

        if (
          res.timer?.dispatch_failed &&
          res.timer.dispatch_payload &&
          autoDispatchedIdRef.current !== res.timer.id
        ) {
          autoDispatchedIdRef.current = res.timer.id;
          void sendSMS(res.timer.dispatch_payload);
        }
      } catch {
        // Non-fatal
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [visible, onTimerUpdated, sendSMS]);

  // Countdown tick & server status check when an active/alerted timer is open
  useEffect(() => {
    if (!visible || !activeTimer || activeTimer.dispatch_failed || (activeTimer.status !== 'active' && activeTimer.status !== 'alerted')) {
      return;
    }

    let checking = false;
    const tick = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      const graceMs = new Date(activeTimer.grace_expires_at).getTime();
      const expiresMs = new Date(activeTimer.expires_at).getTime();

      if (
        (activeTimer.status === 'active' && current >= expiresMs) ||
        (activeTimer.status === 'alerted' && current >= graceMs)
      ) {
        if (checking) return;
        checking = true;
        void fetchActiveTimer().finally(() => { checking = false; });
      }
    }, 1000);

    return () => clearInterval(tick);
  }, [visible, activeTimer, fetchActiveTimer]);

  const handleStartTimer = async () => {
    setLoadingTimer(true);
    setTimerError(null);
    try {
      const res = await apiClient<{ timer: SafetyTimer }>('/api/safety/timers', {
        method: 'POST',
        body: JSON.stringify({
          invite_id: inviteId || null,
          partner_name: partnerName,
          meeting_spot: meetingSpot,
          duration_minutes: selectedDuration,
          grace_minutes: 30,
          emergency_contact: emergencyPhone,
          lat: currentLat,
          lng: currentLng,
        }),
      });

      await cancelScheduledSafetyNotifications(scheduledIdsRef.current);
      scheduledIdsRef.current = await scheduleSafetyCheckInNotifications({
        timerId: res.timer.id,
        expiresAtIso: res.timer.expires_at,
        graceExpiresAtIso: res.timer.grace_expires_at,
        partnerName,
        meetingSpot,
      });

      setActiveTimer(res.timer);
      setNowMs(Date.now());
      onTimerUpdated?.(res.timer);
    } catch (err: any) {
      setTimerError(err?.message || 'Could not start safety timer');
    } finally {
      setLoadingTimer(false);
    }
  };

  const handleAcknowledgeSafe = async () => {
    if (!activeTimer) return;
    setLoadingTimer(true);
    setTimerError(null);
    try {
      await apiClient(`/api/safety/timers/${activeTimer.id}/acknowledge`, { method: 'POST' });
      await cancelScheduledSafetyNotifications(scheduledIdsRef.current);
      scheduledIdsRef.current = [];
      setActiveTimer(null);
      onTimerUpdated?.(null);
    } catch (err: any) {
      setTimerError(err?.message || 'Could not acknowledge safety check-in');
    } finally {
      setLoadingTimer(false);
    }
  };

  const handleCancelTimer = async () => {
    if (!activeTimer) return;
    setLoadingTimer(true);
    setTimerError(null);
    try {
      await apiClient(`/api/safety/timers/${activeTimer.id}/cancel`, { method: 'POST' });
      await cancelScheduledSafetyNotifications(scheduledIdsRef.current);
      scheduledIdsRef.current = [];
      setActiveTimer(null);
      onTimerUpdated?.(null);
    } catch (err: any) {
      setTimerError(err?.message || 'Could not cancel safety timer');
    } finally {
      setLoadingTimer(false);
    }
  };

  const expiresMs = activeTimer ? new Date(activeTimer.expires_at).getTime() : 0;
  const graceMs = activeTimer ? new Date(activeTimer.grace_expires_at).getTime() : 0;
  const isAlerted = activeTimer?.status === 'alerted' || (activeTimer?.status === 'active' && nowMs >= expiresMs);
  const isDispatched = activeTimer?.status === 'dispatched';

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.overlay}>
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.beaconIconWrapper}>
                <Text style={styles.beaconIcon}></Text>
              </View>
              <View style={styles.headerCopy}>
                <Text style={styles.kicker}>PACE   /   SAFETY</Text>
                <Text style={styles.title}>Safety Beacon</Text>
              </View>
              <Pressable onPress={onClose} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.subtitle}>
              Set a check-in timer or open a message with your run details. Check the location and recipient before sending.
            </Text>

            {/* Automated Dead-Man's Switch Timer */}
            <View style={styles.timerCard}>
              <Text style={styles.timerKicker}>AUTOMATED SAFETY TIMER</Text>

              {activeTimer && (activeTimer.status === 'active' || activeTimer.status === 'alerted' || isDispatched) ? (
                <View style={styles.activeTimerBox}>
                  <View style={styles.timerStatusRow}>
                    <Text
                      style={[
                        styles.timerStatusText,
                        isDispatched
                          ? styles.statusDanger
                          : isAlerted
                          ? styles.statusWarn
                          : styles.statusSafe,
                      ]}>
                      {isDispatched
                        ? 'ALERT ACCEPTED'
                        : isAlerted
                        ? activeTimer.dispatch_failed ? 'ALERT UNCONFIRMED' : 'ARE YOU SAFE? GRACE PERIOD'
                        : 'DEAD-MAN SWITCH ARMED'}
                    </Text>
                    <Text style={styles.countdownText}>
                      {isDispatched
                        ? '00:00'
                        : isAlerted
                        ? formatCountdown(graceMs - nowMs)
                        : formatCountdown(expiresMs - nowMs)}
                    </Text>
                  </View>

                  <Text style={styles.timerMeta}>
                    {isDispatched
                      ? 'The alert service accepted your message. Contact receipt is unconfirmed.'
                      : activeTimer.dispatch_failed
                      ? 'Automatic delivery is unconfirmed. Contact your emergency contact directly.'
                      : isAlerted && nowMs >= graceMs
                      ? 'Waiting for the alert service. Delivery is unconfirmed.'
                      : isAlerted
                      ? 'Run duration elapsed! Check in before grace countdown hits zero to prevent auto-dispatch.'
                      : `Run: ${activeTimer.duration_minutes}m + ${activeTimer.grace_minutes}m grace • Spot: ${activeTimer.meeting_spot}`}
                  </Text>

                  <View style={styles.timerActions}>
                    {!isDispatched ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={handleAcknowledgeSafe}
                        disabled={loadingTimer}
                        style={({ pressed }) => [styles.safeBtn, pressed && styles.pressed]}>
                        {loadingTimer ? (
                          <ActivityIndicator color="#FFFFFF" size="small" />
                        ) : (
                          <Text style={styles.safeBtnText}>✓ I&apos;m Safe (Check In)</Text>
                        )}
                      </Pressable>
                    ) : null}

                    <Pressable
                      accessibilityRole="button"
                      onPress={handleCancelTimer}
                      disabled={loadingTimer}
                      style={({ pressed }) => [styles.cancelTimerBtn, pressed && styles.pressed]}>
                      <Text style={styles.cancelTimerText}>Cancel Timer</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View>
                  <Text style={styles.timerHelp}>
                    After the grace period, PACE prepares a message. Automatic delivery requires a configured server integration.
                  </Text>

                  <View style={styles.presetRow}>
                    {DURATION_PRESETS.map((mins) => (
                      <Pressable
                        key={mins}
                        accessibilityRole="button"
                        onPress={() => setSelectedDuration(mins)}
                        style={[
                          styles.presetChip,
                          selectedDuration === mins && styles.presetChipActive,
                        ]}>
                        <Text
                          style={[
                            styles.presetText,
                            selectedDuration === mins && styles.presetTextActive,
                          ]}>
                          {mins}m
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={handleStartTimer}
                    disabled={loadingTimer}
                    style={({ pressed }) => [styles.startTimerBtn, pressed && styles.pressed]}>
                    {loadingTimer ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.startTimerText}>
                        Arm Safety Timer ({selectedDuration}m + 30m grace)
                      </Text>
                    )}
                  </Pressable>
                </View>
              )}

              {timerError ? <Text style={styles.errorText}>{timerError}</Text> : null}
            </View>

            {/* Dispatch Message Preview */}
            <ScrollView style={styles.previewBox}>
              <Text style={styles.previewText}>
                {activeTimer?.dispatch_payload || dispatchMessage}
              </Text>
            </ScrollView>

            {emergencyPhone && /^\+?[0-9 ]{7,18}$/.test(emergencyPhone) ? <Pressable accessibilityRole="button" onPress={()=>Linking.openURL('tel:'+emergencyPhone.replace(/ /g,'')).catch(()=>setTimerError('Could not open dialer.'))} style={styles.dismissBtn}><Text style={styles.dismissText}>Call emergency contact</Text></Pressable>:<Text style={styles.subtitle}>Add an emergency contact in Profile.</Text>}
            <Pressable
              accessibilityRole="button"
              onPress={() => void sendWhatsApp(activeTimer?.dispatch_payload || dispatchMessage)}
              style={({ pressed }) => [styles.actionBtn, styles.waBtn, pressed && styles.pressed]}>
              <Text style={styles.btnText}>Open in WhatsApp</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => void sendSMS(activeTimer?.dispatch_payload || dispatchMessage)}
              style={({ pressed }) => [styles.actionBtn, styles.smsBtn, pressed && styles.pressed]}>
              <Text style={styles.btnText}>Open in SMS</Text>
            </Pressable>

            <Pressable onPress={onClose} style={styles.dismissBtn}>
              <Text style={styles.dismissText}>Dismiss Beacon</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    padding: 20,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  beaconIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  beaconIcon: {
    fontSize: 22,
  },
  headerCopy: {
    flex: 1,
    marginLeft: 12,
  },
  kicker: {
    color: '#EF4444',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: palette.ink,
  },
  closeBtn: {
    padding: 6,
    borderRadius: Radius.button,
    backgroundColor: palette.paper,
  },
  closeBtnText: {
    fontSize: 14,
    color: palette.muted,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    color: palette.secondary,
    marginTop: 10,
    lineHeight: 18,
  },
  timerCard: {
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 16,
    padding: 12,
    marginTop: 12,
  },
  timerKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: '#991B1B',
    letterSpacing: 1,
    marginBottom: 6,
  },
  timerHelp: {
    fontSize: 12,
    color: '#7F1D1D',
    lineHeight: 16,
    marginBottom: 10,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  presetChipActive: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
  },
  presetTextActive: {
    color: '#FFFFFF',
  },
  startTimerBtn: {
    backgroundColor: palette.ink,
    borderRadius: Radius.button,
    paddingVertical: 11,
    alignItems: 'center',
  },
  startTimerText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  activeTimerBox: {
    gap: 8,
  },
  timerStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timerStatusText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  statusSafe: { color: '#059669' },
  statusWarn: { color: '#D97706' },
  statusDanger: { color: '#DC2626' },
  countdownText: {
    fontFamily: 'monospace',
    fontSize: 16,
    fontWeight: '900',
    color: palette.ink,
  },
  timerMeta: {
    fontSize: 12,
    color: palette.secondary,
    lineHeight: 16,
  },
  timerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  safeBtn: {
    flex: 2,
    backgroundColor: '#10B981',
    borderRadius: Radius.button,
    paddingVertical: 10,
    alignItems: 'center',
  },
  safeBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  cancelTimerBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.button,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cancelTimerText: {
    color: palette.secondary,
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  previewBox: {
    maxHeight: 130,
    backgroundColor: palette.paper,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 12,
    marginVertical: 12,
  },
  previewText: {
    fontFamily: 'monospace',
    fontSize: 11,
    color: palette.secondary,
    lineHeight: 16,
  },
  actionBtn: {
    borderRadius: Radius.button,
    paddingVertical: 12,
    alignItems: 'center',
    marginVertical: 4,
  },
  waBtn: {
    backgroundColor: '#25D366',
  },
  smsBtn: {
    backgroundColor: '#0284C7',
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  dismissBtn: {
    alignItems: 'center',
    paddingVertical: 8,
    marginTop: 4,
  },
  dismissText: {
    color: palette.muted,
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
