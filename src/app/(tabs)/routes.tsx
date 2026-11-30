import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Radius } from '@/constants/theme';
import { RunningRoute } from '@/types/route';
import { useRunMode } from '@/context/mode-context';
import { apiClient } from '@/api/client';

export default function RoutesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useRunMode();

  const [routes, setRoutes] = useState<RunningRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchRoutes = useCallback(async () => {
    try {
      const res = await apiClient<{ routes: RunningRoute[] }>('/api/routes');
      setRoutes(res.routes || []);
    } catch {
      // Handle error gracefully
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await apiClient<{ routes: RunningRoute[] }>('/api/routes');
        if (!cancelled) setRoutes(res.routes || []);
      } catch {
        // Handle error gracefully
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchRoutes();
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={[styles.kicker, { color: theme.primary }]}>SCENIC & POPULAR TRACKS</Text>
        <Text style={styles.title}>Curated Routes</Text>
        <Text style={styles.subtitle}>
          Verified running routes with elevation telemetry, safe meeting gates, and post-run cafe proximity.
        </Text>
      </View>

      {loading ? (
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          data={routes}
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
          renderItem={({ item }) => (
            <View style={styles.routeCard}>
              <View style={styles.routeHeader}>
                <View style={styles.titleBlock}>
                  <Text style={styles.routeTitle}>{item.title}</Text>
                  <Text style={styles.locationName}>📍 {item.location_name}</Text>
                </View>
                <View style={[styles.distBadge, { backgroundColor: theme.light, borderColor: theme.primary }]}>
                  <Text style={[styles.distText, { color: theme.primary }]}>{item.distance_km} km</Text>
                </View>
              </View>

              <Text style={styles.description}>{item.description}</Text>

              {/* Stats Row */}
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>SURFACE</Text>
                  <Text style={styles.statValue}>{item.surface_type}</Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>ELEVATION</Text>
                  <Text style={styles.statValue}>+{item.elevation_gain_m} m</Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>WAYPOINTS</Text>
                  <Text style={styles.statValue}>{item.waypoints?.length || 0} spots</Text>
                </View>
              </View>

              {/* Waypoint list preview */}
              {item.waypoints && item.waypoints.length > 0 ? (
                <View style={styles.waypointsList}>
                  {item.waypoints.map((wp, idx) => (
                    <View key={idx} style={styles.wpChip}>
                      <Text style={styles.wpText}>🚩 {wp.label || `Waypoint ${idx + 1}`}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* Action Button */}
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/(tabs)/' as any)}
                style={({ pressed }) => [
                  styles.planRunBtn,
                  { backgroundColor: theme.primary },
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.planRunBtnText}>Find Partners For This Route</Text>
              </Pressable>
            </View>
          )}
        />
      )}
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
    paddingBottom: 14,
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
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 18,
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
  routeCard: {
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
  routeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  titleBlock: {
    flex: 1,
    paddingRight: 8,
  },
  routeTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  locationName: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
  distBadge: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  distText: {
    fontSize: 14,
    fontWeight: '800',
  },
  description: {
    fontSize: 13,
    color: '#475569',
    marginTop: 8,
    lineHeight: 18,
  },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 12,
    alignItems: 'center',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 2,
  },
  divider: {
    width: 1,
    height: 22,
    backgroundColor: '#E2E8F0',
  },
  waypointsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  wpChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  wpText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  planRunBtn: {
    borderRadius: Radius.button,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 14,
  },
  planRunBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  pressed: {
    opacity: 0.85,
  },
});
