import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Radius } from '@/constants/theme';
import { RendezvousContract } from '@/types/invite';
import { useRunMode } from '@/context/mode-context';
import { useAuth } from '@/context/auth-context';
import { useUserLocation } from '@/hooks/use-user-location';
import { apiClient } from '@/api/client';
import { SafetyBeaconModal } from '@/components/safety-beacon-modal';

function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export default function InvitesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { theme } = useRunMode();
  const { coords, isGpsActive } = useUserLocation();

  const [invites, setInvites] = useState<RendezvousContract[]>([]);
  const [filter, setFilter] = useState<'incoming' | 'outgoing'>('incoming');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);

  const [activeBeaconInvite, setActiveBeaconInvite] = useState<RendezvousContract | null>(null);

  const fetchInvites = useCallback(async () => {
    try {
      const res = await apiClient<{ invites: RendezvousContract[] }>(
        `/api/invites?filter=${filter}`
      );
      setInvites(res.invites || []);
    } catch {
      // Handle error gracefully
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useFocusEffect(
    useCallback(() => {
      void fetchInvites();
    }, [fetchInvites])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchInvites();
  };

  const handleUpdateStatus = async (
    inviteId: string,
    status: 'accepted' | 'declined' | 'completed' | 'arrived_at_spot'
  ) => {
    try {
      await apiClient(`/api/invites/${inviteId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      fetchInvites();
    } catch {
      // Handle error gracefully
    }
  };

  const handleArrivalCheckIn = async (inviteId: string) => {
    setCheckingInId(inviteId);
    try {
      await apiClient(`/api/invites/${inviteId}/arrive`, {
        method: 'POST',
      });
      fetchInvites();
    } catch {
      // Handle error gracefully
    } finally {
      setCheckingInId(null);
    }
  };

  const getStatusBadge = (status: RendezvousContract['status']) => {
    switch (status) {
      case 'accepted':
        return { label: 'ACCEPTED', bg: '#ECFDF5', text: '#059669', border: '#10B981' };
      case 'arrived_at_spot':
        return { label: 'ARRIVED AT SPOT', bg: '#EFF6FF', text: '#2563EB', border: '#3B82F6' };
      case 'declined':
        return { label: 'DECLINED', bg: '#F1F5F9', text: '#64748B', border: '#CBD5E1' };
      case 'completed':
        return { label: 'COMPLETED', bg: '#F5F3FF', text: '#7C3AED', border: '#8B5CF6' };
      default:
        return { label: 'PENDING PROPOSAL', bg: '#FEF3C7', text: '#D97706', border: '#F59E0B' };
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={[styles.kicker, { color: theme.primary }]}>RENDEZVOUS INBOX</Text>
        <Text style={styles.title}>Run Proposals</Text>

        {/* Incoming vs Outgoing Tabs */}
        <View style={styles.segmentedControl}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setFilter('incoming')}
            style={[styles.segmentBtn, filter === 'incoming' && styles.segmentBtnActive]}>
            <Text style={[styles.segmentText, filter === 'incoming' && styles.segmentTextActive]}>
              📥 Incoming
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setFilter('outgoing')}
            style={[styles.segmentBtn, filter === 'outgoing' && styles.segmentBtnActive]}>
            <Text style={[styles.segmentText, filter === 'outgoing' && styles.segmentTextActive]}>
              📤 Outgoing
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Main List */}
      {loading ? (
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          data={invites}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.primary}
            />
          }
          renderItem={({ item }) => {
            const isSender = item.sender_id === user?.id;
            const partner = isSender ? item.receiver : item.sender;
            const statusStyle = getStatusBadge(item.status);
            const isAccepted = item.status === 'accepted';
            const isArrived = item.status === 'arrived_at_spot';
            const isActiveRun = isAccepted || isArrived;
            const isPending = item.status === 'pending';

            const myArrival = isSender ? item.sender_arrived : item.receiver_arrived;
            const partnerArrival = isSender ? item.receiver_arrived : item.sender_arrived;

            const distMeters = getDistanceMeters(
              coords.lat,
              coords.lng,
              item.meeting_lat,
              item.meeting_lng
            );
            const inGeofence = distMeters <= 100;

            return (
              <View style={styles.contractCard}>
                {/* Card Header */}
                <View style={styles.cardHeader}>
                  <View>
                    <Text style={styles.partnerName}>
                      {filter === 'incoming' ? `From: ${partner?.name}` : `To: ${partner?.name}`}
                    </Text>
                    <Text style={styles.modeTag}>
                      {item.run_mode === 'pace_partner' ? '⚡ Pace Partner' : '❤️ Running Date'}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
                    <Text style={[styles.statusText, { color: statusStyle.text }]}>
                      {statusStyle.label}
                    </Text>
                  </View>
                </View>

                {/* 5-Point Contract Summary */}
                <View style={styles.contractDetails}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailIcon}>📅</Text>
                    <Text style={styles.detailValue}>
                      {item.target_date} at {item.target_time}
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailIcon}>📍</Text>
                    <Text style={styles.detailValue}>{item.meeting_spot_name}</Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailIcon}>🏃</Text>
                    <Text style={styles.detailValue}>{item.planned_distance_km} km rendezvous run</Text>
                  </View>

                  {item.post_run_plan ? (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailIcon}>☕</Text>
                      <Text style={styles.detailValue}>{item.post_run_plan}</Text>
                    </View>
                  ) : null}

                  {item.route ? (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailIcon}>🗺️</Text>
                      <Text style={styles.detailValue}>
                        Route: {item.route.title} ({item.route.distance_km} km)
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* GPS Geofence Check-In & Arrival Banner */}
                {isActiveRun ? (
                  <View style={styles.geofenceBox}>
                    <View style={styles.geofenceHeader}>
                      <Text style={styles.geofenceTitle}>
                        {inGeofence ? '🎯 WITHIN 100M GEOFENCE' : '📍 MEETING SPOT PROXIMITY'}
                      </Text>
                      <Text style={styles.geofenceDist}>
                        {isGpsActive ? (distMeters < 1000 ? `${distMeters} m away` : `${(distMeters / 1000).toFixed(1)} km away`) : 'GPS Inactive'}
                      </Text>
                    </View>

                    {/* Partner Arrival Alert */}
                    {partnerArrival ? (
                      <View style={styles.partnerArrivedBadge}>
                        <Text style={styles.partnerArrivedText}>
                          🎉 {partner?.name || 'Partner'} has arrived at the spot!
                        </Text>
                      </View>
                    ) : null}

                    {/* Check-In CTA */}
                    {myArrival ? (
                      <View style={styles.alreadyArrivedChip}>
                        <Text style={styles.alreadyArrivedText}>✓ You are checked in at the spot</Text>
                      </View>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleArrivalCheckIn(item.id)}
                        disabled={checkingInId === item.id}
                        style={[
                          styles.checkInBtn,
                          inGeofence && { backgroundColor: theme.primary },
                        ]}>
                        {checkingInId === item.id ? (
                          <ActivityIndicator color="#FFFFFF" size="small" />
                        ) : (
                          <Text style={[styles.checkInBtnText, inGeofence && styles.checkInBtnTextActive]}>
                            {inGeofence ? '✓ Check In (In Geofence)' : "📍 I've Arrived at the Spot"}
                          </Text>
                        )}
                      </Pressable>
                    )}
                  </View>
                ) : null}

                {/* Interactive Action Buttons */}
                {filter === 'incoming' && isPending ? (
                  <View style={styles.actionsRow}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => handleUpdateStatus(item.id, 'accepted')}
                      style={[styles.acceptBtn, { backgroundColor: theme.primary }]}>
                      <Text style={styles.acceptBtnText}>✓ Accept Rendezvous</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => handleUpdateStatus(item.id, 'declined')}
                      style={styles.declineBtn}>
                      <Text style={styles.declineBtnText}>Decline</Text>
                    </Pressable>
                  </View>
                ) : null}

                {isActiveRun ? (
                  <View style={styles.acceptedActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push(`/chat/${item.id}` as any)}
                      style={[styles.chatBtn, { backgroundColor: theme.primary }]}>
                      <Text style={styles.chatBtnText}>💬 Coordination Chat</Text>
                    </Pressable>

                    <View style={styles.secondaryRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setActiveBeaconInvite(item)}
                        style={styles.beaconBtn}>
                        <Text style={styles.beaconBtnText}>🚨 Safety Beacon</Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.push(`/run/complete/${item.id}` as any)}
                        style={styles.completeBtn}>
                        <Text style={styles.completeBtnText}>✓ Complete Run</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {item.status === 'completed' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(`/run/complete/${item.id}` as any)}
                    style={[styles.perkBtn, { borderColor: theme.primary, backgroundColor: theme.light }]}>
                    <Text style={[styles.perkBtnText, { color: theme.primary }]}>
                      ☕ Review Partner & Cafe QR Perk
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyIcon}>📬</Text>
              <Text style={styles.emptyTitle}>
                {filter === 'incoming' ? 'No incoming proposals' : 'No outgoing proposals'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {filter === 'incoming'
                  ? 'Runners nearby will send you rendezvous invites matching your pace and mode.'
                  : 'Explore runners in the Discover tab and propose your first structured run!'}
              </Text>
            </View>
          }
        />
      )}

      {/* Safety Beacon Modal */}
      {activeBeaconInvite ? (
        <SafetyBeaconModal
          visible={!!activeBeaconInvite}
          onClose={() => setActiveBeaconInvite(null)}
          inviteId={activeBeaconInvite.id}
          partnerName={filter === 'incoming' ? activeBeaconInvite.sender?.name : activeBeaconInvite.receiver?.name}
          meetingSpot={activeBeaconInvite.meeting_spot_name}
          meetingTime={activeBeaconInvite.target_time}
          targetDate={activeBeaconInvite.target_date}
          lat={activeBeaconInvite.meeting_lat}
          lng={activeBeaconInvite.meeting_lng}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: Radius.control,
    padding: 3,
    marginTop: 12,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radius.button,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  segmentTextActive: {
    color: '#0F172A',
  },
  loaderCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: 16,
    paddingBottom: 80,
  },
  contractCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginVertical: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  partnerName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  modeTag: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  contractDetails: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    marginBottom: 8,
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailIcon: {
    fontSize: 14,
    marginRight: 8,
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    flex: 1,
  },
  geofenceBox: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  geofenceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  geofenceTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534',
    letterSpacing: 0.8,
  },
  geofenceDist: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  partnerArrivedBadge: {
    backgroundColor: '#DCFCE7',
    padding: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  partnerArrivedText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
    textAlign: 'center',
  },
  alreadyArrivedChip: {
    backgroundColor: '#E2E8F0',
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  alreadyArrivedText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  checkInBtn: {
    backgroundColor: '#0F172A',
    paddingVertical: 10,
    borderRadius: Radius.button,
    alignItems: 'center',
  },
  checkInBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  checkInBtnTextActive: {
    color: '#FFFFFF',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  acceptBtn: {
    flex: 2,
    borderRadius: Radius.button,
    paddingVertical: 11,
    alignItems: 'center',
  },
  acceptBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  declineBtn: {
    flex: 1,
    borderRadius: Radius.button,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  declineBtnText: {
    color: '#64748B',
    fontWeight: '700',
    fontSize: 14,
  },
  acceptedActions: {
    gap: 8,
    marginTop: 4,
  },
  chatBtn: {
    borderRadius: Radius.button,
    paddingVertical: 11,
    alignItems: 'center',
  },
  chatBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  beaconBtn: {
    flex: 1,
    borderRadius: Radius.button,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  beaconBtnText: {
    color: '#DC2626',
    fontWeight: '800',
    fontSize: 12,
  },
  completeBtn: {
    flex: 1,
    borderRadius: Radius.button,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  completeBtnText: {
    color: '#475569',
    fontWeight: '700',
    fontSize: 12,
  },
  perkBtn: {
    borderRadius: Radius.button,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  perkBtnText: {
    fontWeight: '800',
    fontSize: 13,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 32,
    alignItems: 'center',
    marginTop: 40,
  },
  emptyIcon: {
    fontSize: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});
