import React from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Radius } from '@/constants/theme';
import { resolveAssetUrl } from '@/api/client';
import { Runner } from '@/types/runner';
import { useRunMode } from '@/context/mode-context';

interface RunnerCardProps {
  runner: Runner;
  onInvite: (runner: Runner) => void;
}

export function RunnerCard({ runner, onInvite }: RunnerCardProps) {
  const { theme } = useRunMode();

  const formattedPace = () => {
    const totalSeconds = Math.round(runner.pace_min_per_km * 60);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs} /km`;
  };

  const avatarUri = resolveAssetUrl(runner.avatar_thumbnail_url || runner.avatar_url);

  return (
    <View style={styles.card}>
      {/* Top Header: Avatar, Name, Match Badge */}
      <View style={styles.topRow}>
        {avatarUri ? (
          <Image source={{ uri: avatarUri }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatarFallback, { backgroundColor: theme.light }]}>
            <Text style={[styles.avatarInitial, { color: theme.primary }]}>
              {runner.name?.[0]?.toUpperCase() ?? 'R'}
            </Text>
          </View>
        )}

        <View style={styles.nameBlock}>
          <View style={styles.titleRow}>
            <Text style={styles.name}>{runner.name}</Text>
            {runner.strava_verified ? (
              <View style={styles.stravaBadge}>
                <Text style={styles.stravaText}>✓ Strava</Text>
              </View>
            ) : null}
            {runner.streak_count > 1 ? (
              <View style={styles.streakBadge}>
                <Text style={styles.streakText}>🔥 {runner.streak_count}d</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.distance}>📍 {runner.distance_km} km away</Text>
        </View>

        <View style={[styles.matchBadge, { backgroundColor: theme.light, borderColor: theme.primary }]}>
          <Text style={[styles.matchScore, { color: theme.primary }]}>
            {runner.match_score}%
          </Text>
          <Text style={[styles.matchLabel, { color: theme.primary }]}>MATCH</Text>
        </View>
      </View>

      {/* Bio */}
      {runner.bio ? (
        <Text style={styles.bio} numberOfLines={2}>
          &ldquo;{runner.bio}&rdquo;
        </Text>
      ) : null}

      {/* Metrics Row */}
      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>PACE</Text>
          <Text style={styles.metricValue}>{formattedPace()}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>DISTANCE</Text>
          <Text style={styles.metricValue}>{runner.preferred_distance_km} km</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>TIME</Text>
          <Text style={styles.metricValue}>{runner.preferred_time_slot}</Text>
        </View>
      </View>

      {/* Vibes Tags */}
      {runner.running_vibe && runner.running_vibe.length > 0 ? (
        <View style={styles.vibesContainer}>
          {runner.running_vibe.map((vibe, idx) => (
            <View key={idx} style={styles.vibeBadge}>
              <Text style={styles.vibeText}>{vibe}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Action CTA */}
      <Pressable
        accessibilityRole="button"
        onPress={() => onInvite(runner)}
        style={({ pressed }) => [
          styles.inviteButton,
          { backgroundColor: theme.primary },
          pressed && styles.pressed,
        ]}>
        <Text style={styles.inviteButtonText}>Propose Rendezvous</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginVertical: 7,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E2E8F0',
  },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 22,
    fontWeight: '800',
  },
  nameBlock: {
    flex: 1,
    marginLeft: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  streakBadge: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  stravaBadge: {
    backgroundColor: '#FFEDD5',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#FB923C',
  },
  stravaText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#EA580C',
  },
  streakText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  distance: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  matchBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  matchScore: {
    fontSize: 16,
    fontWeight: '900',
  },
  matchLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  bio: {
    fontSize: 13,
    color: '#475569',
    fontStyle: 'italic',
    marginTop: 10,
    lineHeight: 18,
  },
  metricsRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 12,
    alignItems: 'center',
  },
  metric: {
    flex: 1,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 2,
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  vibesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  vibeBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  vibeText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  inviteButton: {
    borderRadius: Radius.button,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 14,
  },
  inviteButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  pressed: {
    opacity: 0.85,
  },
});
