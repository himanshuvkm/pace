import { pace as palette } from '@/constants/pace';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Radius } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useRunMode } from '@/context/mode-context';
import { useUserLocation } from '@/hooks/use-user-location';
import { useRealtimeChat } from '@/hooks/use-realtime-chat';
import { apiClient } from '@/api/client';
import { RendezvousContract } from '@/types/invite';
import { SafetyBeaconModal } from '@/components/safety-beacon-modal';

const QUICK_PROMPTS = [
  "I've arrived at the spot!",
  'Wearing black shorts and a running cap.',
  'Running 5 minutes behind schedule.',
  'Pace feels great today! Ready when you are.',
  'Excited for post-run coffee!',
];

export default function ChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { theme } = useRunMode();
  const { coords } = useUserLocation();

  const [invite, setInvite] = useState<RendezvousContract | null>(null);
  const [inputText, setInputText] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [beaconVisible, setBeaconVisible] = useState(false);

  const flatListRef = useRef<FlatList>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hook up real-time WebSockets
  const {
    messages,
    loading,
    isConnected,
    partnerTyping,
    sendMessage,
    sendTyping,
    sendShareLocation,
    markAsRead,
  } = useRealtimeChat({ inviteId: id });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!id) return;
      try {
        const res = await apiClient<{ invites: RendezvousContract[] }>('/api/invites?filter=all');
        if (!cancelled) {
          const current = res.invites.find((i) => i.id === id) || null;
          setInvite(current);
        }
      } catch {
        // ignore
      }
    }
    void load();
    markAsRead();
    return () => {
      cancelled = true;
    };
  }, [id, markAsRead]);

  // Handle typing input with debounce
  const handleInputChange = (text: string) => {
    setInputText(text);

    sendTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      sendTyping(false);
    }, 2000);
  };

  const handleSend = async (contentToSend?: string) => {
    const text = (contentToSend ?? inputText).trim();
    if (!text || !id) return;

    if (!contentToSend) setInputText('');
    sendTyping(false);
    await sendMessage(text);
  };

  const handleShareLocation = async () => {
    await sendShareLocation(coords.lat, coords.lng);
  };

  const handleOpenDirections = () => {
    if (!invite) return;
    const { meeting_lat: lat, meeting_lng: lng, meeting_spot_name: spotName } = invite;
    const url = Platform.select({
      ios: `maps:0,0?q=${encodeURIComponent(spotName)}@${lat},${lng}`,
      android: `geo:0,0?q=${lat},${lng}(${encodeURIComponent(spotName)})`,
      default: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    });
    void Linking.openURL(url).catch(() => {
      void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
    });
  };

  const isSender = invite?.sender_id === user?.id;
  const partner = isSender ? invite?.receiver : invite?.sender;
  const myArrival = isSender ? invite?.sender_arrived : invite?.receiver_arrived;
  const partnerArrival = isSender ? invite?.receiver_arrived : invite?.sender_arrived;

  const handleArrivalCheckIn = async () => {
    if (!id || checkingIn) return;
    setCheckingIn(true);
    try {
      await apiClient(`/api/invites/${id}/arrive`, { method: 'POST' });
      const res = await apiClient<{ invites: RendezvousContract[] }>('/api/invites?filter=all');
      const current = res.invites.find((i) => i.id === id) || null;
      setInvite(current);
    } catch {
      // ignore
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Chat Navigation Header */}
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>←</Text>
        </Pressable>

        <View style={styles.partnerInfo}>
          <Text style={styles.partnerName}>{partner?.name || 'Run partner'}</Text>
          <View style={styles.connStatusRow}>
            <View style={[styles.connDot, { backgroundColor: isConnected ? '#10B981' : '#F59E0B' }]} />
            <Text style={[styles.statusIndicator, { color: isConnected ? '#059669' : '#D97706' }]}>
              {isConnected ? 'Connected' : 'Connecting...'}
            </Text>
          </View>
        </View>

        {/* 1-Tap Safety Beacon Trigger */}
        <Pressable
          accessibilityRole="button"
          onPress={() => setBeaconVisible(true)}
          style={styles.beaconHeaderBtn}>
          <Text style={styles.beaconHeaderText}>Safety beacon</Text>
        </Pressable>
      </View>

      {/* Pinned Rendezvous Summary Banner */}
      {invite ? (
        <View style={[styles.contractBanner, { borderColor: theme.light }]}>
          <View style={styles.bannerRow}>
            <View style={styles.bannerInfoCol}>
              <Text style={styles.bannerItem}>
                {invite.target_date} · {invite.target_time} ({invite.planned_distance_km} km)
              </Text>
              <Text style={styles.bannerItem}>{invite.meeting_spot_name}</Text>
            </View>

            {/* Direct Route Directions Link */}
            <Pressable
              accessibilityRole="button"
              onPress={handleOpenDirections}
              style={[styles.directionsBtn, { borderColor: theme.primary }]}>
              <Text style={[styles.directionsBtnText, { color: theme.primary }]}>Directions</Text>
            </Pressable>
          </View>

          {invite.post_run_plan ? (
            <Text style={styles.bannerPostPlan}>{invite.post_run_plan}</Text>
          ) : null}

          {/* Arrival Status & Check-In Row */}
          <View style={styles.arrivalStatusRow}>
            {invite.status!=='completed'&&<Pressable style={{minHeight:44,justifyContent:'center'}} onPress={()=>router.push({pathname:'/run/complete/[id]',params:{id}})}><Text style={{color:theme.primary,fontFamily:'Outfit_600SemiBold'}}>Finish run</Text></Pressable>}
            {partnerArrival ? (
              <Text style={styles.partnerArrivalText}>
                {partner?.name} has arrived at the spot!
              </Text>
            ) : null}

            {myArrival ? (
              <Text style={styles.checkedInBadge}>✓ You checked in at spot</Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={handleArrivalCheckIn}
                disabled={checkingIn}
                style={[styles.inlineCheckInBtn, { backgroundColor: theme.primary }]}>
                {checkingIn ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.inlineCheckInText}>Check in</Text>
                )}
              </Pressable>
            )}
          </View>
        </View>
      ) : null}

      {/* Message Stream */}
      {loading ? (
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messageList}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => {
            const isMe = item.sender_id === user?.id;
            let timeStr = item.sent_at;
            if (item.sent_at !== 'Just now') {
              try {
                timeStr = new Date(item.sent_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                });
              } catch {
                timeStr = item.sent_at;
              }
            }

            const isLocationSnippet = item.content.includes('Live GPS Location:') || item.content.includes('My Live Location:');

            return (
              <View style={[styles.bubbleWrapper, isMe ? styles.myWrapper : styles.partnerWrapper]}>
                <View
                  style={[
                    styles.bubble,
                    isMe
                      ? [styles.myBubble, { backgroundColor: theme.primary }]
                      : styles.partnerBubble,
                    isLocationSnippet && styles.locationSnippetBubble,
                  ]}>
                  {isLocationSnippet ? (
                    <View style={styles.locationSnippetContent}>
                      <Text style={[styles.locationSnippetTitle, isMe && styles.myMessageText]}>
                        Live GPS Pin Shared
                      </Text>
                      <Pressable
                        onPress={() => {
                          const urlMatch = item.content.match(/https:\/\/\S+/);
                          if (urlMatch) void Linking.openURL(urlMatch[0]);
                        }}
                        style={[styles.locationSnippetLinkBtn, { backgroundColor: isMe ? 'rgba(255,255,255,0.2)' : palette.line }]}>
                        <Text style={[styles.locationSnippetLinkText, isMe && styles.myMessageText]}>
                          View Pin on Map →
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text style={[styles.messageText, isMe && styles.myMessageText]}>
                      {item.content}
                    </Text>
                  )}
                  <Text style={[styles.timestamp, isMe && styles.myTimestamp]}>{timeStr}</Text>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyMessages}>
              <Text style={styles.emptyIcon}></Text>
              <Text style={styles.emptyTitle}>Plan your run together</Text>
              <Text style={styles.emptySubtitle}>
                You’re running together! Say hello and confirm where to meet.
              </Text>
            </View>
          }
        />
      )}

      {/* Typing Indicator */}
      {partnerTyping?.isTyping && (
        <View style={styles.typingIndicatorRow}>
          <Text style={styles.typingIndicatorText}>
            ● {partnerTyping.name || 'Partner'} is typing...
          </Text>
        </View>
      )}

      {/* In-Chat Action Bar (Share Location & Quick Prompts) */}
      <View style={styles.actionBar}>
        <Pressable
          accessibilityRole="button"
          onPress={handleShareLocation}
          style={[styles.shareLocationBtn, { borderColor: theme.primary }]}>
          <Text style={[styles.shareLocationText, { color: theme.primary }]}>
            Share GPS Location
          </Text>
        </Pressable>

        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={QUICK_PROMPTS}
          keyExtractor={(item) => item}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => handleSend(item)}
              style={styles.promptChip}>
              <Text style={styles.promptText}>{item}</Text>
            </Pressable>
          )}
        />
      </View>

      {/* Input Bar */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={inputText}
          onChangeText={handleInputChange}
          placeholder="Type a message..."
          placeholderTextColor="#94A3B8"
          multiline
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => handleSend()}
          disabled={!inputText.trim()}
          style={[
            styles.sendBtn,
            { backgroundColor: theme.primary },
            !inputText.trim() && styles.sendBtnDisabled,
          ]}>
          <Text style={styles.sendBtnText}>↑</Text>
        </Pressable>
      </View>

      {/* Safety Beacon Modal */}
      {invite ? (
        <SafetyBeaconModal
          visible={beaconVisible}
          onClose={() => setBeaconVisible(false)}
          partnerName={partner?.name}
          meetingSpot={invite.meeting_spot_name}
          meetingTime={invite.target_time}
          targetDate={invite.target_date}
          lat={invite.meeting_lat}
          lng={invite.meeting_lng}
        />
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
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  backBtn: {
    padding: 12,
    borderRadius: Radius.button,
    backgroundColor: palette.paper,
  },
  backBtnText: {
    fontSize: 18,
    color: palette.ink,
    fontWeight: '800',
  },
  partnerInfo: {
    flex: 1,
    marginLeft: 12,
  },
  partnerName: {
    fontSize: 20, letterSpacing: -0.6,
    fontWeight: '800',
    color: palette.ink,
  },
  connStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
    gap: 5,
  },
  connDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusIndicator: {
    fontSize: 11,
    fontWeight: '700',
  },
  beaconHeaderBtn: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: Radius.button,
  },
  beaconHeaderText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '800',
  },
  contractBanner: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: palette.line,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  bannerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bannerInfoCol: {
    flex: 1,
    marginRight: 8,
  },
  bannerItem: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.secondary,
    lineHeight: 18,
  },
  directionsBtn: {
    borderWidth: 1.5,
    borderRadius: Radius.button,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: palette.paper,
  },
  directionsBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  bannerPostPlan: {
    fontSize: 11,
    color: palette.muted,
    marginTop: 4,
    fontWeight: '600',
  },
  arrivalStatusRow: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  partnerArrivalText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  checkedInBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  inlineCheckInBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.button,
  },
  inlineCheckInText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  loaderCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageList: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bubbleWrapper: {
    marginVertical: 4,
    flexDirection: 'row',
  },
  myWrapper: {
    justifyContent: 'flex-end',
  },
  partnerWrapper: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '80%',
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  myBubble: {
    borderBottomRightRadius: 4,
  },
  partnerBubble: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: palette.line,
    borderBottomLeftRadius: 4,
  },
  locationSnippetBubble: {
    minWidth: 200,
  },
  locationSnippetContent: {
    gap: 6,
  },
  locationSnippetTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: palette.ink,
  },
  locationSnippetLinkBtn: {
    borderRadius: Radius.button,
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  locationSnippetLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.ink,
  },
  messageText: {
    fontSize: 14,
    color: palette.ink,
    lineHeight: 20,
  },
  myMessageText: {
    color: '#FFFFFF',
  },
  timestamp: {
    fontSize: 10,
    color: palette.muted,
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  myTimestamp: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  emptyMessages: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 80,
    paddingHorizontal: 32,
  },
  emptyIcon: {
    fontSize: 36,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.ink,
    marginTop: 10,
  },
  emptySubtitle: {
    fontSize: 13,
    color: palette.muted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  typingIndicatorRow: {
    paddingHorizontal: 18,
    paddingVertical: 4,
  },
  typingIndicatorText: {
    fontSize: 12,
    color: '#10B981',
    fontWeight: '700',
    fontStyle: 'italic',
  },
  actionBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: palette.line,
    paddingVertical: 6,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  shareLocationBtn: {
    borderWidth: 1,
    borderRadius: Radius.button,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
    backgroundColor: palette.paper,
  },
  shareLocationText: {
    fontSize: 12,
    fontWeight: '800',
  },
  promptChip: {
    backgroundColor: palette.paper,
    borderRadius: Radius.button,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 6,
  },
  promptText: {
    fontSize: 12,
    color: palette.secondary,
    fontWeight: '600',
  },
  inputBar: {
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: palette.line,
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: palette.paper,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 14,
    maxHeight: 100,
    color: palette.ink,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
  sendBtnText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
});
