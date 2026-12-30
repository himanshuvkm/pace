import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';

import { apiClient, resolveAssetUrl } from '@/api/client';
import { TabHeader } from '@/components/tab-header';
import { space, type } from '@/constants/pace';
import { useAuth } from '@/context/auth-context';
import { useRunMode } from '@/context/mode-context';
import type { RendezvousContract } from '@/types/invite';

export default function Messages() {
  const { user } = useAuth();
  const { colors } = useRunMode();
  const [threads, setThreads] = useState<RendezvousContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);

  const refresh = useCallback(() => {
    const id = ++request.current;
    setLoading(true);
    setFailed(false);
    apiClient<{ invites: RendezvousContract[] }>('/api/invites?filter=all')
      .then(({ invites }) => {
        if (id !== request.current) return;
        setThreads(invites
          .filter(({ status }) => ['accepted', 'arrived_at_spot', 'completed'].includes(status))
          .sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed')));
      })
      .catch(() => { if (id === request.current) setFailed(true); })
      .finally(() => { if (id === request.current) setLoading(false); });
  }, []);

  useFocusEffect(useCallback(() => {
    refresh();
    return () => { request.current++; };
  }, [refresh]));

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <TabHeader title="Messages" />
      <FlatList
        data={threads}
        keyExtractor={item => item.id}
        contentContainerStyle={{ paddingHorizontal: space.page, paddingBottom: 32 }}
        refreshing={loading && threads.length > 0}
        onRefresh={refresh}
        ListHeaderComponent={failed ? (
          <Pressable accessibilityRole="button" onPress={refresh}>
            <Text style={{ paddingVertical: 16, color: colors.accent }}>Couldn’t refresh messages. Tap to retry.</Text>
          </Pressable>
        ) : undefined}
        ListEmptyComponent={loading ? <ActivityIndicator color={colors.accent} /> : failed ? undefined : (
          <Text style={{ color: colors.muted, fontFamily: type.body, fontSize: 16 }}>
            Chats appear here when you or a running partner accepts an invite.
          </Text>
        )}
        renderItem={({ item }) => {
          const partner = item.sender_id === user?.id ? item.receiver : item.sender;
          const name = partner?.name || 'Running partner';
          const avatar = resolveAssetUrl(partner?.avatar_url);
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
              style={({ pressed }) => ({
                flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16,
                borderBottomWidth: 1, borderColor: colors.line, opacity: pressed ? 0.6 : 1,
              })}>
              <View style={{ width: 48, height: 48, borderRadius: 24, overflow: 'hidden',
                alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mist }}>
                {avatar ? <Image source={avatar} style={{ width: 48, height: 48 }} /> :
                  <Text style={{ fontFamily: type.label, fontSize: 20, color: colors.accent }}>{name[0]}</Text>}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: type.label, fontSize: 18 }}>{name}</Text>
                <Text numberOfLines={1} style={{ color: colors.secondary }}>{item.meeting_spot_name}</Text>
                <Text style={{ color: colors.muted }}>{item.target_date} · {item.target_time}{item.status === 'completed' ? ' · Completed' : ''}</Text>
              </View>
              <Text style={{ color: colors.muted, fontSize: 24 }}>›</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
