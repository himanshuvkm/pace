import {SendInviteModal} from '@/components/send-invite-modal';
import {clockTime} from '@/components/runner-card';
import { pace as palette } from '@/constants/pace';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  KeyboardAvoidingView,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Radius } from '@/constants/theme';
import { apiClient } from '@/api/client';
import { useAuth } from '@/context/auth-context';
import { useRunMode } from '@/context/mode-context';
import {
  CafeVoucher,
  ENDORSEMENT_BADGES,
  PaceAccuracy,
  RunReview,
  RunSummaryResponse,
} from '@/types/run';
import { QrVoucherCard } from '@/components/qr-voucher-card';

const PACE_OPTIONS: { value: PaceAccuracy; icon: string; label: string; sub: string }[] = [
  { value: 'faster', icon: '', label: 'Faster', sub: 'Quicker than stated pace' },
  { value: 'spot_on', icon: '', label: 'Spot On', sub: 'Within ±10 sec/km' },
  { value: 'slower', icon: '', label: 'Slower', sub: 'More relaxed effort' },
];

export default function CompleteRunScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const inviteId = Array.isArray(id) ? id[0] : id;
  const [again,setAgain]=useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { refreshUser } = useAuth();
  const { theme } = useRunMode();

  const [summary, setSummary] = useState<RunSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [paceAccuracy, setPaceAccuracy] = useState<PaceAccuracy>('spot_on');
  const [endorsements, setEndorsements] = useState<string[]>(['#Punctual', '#GreatPacer']);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!inviteId) return;
    let cancelled = false;
    async function load() {
      try {
        const data = await apiClient<RunSummaryResponse>(`/api/runs/${inviteId}/summary`);
        if (!cancelled) setSummary(data);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Could not load post-run summary');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [inviteId]);

  const toggleEndorsement = (badge: string) => {
    setEndorsements((prev) =>
      prev.includes(badge) ? prev.filter((item) => item !== badge) : [...prev, badge]
    );
  };

  const handleSubmitReview = async () => {
    if (!inviteId || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiClient<{
        review: RunReview;
        voucher: CafeVoucher | null;
        reputation_awarded: number;
      }>(`/api/runs/${inviteId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          pace_accuracy: paceAccuracy,
          endorsements,
          notes: notes.trim(),
        }),
      });

      await refreshUser();
      setSummary((prev) =>
        prev
          ? {
              ...prev,
              invite: { ...prev.invite, status: 'completed' },
              my_review: res.review,
              voucher: res.voucher ?? prev.voucher,
            }
          : prev
      );
    } catch (err: any) {
      setError(err?.message || 'Could not submit post-run review');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoucherRedeemed = (updatedVoucher: CafeVoucher) => {
    setSummary((prev) => (prev ? { ...prev, voucher: updatedVoucher } : prev));
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.kicker, { color: theme.primary }]}>PACE   /   FINISH</Text>
          <Text style={styles.title}>{summary?.my_review?'Run complete.':'Finish your run'}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.closeBtn}>
          <Text style={styles.closeBtnText}>✕</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.loadingText}>Loading your post-run summary...</Text>
        </View>
      ) : error && !summary ? (
        <View style={styles.centered}>
          <Text style={styles.errorBanner}>{error}</Text>
          <Pressable onPress={() => router.back()} style={[styles.primaryBtn, { backgroundColor: theme.primary }]}>
            <Text style={styles.primaryBtnText}>Go Back</Text>
          </Pressable>
        </View>
      ) : summary ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}>
          {/* Run Recap Card */}
          <View style={styles.recapCard}>
            <View style={styles.recapTopRow}>
              <View style={styles.recapPartnerWrap}>
                <Text style={styles.recapLabel}>RUN PARTNER</Text>
                <Text style={styles.recapPartnerName}>{summary.partner?.name || 'Running Buddy'}</Text>
                <Text style={styles.recapMeta}>
                  {summary.invite.meeting_spot_name} • {summary.invite.planned_distance_km} km
                </Text>
              </View>
              <View style={[styles.streakPill, { backgroundColor: theme.light }]}>
                <Text style={[styles.streakPillText, { color: theme.primary }]}>
                  {summary.me?.streak_count ?? 1}d Streak
                </Text>
              </View>
            </View>

            <View style={styles.statsStrip}>
              <View style={styles.statCell}>
                <Text style={styles.statKicker}>YOUR REPUTATION</Text>
                <Text style={styles.statVal}>{summary.me?.reputation_score ?? 100}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCell}>
                <Text style={styles.statKicker}>PARTNER SCORE</Text>
                <Text style={styles.statVal}>{summary.partner?.reputation_score ?? 100}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCell}>
                <Text style={styles.statKicker}>COMPLETED</Text>
                <Text style={styles.statVal}>{summary.me?.total_runs_completed ?? 0} runs</Text>
              </View>
            </View>
          </View>

          {error ? <Text style={styles.errorBanner}>{error}</Text> : null}

          {/* Pace Accuracy & Vibe Endorsements Form (or Submitted Summary) */}
          {!summary.my_review ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>1. Pace Accuracy Calibration</Text>
              <Text style={styles.sectionSub}>
                Did {summary.partner?.name || 'your partner'} match their stated pace (
                {clockTime(Math.round((summary.partner?.pace_min_per_km??5.5)*60))} min/km)?
              </Text>

              <View style={styles.paceRow}>
                {PACE_OPTIONS.map((opt) => {
                  const selected = paceAccuracy === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      accessibilityRole="button"
                      onPress={() => setPaceAccuracy(opt.value)}
                      style={[
                        styles.paceOption,
                        selected && { borderColor: theme.primary, backgroundColor: theme.light },
                      ]}>
                      <Text style={styles.paceIcon}>{opt.icon}</Text>
                      <Text style={[styles.paceLabel, selected && { color: theme.primary }]}>
                        {opt.label}
                      </Text>
                      <Text style={styles.paceSub}>{opt.sub}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.sectionTitle, { marginTop: 18 }]}>2. Endorse Run Vibes</Text>
              <Text style={styles.sectionSub}>Tap badges to boost your partner&apos;s athletic passport:</Text>

              <View style={styles.badgesWrap}>
                {ENDORSEMENT_BADGES.map((badge) => {
                  const active = endorsements.includes(badge);
                  return (
                    <Pressable
                      key={badge}
                      accessibilityRole="button"
                      onPress={() => toggleEndorsement(badge)}
                      style={[
                        styles.badgePill,
                        active && { backgroundColor: theme.primary, borderColor: theme.primary },
                      ]}>
                      <Text style={[styles.badgeText, active && styles.badgeTextActive]}>{badge}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.sectionTitle, { marginTop: 18 }]}>3. Quick Note (Optional)</Text>
              <TextInput
                style={styles.notesInput}
                value={notes}
                onChangeText={setNotes}
                placeholder="e.g., Smooth negative split on the final kilometer!"
                placeholderTextColor="#94A3B8"
                multiline
                maxLength={240}
              />

              <Pressable
                accessibilityRole="button"
                onPress={handleSubmitReview}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: theme.primary },
                  pressed && styles.pressed,
                ]}>
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.primaryBtnText}>✓ Complete Run & Unlock Cafe Perk</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>✓ Your Review Submitted</Text>
              <Text style={styles.submittedMeta}>
                Pace rating:{' '}
                <Text style={styles.boldText}>
                  {summary.my_review.pace_accuracy === 'spot_on'
                    ? 'Spot On (±10s/km)'
                    : summary.my_review.pace_accuracy === 'faster'
                    ? 'Faster'
                    : 'Slower'}
                </Text>
              </Text>
              {summary.my_review.endorsements.length > 0 ? (
                <View style={[styles.badgesWrap, { marginTop: 8 }]}>
                  {summary.my_review.endorsements.map((b) => (
                    <View key={b} style={[styles.badgePill, { backgroundColor: theme.light, borderColor: theme.primary }]}>
                      <Text style={[styles.badgeText, { color: theme.primary }]}>{b}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {summary.my_review.notes ? (
                <Text style={styles.notesPreview}>&ldquo;{summary.my_review.notes}&rdquo;</Text>
              ) : null}
            </View>
          )}

          {/* Partner's Review (if submitted) */}
          {summary.partner_review ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{summary.partner?.name}&apos;s Feedback</Text>
              <Text style={styles.submittedMeta}>
                Rated your pace:{' '}
                <Text style={styles.boldText}>{summary.partner_review.pace_accuracy.replace('_', ' ')}</Text>
              </Text>
              {summary.partner_review.endorsements.length > 0 ? (
                <View style={[styles.badgesWrap, { marginTop: 8 }]}>
                  {summary.partner_review.endorsements.map((b) => (
                    <View key={b} style={styles.badgePill}>
                      <Text style={styles.badgeText}>{b}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Post-Run Cafe Perk Voucher */}
          <View style={styles.voucherSection}>
            <Text style={styles.voucherHeading}>POST-RUN CAFE PERK</Text>
            {summary.voucher ? (
              <QrVoucherCard voucher={summary.voucher} onRedeemed={handleVoucherRedeemed} />
            ) : summary.nearby_cafe ? (
              <View style={styles.perkPreviewCard}>
                <Text style={styles.perkPreviewTitle}>
                  Nearby Partner: {summary.nearby_cafe.name} ({summary.nearby_cafe.distance_km} km)
                </Text>
                <Text style={styles.perkPreviewSub}>
                  Submit your post-run review above to unlock your {summary.nearby_cafe.discount_pct}% QR voucher!
                </Text>
              </View>
            ) : (
              <View style={styles.perkPreviewCard}>
                <Text style={styles.perkPreviewTitle}>No Partner Cafe Within 2 km</Text>
                <Text style={styles.perkPreviewSub}>
                  Try meeting near Nehru Park, Lodhi Gardens, Hauz Khas, or Connaught Place next time to unlock 15% off coffee perks.
                </Text>
              </View>
            )}
          </View>
          {summary.my_review&&summary.partner&&<Pressable onPress={()=>setAgain(true)} style={[styles.primaryBtn,{backgroundColor:theme.primary}]}><Text style={styles.primaryBtnText}>Invite to run again</Text></Pressable>}
          {again&&summary.partner&&<SendInviteModal visible runner={summary.partner} previous={summary.invite} initialMeetingSpot={summary.invite.meeting_spot_name} initialDistanceKm={summary.invite.planned_distance_km} onClose={()=>setAgain(false)} onSuccess={()=>router.replace('/invites')}/>}
        </ScrollView>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.paper,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 28, letterSpacing: -1,
    fontWeight: '900',
    color: palette.ink,
    marginTop: 2,
  },
  closeBtn: {
    backgroundColor: palette.paper, borderRadius: 24, padding: 12,
  },
  closeBtnText: {
    fontSize: 20,
    color: palette.muted,
    fontWeight: '700',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    color: palette.muted,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  recapCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 16,
  },
  recapTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  recapPartnerWrap: {
    flex: 1,
  },
  recapLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: palette.muted,
    letterSpacing: 1,
  },
  recapPartnerName: {
    fontSize: 19,
    fontWeight: '900',
    color: palette.ink,
    marginTop: 2,
  },
  recapMeta: {
    fontSize: 12,
    color: palette.muted,
    fontWeight: '600',
    marginTop: 3,
  },
  streakPill: {
    borderRadius: Radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  streakPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.paper,
    borderRadius: 12,
    paddingVertical: 10,
    marginTop: 14,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statKicker: {
    fontSize: 9,
    fontWeight: '800',
    color: palette.muted,
    letterSpacing: 0.6,
  },
  statVal: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.ink,
    marginTop: 3,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: palette.line,
  },
  errorBanner: {
    backgroundColor: '#FEE2E2',
    color: '#B91C1C',
    padding: 12,
    borderRadius: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.ink,
  },
  sectionSub: {
    fontSize: 12,
    color: palette.muted,
    marginTop: 3,
    marginBottom: 10,
  },
  paceRow: {
    flexDirection: 'row',
    gap: 8,
  },
  paceOption: {
    flex: 1,
    backgroundColor: palette.paper,
    borderWidth: 1.5,
    borderColor: palette.line,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  paceIcon: {
    fontSize: 22,
  },
  paceLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: palette.ink,
    marginTop: 4,
  },
  paceSub: {
    fontSize: 10,
    color: palette.muted,
    textAlign: 'center',
    marginTop: 2,
  },
  badgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  badgePill: {
    backgroundColor: palette.paper,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: Radius.button,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.secondary,
  },
  badgeTextActive: {
    color: '#FFFFFF',
  },
  notesInput: {
    backgroundColor: palette.paper,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: palette.ink,
    minHeight: 72,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  primaryBtn: {
    borderRadius: Radius.button,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  submittedMeta: {
    fontSize: 13,
    color: palette.secondary,
    marginTop: 6,
  },
  boldText: {
    fontWeight: '800',
    color: palette.ink,
  },
  notesPreview: {
    marginTop: 8,
    fontSize: 13,
    fontStyle: 'italic',
    color: palette.secondary,
  },
  voucherSection: {
    gap: 8,
  },
  voucherHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: palette.muted,
    letterSpacing: 1.2,
    marginLeft: 4,
  },
  perkPreviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 16,
  },
  perkPreviewTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.ink,
  },
  perkPreviewSub: {
    fontSize: 12,
    color: palette.muted,
    marginTop: 4,
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.85,
  },
});
