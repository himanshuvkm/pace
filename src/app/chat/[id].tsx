import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { useRunMode } from '@/context/mode-context';
import { apiClient } from '@/api/client';
import { ChatMessage } from '@/types/chat';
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
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { theme } = useRunMode();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [invite, setInvite] = useState<RendezvousContract | null>(null);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [beaconVisible, setBeaconVisible] = useState(false);

  const flatListRef = useRef<FlatList>(null);

  const isSender = invite?.sender_id === user?.id;
  const myArrival = isSender ? invite?.sender_arrived : invite?.receiver_arrived;
  const partnerArrival = isSender ? invite?.receiver_arrived : invite?.sender_arrived;

  const handleArrivalCheckIn = async () => {
    if (!id || checkingIn) return;
    setCheckingIn(true);
    try {
      await apiClient(`/api/invites/${id}/arrive`, { method: 'POST' });
      const invitesRes = await apiClient<{ invites: RendezvousContract[] }>(
        '/api/invites?filter=all'
      );
      const currentInvite = invitesRes.invites.find((i) => i.id === id) || null;
      setInvite(currentInvite);
    } catch {
      // ignore
    } finally {
      setCheckingIn(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!id) return;
      try {
        const invitesRes = await apiClient<{ invites: RendezvousContract[] }>(
          '/api/invites?filter=all'
        );
        if (!cancelled) {
          const currentInvite = invitesRes.invites.find((i) => i.id === id) || null;
          setInvite(currentInvite);
        }

        const msgsRes = await apiClient<{ messages: ChatMessage[] }>(`/api/chats/${id}`);
        if (!cancelled) {
          setMessages(msgsRes.messages || []);
        }
      } catch {
        // Handle error gracefully
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    const interval = setInterval(() => {
      void load();
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [id]);

  const handleSend = async (contentToSend?: string) => {
    const text = (contentToSend ?? inputText).trim();
    if (!text || !id || sending) return;

    setInputText('');
    setSending(true);

    const tempId = `temp-${messages.length + 1}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      invite_id: id,
      sender_id: user?.id || '',
      content: text,
      sent_at: 'Just now',
      sender_name: user?.name,
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const res = await apiClient<{ message: ChatMessage }>(`/api/chats/${id}`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      });
      setMessages((prev) => prev.map((m) => (m.id === tempId ? res.message : m)));
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
    } finally {
      setSending(false);
    }
  };

  const partner =
    invite?.sender_id === user?.id ? invite?.receiver : invite?.sender;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Chat Navigation Header */}
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>←</Text>
        </Pressable>

        <View style={styles.partnerInfo}>
          <Text style={styles.partnerName}>{partner?.name || 'Rendezvous Partner'}</Text>
          <Text style={styles.statusIndicator}>● Active Coordination</Text>
        </View>

        {/* 1-Tap Safety Beacon Trigger */}
        <Pressable
          accessibilityRole="button"
          onPress={() => setBeaconVisible(true)}
          style={styles.beaconHeaderBtn}>
          <Text style={styles.beaconHeaderText}>🚨 Beacon</Text>
        </Pressable>
      </View>

      {/* Rendezvous Contract Banner */}
      {invite ? (
        <View style={[styles.contractBanner, { borderColor: theme.light }]}>
          <View style={styles.bannerRow}>
            <Text style={styles.bannerItem}>
              📅 {invite.target_date} · {invite.target_time}
            </Text>
            <Text style={styles.bannerItem}>📍 {invite.meeting_spot_name}</Text>
          </View>
          {invite.post_run_plan ? (
            <Text style={styles.bannerPostPlan}>☕ {invite.post_run_plan}</Text>
          ) : null}

          {/* Arrival Status & Check-In Row */}
          <View style={styles.arrivalStatusRow}>
            {partnerArrival ? (
              <Text style={styles.partnerArrivalText}>
                🎉 {partner?.name} has arrived at the spot!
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
                  <Text style={styles.inlineCheckInText}>📍 Check In: I&apos;ve Arrived</Text>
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

            return (
              <View style={[styles.bubbleWrapper, isMe ? styles.myWrapper : styles.partnerWrapper]}>
                <View
                  style={[
                    styles.bubble,
                    isMe
                      ? [styles.myBubble, { backgroundColor: theme.primary }]
                      : styles.partnerBubble,
                  ]}>
                  <Text style={[styles.messageText, isMe && styles.myMessageText]}>
                    {item.content}
                  </Text>
                  <Text style={[styles.timestamp, isMe && styles.myTimestamp]}>{timeStr}</Text>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyMessages}>
              <Text style={styles.emptyIcon}>💬</Text>
              <Text style={styles.emptyTitle}>Chat Unlocked!</Text>
              <Text style={styles.emptySubtitle}>
                Your rendezvous is accepted. Coordinate meeting details, apparel colors, and exact spots.
              </Text>
            </View>
          }
        />
      )}

      {/* Quick Prompts Bar */}
      <View style={styles.quickPrompts}>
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
          onChangeText={setInputText}
          placeholder="Type a message..."
          placeholderTextColor="#94A3B8"
          multiline
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => handleSend()}
          disabled={!inputText.trim() || sending}
          style={[
            styles.sendBtn,
            { backgroundColor: theme.primary },
            (!inputText.trim() || sending) && styles.sendBtnDisabled,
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
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  backBtnText: {
    fontSize: 18,
    color: '#0F172A',
    fontWeight: '800',
  },
  partnerInfo: {
    flex: 1,
    marginLeft: 12,
  },
  partnerName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  statusIndicator: {
    fontSize: 11,
    color: '#10B981',
    fontWeight: '700',
    marginTop: 2,
  },
  beaconHeaderBtn: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  beaconHeaderText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '800',
  },
  contractBanner: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  bannerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  bannerItem: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  bannerPostPlan: {
    fontSize: 11,
    color: '#64748B',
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
    borderRadius: 10,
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
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  myBubble: {
    borderBottomRightRadius: 4,
  },
  partnerBubble: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 14,
    color: '#0F172A',
    lineHeight: 20,
  },
  myMessageText: {
    color: '#FFFFFF',
  },
  timestamp: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  myTimestamp: {
    color: 'rgba(255, 255, 255, 0.75)',
  },
  emptyMessages: {
    alignItems: 'center',
    padding: 32,
    marginTop: 40,
  },
  emptyIcon: {
    fontSize: 36,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 10,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  quickPrompts: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  promptChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginHorizontal: 4,
  },
  promptText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  input: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxHeight: 100,
    fontSize: 14,
    color: '#0F172A',
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
  sendBtnText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
  },
});
