import Icon from '@expo/vector-icons/MaterialIcons';
import { night, pace as palette } from '@/constants/pace';
import { Image } from 'expo-image';
import { cardSurface } from '@/constants/card-surface';
import { SegmentedControl } from '@/components/segmented-control';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList, Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { TabHeader } from '@/components/tab-header';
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

function Countdown({invite}:{invite:RendezvousContract}){
 const {colors}=useRunMode();
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
 const timer=setInterval(()=>setNow(Date.now()),60000);
 return ()=>clearInterval(timer);
 },[]);
 const day=invite.target_date.match(/^\w+, (\w+) (\d+), (\d{4})$/);
 const time=invite.target_time.match(/^(\d+):(\d+) (AM|PM)$/);
 if(!day||!time)return null;
 const month='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(day[1]);
 if(month===-1)return null;
 const start=new Date(+day[3],month,+day[2],+time[1]%12+(time[3]==='PM'?12:0),+time[2]);
 const minutes=Math.ceil((start.getTime()-now)/60000);
 return minutes>0?<Text style={{fontFamily:'Outfit_600SemiBold',color:colors.pine}}>Starts in {minutes>=1440?Math.floor(minutes/1440)+'d ':''}{Math.floor(minutes/60)%24}h {minutes%60}m</Text>:null;
}

