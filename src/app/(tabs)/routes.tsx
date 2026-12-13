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
import { RunningRoute } from '@/types/route';
import { useRunMode } from '@/context/mode-context';
import { apiClient } from '@/api/client';
import { ElevationProfileChart } from '@/components/elevation-profile-chart';
import { exportRouteGpxFile, pickAndReadGpxFile } from '@/utils/gpx';

export default function RoutesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useRunMode();

  const [routes, setRoutes] = useState<RunningRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [importingGpx, setImportingGpx] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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

  useFocusEffect(
    useCallback(() => {
      void fetchRoutes();
    }, [fetchRoutes])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void fetchRoutes();
  };

  const showBanner = (type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 4000);
  };

  const handleImportGpx = async () => {
    if (importingGpx) return;
    setImportingGpx(true);
    try {
      const picked = await pickAndReadGpxFile();
      if (!picked) {
        setImportingGpx(false);
        return;
      }
      const res = await apiClient<{ route: RunningRoute }>('/api/routes/import-gpx', {
        method: 'POST',
        body: JSON.stringify({
          gpx_xml: picked.content,
          title: picked.name.replace(/\.gpx$/i, ''),
        }),
      });
      setRoutes((prev) => [res.route, ...prev]);
      showBanner('ok', `Imported "${res.route.title}" (${res.route.distance_km} km)`);
    } catch (err: any) {
      showBanner('err', err?.message || 'Could not import GPX file');
    } finally {
      setImportingGpx(false);
    }
  };

  const handleExportGpx = async (route: RunningRoute) => {
    if (exportingId) return;
    setExportingId(route.id);
    try {
      await exportRouteGpxFile(route.id, route.title);
      showBanner('ok', `Exported ${route.title}.gpx`);
    } catch (err: any) {
      showBanner('err', err?.message || 'Could not export GPX file');
    } finally {
      setExportingId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={[styles.kicker, { color: theme.primary }]}>SCENIC & POPULAR TRACKS</Text>
        <View style={styles.headerTopRow}>
          <Text style={styles.title}>Curated Routes</Text>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              onPress={handleImportGpx}
              disabled={importingGpx}
              style={[styles.secondaryHeaderBtn, { borderColor: theme.primary }]}>
              {importingGpx ? (
                <ActivityIndicator size="small" color={theme.primary} />
              ) : (
                <Text style={[styles.secondaryHeaderBtnText, { color: theme.primary }]}>
                  📥 Import GPX
                </Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/routes/create' as any)}
              style={[styles.primaryHeaderBtn, { backgroundColor: theme.primary }]}>
              <Text style={styles.primaryHeaderBtnText}>+ Create</Text>
            </Pressable>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Draw custom loops, import Strava/Garmin GPX traces, or inspect elevation & surface telemetry.
        </Text>
      </View>

      {banner ? (
        <View
          style={[
            styles.banner,
            banner.type === 'ok'
              ? { backgroundColor: theme.light, borderColor: theme.primary }
              : styles.bannerErr,
          ]}>
          <Text
            style={[
              styles.bannerText,
              { color: banner.type === 'ok' ? theme.primary : '#B91C1C' },
            ]}>
            {banner.type === 'ok' ? '✓ ' : '⚠ '}
            {banner.text}
          </Text>
        </View>
      ) : null}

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
          renderItem={({ item }) => {
            const visibleWaypoints = (item.waypoints || []).slice(0, 4);
            const extraCount = Math.max(0, (item.waypoints?.length || 0) - visibleWaypoints.length);
            const sourceLabel =
              item.source === 'gpx' ? 'GPX IMPORT' : item.source === 'custom' ? 'CUSTOM' : 'CURATED';

            return (
              <View style={styles.routeCard}>
                <View style={styles.routeHeader}>
                  <View style={styles.titleBlock}>
                    <View style={styles.titleMetaRow}>
                      <View style={styles.sourceBadge}>
                        <Text style={styles.sourceBadgeText}>{sourceLabel}</Text>
                      </View>
                    </View>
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
                    <Text style={styles.statValue} numberOfLines={1}>
                      {item.surface_type}
                    </Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>ELEVATION</Text>
                    <Text style={styles.statValue}>+{item.elevation_gain_m} m</Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>WAYPOINTS</Text>
                    <Text style={styles.statValue}>{item.waypoints?.length || 0} pts</Text>
                  </View>
                </View>

                {/* Elevation Profile & Surface Telemetry */}
                <ElevationProfileChart
                  profile={item.elevation_profile}
                  elevationGainM={item.elevation_gain_m}
                  surfaceBreakdown={item.surface_breakdown}
                />

                {/* Waypoint list preview */}
                {visibleWaypoints.length > 0 ? (
                  <View style={styles.waypointsList}>
                    {visibleWaypoints.map((wp, idx) => (
                      <View key={idx} style={styles.wpChip}>
                        <Text style={styles.wpText}>🚩 {wp.label || `Point ${idx + 1}`}</Text>
                      </View>
                    ))}
                    {extraCount > 0 ? (
                      <View style={styles.wpChip}>
                        <Text style={styles.wpText}>+{extraCount} more</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {/* Action Row */}
                <View style={styles.cardActionsRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push('/(tabs)/' as any)}
                    style={({ pressed }) => [
                      styles.planRunBtn,
                      { backgroundColor: theme.primary },
                      pressed && styles.pressed,
                    ]}>
                    <Text style={styles.planRunBtnText}>Find Partners</Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleExportGpx(item)}
                    disabled={exportingId === item.id}
                    style={({ pressed }) => [styles.exportBtn, pressed && styles.pressed]}>
                    {exportingId === item.id ? (
                      <ActivityIndicator size="small" color="#334155" />
                    ) : (
                      <Text style={styles.exportBtnText}>📤 Export GPX</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            );
          }}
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
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
    gap: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  secondaryHeaderBtn: {
    borderWidth: 1,
    borderRadius: Radius.button,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 94,
    alignItems: 'center',
  },
  secondaryHeaderBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  primaryHeaderBtn: {
    borderRadius: Radius.button,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  primaryHeaderBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 6,
    lineHeight: 18,
  },
  banner: {
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
  },
  bannerErr: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  bannerText: {
    fontSize: 12,
    fontWeight: '700',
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
  titleMetaRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  sourceBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: Radius.chip,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  sourceBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.7,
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
  cardActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  planRunBtn: {
    flex: 2,
    borderRadius: Radius.button,
    paddingVertical: 11,
    alignItems: 'center',
  },
  planRunBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  exportBtn: {
    flex: 1,
    borderRadius: Radius.button,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  exportBtnText: {
    color: '#334155',
    fontWeight: '800',
    fontSize: 12,
  },
  pressed: {
    opacity: 0.85,
  },
});
