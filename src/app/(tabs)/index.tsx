import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/context/auth-context';

const colors = { accent: '#6D5CE7', background: '#F8F9FC', surface: '#FFFFFF', text: '#18181B', muted: '#71717A', border: '#E4E4E7' };

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const mode = user?.mode_preference === 'pace_partner' ? 'Pace partner' : user?.mode_preference === 'running_date' ? 'Running date' : 'Both modes';

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>YOUR PACE PROFILE</Text>
      <View style={styles.card}>
        <View style={styles.profile}>
          {user?.avatar_url ? <Image source={{ uri: user.avatar_url }} style={styles.avatar} /> : <View style={styles.avatarFallback}><Text style={styles.initial}>{user?.name?.[0]?.toUpperCase() ?? 'P'}</Text></View>}
          <View style={styles.profileCopy}>
            <Text style={styles.name}>{user?.name ?? 'Runner'}</Text>
            <Text style={styles.email}>{user?.email}</Text>
          </View>
        </View>
        <View style={styles.badge}><Text style={styles.badgeText}>{mode}</Text></View>
        <View style={styles.stats}>
          <Stat label="PACE" value={`${user?.pace_min_per_km ?? '—'} min/km`} />
          <Stat label="DISTANCE" value={`${user?.preferred_distance_km ?? '—'} km`} />
          <Stat label="WHEN" value={user?.preferred_time_slot ?? '—'} />
        </View>
        {user?.running_vibe?.length ? <View style={styles.vibes}><Text style={styles.sectionLabel}>YOUR RUN VIBE</Text><Text style={styles.vibeText}>{user.running_vibe.join(' · ')}</Text></View> : null}
      </View>
      <Pressable accessibilityRole="button" onPress={() => { void logout(); }} style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={styles.stat}><Text style={styles.statLabel}>{label}</Text><Text style={styles.statValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: 20, paddingTop: 32 },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 2, marginBottom: 14 },
  card: { borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 20 },
  profile: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#EDE9FE' },
  avatarFallback: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#EDE9FE', alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 24, fontWeight: '800', color: colors.accent },
  profileCopy: { flex: 1, marginLeft: 14 },
  name: { color: colors.text, fontSize: 20, fontWeight: '800' },
  email: { color: colors.muted, fontSize: 14, marginTop: 3 },
  badge: { alignSelf: 'flex-start', backgroundColor: '#F4F2FF', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7, marginTop: 20 },
  badgeText: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  stats: { flexDirection: 'row', paddingVertical: 20, marginTop: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  stat: { flex: 1 },
  statLabel: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  statValue: { color: colors.text, fontSize: 13, fontWeight: '700', marginTop: 6 },
  vibes: { marginTop: 18 },
  sectionLabel: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  vibeText: { color: colors.text, fontSize: 14, marginTop: 7 },
  signOut: { alignItems: 'center', padding: 16, marginTop: 12 },
  signOutText: { color: colors.muted, fontWeight: '700', fontSize: 15 },
  pressed: { opacity: 0.7 },
});