export default function InvitesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors, theme } = useRunMode();
  const styles=colors===palette?lightStyles:darkStyles;
  const { coords, isGpsActive } = useUserLocation();

  const [invites, setInvites] = useState<RendezvousContract[]>([]);
  const [filter, setFilter] = useState<'incoming' | 'outgoing'|'upcoming'|'completed'>('incoming');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);

  const [activeBeaconInvite, setActiveBeaconInvite] = useState<RendezvousContract | null>(null);

  const fetchInvites = useCallback(async () => {
    try {
      const res = await apiClient<{ invites: RendezvousContract[] }>(
        `/api/invites?filter=all`
      );
      setInvites(res.invites || []);
    } catch {
      // Handle error gracefully
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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
        return { label: 'DECLINED', bg: palette.paper, text: palette.muted, border: '#CBD5E1' };
      case 'completed':
        return { label: 'COMPLETED', bg: '#F5F3FF', text: '#7C3AED', border: '#8B5CF6' };
      default:
        return { label: 'PENDING', bg: '#FEF3C7', text: '#D97706', border: '#F59E0B' };
    }
  };

  return (
    <View style={styles.container}>
      <TabHeader title="Invites">
        <SegmentedControl
          options={[['incoming', 'Incoming'], ['outgoing', 'Sent'],['upcoming','Upcoming'],['completed','History']]}
          value={filter}
          onChange={setFilter}
        />
      </TabHeader>

      {/* Main List */}
      {loading ? (
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          data={invites.filter(item=>filter==='upcoming'?['accepted','arrived_at_spot'].includes(item.status):filter==='completed'?item.status==='completed':filter==='incoming'?item.receiver_id===user?.id:item.sender_id===user?.id)}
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
                  <View style={{ flex: 1 }}>
                    <Text style={styles.partnerName}>
                      {!isSender ? `From: ${partner?.name}` : `To: ${partner?.name}`}
                    </Text>
                    <Text style={styles.modeTag}>
                      {item.run_mode === 'pace_partner' ? 'Run partner' : 'Run date'}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
                    <Text style={[styles.statusText, { color: statusStyle.text }]}>
                      {statusStyle.label}
                    </Text>
                  </View>
                </View>

                {isActiveRun&&<Countdown invite={item}/>}
                {item.message && <Text style={styles.detailValue}>{item.message}</Text>}
                <View style={styles.contractDetails}>
                  <View style={styles.detailRow}>
                    <Icon name="event" size={18} color={colors.muted}/>
                    <Text style={styles.detailValue}>
                      {item.target_date} at {item.target_time}
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Icon name="location-on" size={18} color={colors.muted}/>
                    <Pressable accessibilityRole="link" style={{flex:1,minHeight:44,justifyContent:'center'}} onPress={()=>Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${item.meeting_lat},${item.meeting_lng}`)}><Text style={[styles.detailValue,{color:colors.accent}]}>{item.meeting_spot_name} ↗</Text></Pressable>
                  </View>

                  <View style={styles.detailRow}>
                    <Icon name="directions-run" size={18} color={colors.muted}/>
                    <Text style={styles.detailValue}>{item.planned_distance_km} km run</Text>
                  </View>

                  {item.post_run_plan ? (
                    <View style={styles.detailRow}>
                      <Icon name="local-cafe" size={18} color={colors.muted}/>
                      <Text style={styles.detailValue}>{item.post_run_plan}</Text>
                    </View>
                  ) : null}

                  {item.route ? (
                    <View style={styles.detailRow}>
                      <Icon name="route" size={18} color={colors.muted}/>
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
                        {inGeofence ? 'WITHIN 100M GEOFENCE' : 'MEETING SPOT PROXIMITY'}
                      </Text>
                      <Text style={styles.geofenceDist}>
                        {isGpsActive ? (distMeters < 1000 ? `${distMeters} m away` : `${(distMeters / 1000).toFixed(1)} km away`) : 'GPS Inactive'}
                      </Text>
                    </View>

                    {/* Partner Arrival Alert */}
                    {partnerArrival ? (
                      <View style={styles.partnerArrivedBadge}>
                        <Text style={styles.partnerArrivedText}>
                          {partner?.name || 'Partner'} has arrived at the spot!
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
                            {inGeofence ? '✓ Check In (In Geofence)' : "I've Arrived at the Spot"}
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
                      <Text style={styles.acceptBtnText}>Accept invite</Text>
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
                      <Text style={styles.chatBtnText}>Message</Text>
                    </Pressable>

                    <View style={styles.secondaryRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setActiveBeaconInvite(item)}
                        style={styles.beaconBtn}>
                        <Text style={styles.beaconBtnText}>Safety beacon</Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.push(`/run/complete/${item.id}` as any)}
                        style={styles.completeBtn}>
                        <Text style={styles.completeBtnText}>Finish run</Text>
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
                      Review Partner & Cafe QR Perk
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Image source={require('../../../assets/images/pace/invites.png')} style={{ width: 28, height: 28 }} />
              </View>
              <Text style={styles.emptyTitle}>
                {filter==='upcoming'?'No confirmed runs':filter==='completed'?'No completed runs':filter === 'incoming' ? 'No invites yet' : 'No invites sent'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {filter === 'incoming'
                  ? 'When a runner invites you, their time and meeting spot will appear here.'
                  : 'Find a runner in Discover and invite them to join you.'}
              </Text>
              <Pressable accessibilityRole="button" onPress={() => router.navigate('/(tabs)')}
                style={({ pressed }) => [styles.discover, pressed && { opacity: 0.8 }]}>
                <Text style={{ color: palette.white, fontWeight: '700' }}>Find a runner  ↗</Text>
              </Pressable>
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
          partnerName={activeBeaconInvite.receiver_id===user?.id ? activeBeaconInvite.sender?.name : activeBeaconInvite.receiver?.name}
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

const makeStyles = (palette:typeof night)=>StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.paper,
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
  contractCard: { ...cardSurface, backgroundColor:palette.white, marginVertical: 6 },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  partnerName: {
    fontSize: 21, letterSpacing: -0.6,
    fontWeight: '800',
    color: palette.ink,
  },
  modeTag: {
    fontSize: 12,
    color: palette.muted,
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
    backgroundColor: palette.paper,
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
    color: palette.secondary,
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
    backgroundColor: palette.line,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  alreadyArrivedText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.secondary,
  },
  checkInBtn: {
    backgroundColor: palette.ink,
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
    backgroundColor: palette.paper,
  },
  declineBtnText: {
    color: palette.muted,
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
    backgroundColor: palette.paper,
  },
  completeBtnText: {
    color: palette.secondary,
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
    backgroundColor: palette.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 32,
    alignItems: 'center',
    marginTop: 40,
  },
  discover: {
    backgroundColor: palette.blue, paddingHorizontal: 22, paddingVertical: 14, borderRadius: 24, marginTop: 20,
  },
  emptyIcon: {
    backgroundColor: palette.lime, padding: 16, borderRadius: 32, marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.ink,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 14,
    color: palette.muted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});

const lightStyles=makeStyles(palette);
const darkStyles=makeStyles(night);
