import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Icon from '@expo/vector-icons/MaterialIcons';
import { PanResponder, Pressable, Text, View, StyleSheet } from 'react-native';
import { resolveAssetUrl } from '@/api/client';
import { type } from '@/constants/pace';
import { useAuth } from '@/context/auth-context';
import { useRunMode } from '@/context/mode-context';
import { Runner } from '@/types/runner';

export function clockTime(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function Portrait({ runner, small = false }: { runner: Runner; small?: boolean }) {
  const uri = resolveAssetUrl(
    (small && runner.avatar_thumbnail_url) || runner.avatar_url || runner.avatar_thumbnail_url,
  );
  return (
    <View
      style={{
        aspectRatio: small ? 1.1 : 0.96,
        backgroundColor: '#24513F',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      {uri ? (
        <Image source={{ uri }} transition={200} contentPosition="top" style={StyleSheet.absoluteFill} />
      ) : (
        <Text style={{ color: '#BEEAD1', fontSize: small ? 42 : 96, fontFamily: type.display }}>
          {runner.name[0]}
        </Text>
      )}
      <LinearGradient
        colors={['transparent', '#0D130F05', '#060E09E8']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={{
          position: 'absolute',
          top: small ? 8 : 16,
          left: small ? 8 : 16,
          right: 12,
          ...row,
          justifyContent: 'space-between',
        }}
      >
        <View style={[s.badge, { backgroundColor: '#BEEAD1' }]}>
          <Icon name="bolt" size={16} color="#1B4332" />
          <Text style={{ fontFamily: type.mono, color: '#1B4332', fontSize: 12 }}>
            {runner.match_score}%{small ? '' : ' match'}
          </Text>
        </View>
        {!small && (
          <View style={s.badge}>
            <Icon name="local-fire-department" size={16} color="#A6331B" />
            <Text style={{ fontFamily: type.mono, fontSize: 12, color: '#252520' }}>
              {runner.streak_count}d streak
            </Text>
          </View>
        )}
      </View>
      <View
        style={{
          position: 'absolute',
          bottom: small ? 10 : 18,
          left: small ? 10 : 18,
          right: 12,
          gap: 4,
        }}
      >
        <View style={row}>
          <Text
            numberOfLines={2}
            style={{
              flexShrink: 1,
              color: 'white',
              fontFamily: type.display,
              fontSize: small ? 17 : 26,
            }}
          >
            {small ? runner.name.split(' ')[0] : runner.name}
            {runner.age ? ', ' + runner.age : ''}
          </Text>
          {runner.strava_verified && (
            <Icon name="verified" accessibilityLabel="Strava verified" size={20} color="#BEEAD1" />
          )}
        </View>
        {!small && (
          <Text style={{ fontFamily: type.body, color: 'white', fontSize: 15 }}>
            About {runner.distance_km.toFixed(1)} km away · {runner.preferred_time_slot}
          </Text>
        )}
      </View>
    </View>
  );
}

export function RunnerCard({
  runner,
  onInvite,
  onNext,
  onOpen,
}: {
  runner: Runner;
  onInvite: (runner: Runner) => void;
  onNext?: () => void;
  onOpen?: () => void;
}) {
  const { theme, colors: c, mode } = useRunMode();
  const { user } = useAuth();
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) =>
      !!onNext && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 55) onNext?.();
    },
  });
  const stats = runner.strava_stats;
  const shared = runner.running_vibe.filter((tag) => user?.running_vibe.includes(tag));
  const metrics = [
    ['Avg pace', clockTime(Math.round(runner.pace_min_per_km * 60)) + ' /km'],
    ['Distance', runner.preferred_distance_km + ' km'],
    ['Runs', runner.total_runs_completed ?? 0],
  ];
  return (
    <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: c.white }}>
      <View {...swipe.panHandlers}>
        <Pressable
          disabled={!onOpen}
          accessibilityRole="button"
          accessibilityLabel={'View ' + runner.name}
          onPress={onOpen}
        >
          <Portrait runner={runner} />
        </Pressable>
      </View>
      <View style={{ padding: 16, gap: 14 }}>
        <View style={[row, { backgroundColor: c.paper, padding: 12, borderRadius: 16 }]}>
          {metrics.map(([label, value]) => (
            <View key={label} style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontFamily: type.label, fontSize: 12, color: c.muted }}>{label}</Text>
              <Text style={{ fontFamily: type.mono, fontSize: 13, color: c.ink }}>{value}</Text>
            </View>
          ))}
        </View>
        {!!runner.bio && (
          <Text style={{ fontFamily: type.body, fontSize: 16, lineHeight: 22, color: c.secondary }}>
            {runner.bio}
          </Text>
        )}
        <View style={[row, { flexWrap: 'wrap' }]}>
          {runner.running_vibe.map((tag) => (
            <Text
              key={tag}
              style={{
                fontFamily: type.label,
                fontSize: 13,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 20,
                backgroundColor: c.surface,
                color: c.ink,
              }}
            >
              {tag}
            </Text>
          ))}
        </View>
        {onOpen ? (
          <Pressable onPress={onOpen} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: c.accent, fontFamily: type.label }}>View full profile →</Text>
          </Pressable>
        ) : (
          <View style={{ gap: 8 }}>
            <Text style={{ fontFamily: type.display, fontSize: 20, color: c.ink }}>Running history</Text>
            <Text style={{ color: c.secondary }}>
              Reputation {runner.reputation_score ?? '—'} ·{' '}
              {runner.strava_verified ? 'Strava verified' : 'Self-reported pace'}
            </Text>
            {stats && (
              <Text style={{ color: c.secondary }}>
                Longest run {stats.longest_run_km} km
                {stats.best_5k_sec ? '   ·   Best 5K ' + clockTime(stats.best_5k_sec) : ''}
              </Text>
            )}
            {!!shared.length && <Text style={{ color: c.pine }}>In common · {shared.join(', ')}</Text>}
            {Object.entries(runner.endorsement_counts ?? {}).map(([key, count]) => (
              <Text key={key} style={{ color: c.secondary }}>
                {key} · {count} endorsements
              </Text>
            ))}
          </View>
        )}
        <View style={row}>
          {onNext && (
            <Pressable
              accessibilityLabel="Next runner"
              accessibilityRole="button"
              onPress={onNext}
              style={[s.button, { width: 50, backgroundColor: c.surface }]}
            >
              <Icon name="close" size={22} color={c.ink} />
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => onInvite(runner)}
            style={({ pressed }) => [
              s.button,
              { flex: 1, backgroundColor: theme.primary, opacity: pressed ? 0.78 : 1 },
            ]}
          >
            <Icon name="directions-run" color="white" size={21} />
            <Text style={{ color: 'white', fontFamily: type.label, fontSize: 16 }}>
              {mode === 'pace_partner' ? 'Invite to run' : 'Plan running date'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
const row = { flexDirection: 'row', alignItems: 'center', gap: 8 } as const;
const s = StyleSheet.create({
  badge: {
    ...row,
    gap: 3,
    backgroundColor: '#FFFFFFF5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 30,
  },
  button: { ...row, minHeight: 50, borderRadius: 28, justifyContent: 'center' },
});
