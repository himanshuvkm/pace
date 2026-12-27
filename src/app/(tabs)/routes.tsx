import { night, pace as palette } from '@/constants/pace';
import { cardSurface } from '@/constants/card-surface';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { TabHeader } from '@/components/tab-header';
import { Radius } from '@/constants/theme';
import { RunningRoute } from '@/types/route';
import { useRunMode } from '@/context/mode-context';
import { apiClient } from '@/api/client';
import { RoutePreview } from '@/components/route-preview';
import { ElevationProfileChart } from '@/components/elevation-profile-chart';
import { exportRouteGpxFile, pickAndReadGpxFile } from '@/utils/gpx';

export default function RoutesScreen() {
  const router = useRouter();
  const { colors, theme, selectRoute } = useRunMode();
  const styles = colors === palette ? lightStyles : darkStyles;

  const [routes, setRoutes] = useState<RunningRoute[]>([]);
  const pager = useRef<FlatList<RunningRoute>>(null);
  const [width, setWidth] = useState(0);
  const [pageHeight, setPageHeight] = useState<number>();
  const [page, setPage] = useState(0);
  const current = Math.max(0, Math.min(page, routes.length - 1));

  const goTo = (index: number) => {
    if (index < 0 || index >= routes.length) return;
    pager.current?.scrollToIndex({ index, animated: true });
  };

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
      setBanner({ type: 'err', text: 'Could not load routes. Pull down to retry.' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchRoutes();
    }, [fetchRoutes]),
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
      pager.current?.scrollToOffset({ offset: 0, animated: false });
      setPage(0);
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
    <View style={styles.container} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      <TabHeader title="Routes">
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            onPress={handleImportGpx}
            disabled={importingGpx}
            style={[styles.secondaryHeaderBtn, { borderColor: theme.primary }]}
          >
            {importingGpx ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Text style={[styles.secondaryHeaderBtnText, { color: theme.primary }]}>Import GPX</Text>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/routes/create' as any)}
            style={[styles.primaryHeaderBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={styles.primaryHeaderBtnText}>+ Create route</Text>
          </Pressable>
        </View>
      </TabHeader>

      {banner ? (
        <View
          style={[
            styles.banner,
            banner.type === 'ok'
              ? { backgroundColor: theme.light, borderColor: theme.primary }
              : styles.bannerErr,
          ]}
        >
          <Text style={[styles.bannerText, { color: banner.type === 'ok' ? theme.primary : '#B91C1C' }]}>
            {banner.type === 'ok' ? '✓ ' : ''}
            {banner.text}
          </Text>
        </View>
      ) : null}

      {loading || !width ? (
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : !routes.length ? (
        <ScrollView
          contentContainerStyle={styles.loaderCenter}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          <Text style={styles.routeTitle}>No routes yet</Text>
          <Text style={styles.description}>Create a route or import a GPX file.</Text>
        </ScrollView>
      ) : (
        <>
          {routes.length > 1 && (
            <View style={styles.pagerBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous route"
                disabled={current === 0}
                onPress={() => goTo(current - 1)}
                style={[styles.pageButton, current === 0 && styles.unavailable]}
              >
                <Text style={styles.pageLink}>‹ Previous</Text>
              </Pressable>
              <Text accessibilityLiveRegion="polite" style={styles.pageCount}>
                {current + 1} of {routes.length}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next route"
                disabled={current === routes.length - 1}
                onPress={() => goTo(current + 1)}
                style={[styles.pageButton, current === routes.length - 1 && styles.unavailable]}
              >
                <Text style={styles.pageLink}>Next ›</Text>
              </Pressable>
            </View>
          )}
          <FlatList
            key={width}
            ref={pager}
            horizontal
            pagingEnabled
            onLayout={({ nativeEvent }) => setPageHeight(nativeEvent.layout.height)}
            directionalLockEnabled
            showsHorizontalScrollIndicator={false}
            initialNumToRender={1}
            windowSize={3}
            initialScrollIndex={current}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            onScroll={({ nativeEvent }) => setPage(Math.round(nativeEvent.contentOffset.x / width))}
            scrollEventThrottle={32}
            data={routes}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => {
              const illustrative =
                item.source !== 'curated' &&
                (item.waypoints ?? []).filter((w) => w.elevation_m != null).length < 2;
              const visibleWaypoints = (item.waypoints || []).slice(0, 4);
              const extraCount = Math.max(0, (item.waypoints?.length || 0) - visibleWaypoints.length);
              const sourceLabel =
                item.source === 'gpx' ? 'GPX IMPORT' : item.source === 'custom' ? 'CUSTOM' : 'CURATED';

              return (
                <ScrollView
                  style={{ width, height: pageHeight }}
                  contentContainerStyle={styles.listContent}
                  directionalLockEnabled
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={onRefresh}
                      tintColor={theme.primary}
                    />
                  }
                >
                  <View style={styles.routeCard}>
                    <RoutePreview points={item.waypoints ?? []} />
                    <View style={styles.routeHeader}>
                      <View style={styles.titleBlock}>
                        <View style={styles.titleMetaRow}>
                          <View style={styles.sourceBadge}>
                            <Text style={styles.sourceBadgeText}>
                              {sourceLabel} ·{' '}
                              {item.distance_km > 10 || item.elevation_gain_m > 150
                                ? 'Challenging'
                                : item.distance_km > 5 || item.elevation_gain_m > 50
                                  ? 'Moderate'
                                  : 'Easy'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.routeTitle}>{item.title}</Text>
                        <Text style={styles.locationName}>{item.location_name}</Text>
                      </View>
                      <View
                        style={[
                          styles.distBadge,
                          { backgroundColor: theme.light, borderColor: theme.primary },
                        ]}
                      >
                        <Text style={[styles.distText, { color: theme.primary }]}>
                          {item.distance_km} km
                        </Text>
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
                        <Text style={styles.statValue}>
                          {illustrative ? 'Unknown' : `+${item.elevation_gain_m} m`}
                        </Text>
                      </View>
                      <View style={styles.divider} />
                      <View style={styles.statItem}>
                        <Text style={styles.statLabel}>WAYPOINTS</Text>
                        <Text style={styles.statValue}>{item.waypoints?.length || 0} pts</Text>
                      </View>
                    </View>

                    {/* Elevation Profile & Surface Telemetry */}
                    <ElevationProfileChart
                      illustrative={illustrative}
                      profile={item.elevation_profile}
                      elevationGainM={item.elevation_gain_m}
                      surfaceBreakdown={item.surface_breakdown}
                    />

                    {/* Waypoint list preview */}
                    {visibleWaypoints.length > 0 ? (
                      <View style={styles.waypointsList}>
                        {visibleWaypoints.map((wp, idx) => (
                          <View key={idx} style={styles.wpChip}>
                            <Text style={styles.wpText}>{wp.label || `Point ${idx + 1}`}</Text>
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
                        onPress={() => {
                          selectRoute(item);
                          router.navigate('/(tabs)');
                        }}
                        style={({ pressed }) => [
                          styles.planRunBtn,
                          { backgroundColor: theme.primary },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.planRunBtnText}>Find runners</Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleExportGpx(item)}
                        disabled={exportingId === item.id}
                        style={({ pressed }) => [styles.exportBtn, pressed && styles.pressed]}
                      >
                        {exportingId === item.id ? (
                          <ActivityIndicator size="small" color={colors.secondary} />
                        ) : (
                          <Text style={styles.exportBtnText}>Export GPX</Text>
                        )}
                      </Pressable>
                    </View>
                  </View>
                </ScrollView>
              );
            }}
          />
        </>
      )}
    </View>
  );
}

const makeStyles = (palette: typeof night) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: palette.paper,
    },
    headerActions: { flexDirection: 'row', gap: 10 },
    secondaryHeaderBtn: {
      flex: 1,
      minHeight: 46,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderRadius: Radius.button,
    },
    secondaryHeaderBtnText: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
    primaryHeaderBtn: {
      flex: 1,
      minHeight: 46,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: Radius.button,
    },
    primaryHeaderBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', textAlign: 'center' },
    banner: {
      marginHorizontal: 16,
      marginTop: 10,
      borderRadius: 12,
      borderWidth: 1,
      padding: 11,
    },
    bannerErr: {
      backgroundColor: palette.mist,
      borderColor: palette.line,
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
    pagerBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
    },
    pageButton: {
      minHeight: 44,
      minWidth: 92,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: palette.surface,
      borderRadius: 24,
    },
    pageLink: { fontFamily: 'Outfit_600SemiBold', color: palette.accent, fontSize: 14 },
    pageCount: { fontFamily: 'RedHatMono_600SemiBold', color: palette.secondary, fontSize: 13 },
    unavailable: { opacity: 0.4 },
    listContent: {
      paddingHorizontal: 16,
      paddingTop: 6,
      paddingBottom: 24,
    },
    routeCard: { ...cardSurface, backgroundColor: palette.white, marginVertical: 6 },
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
      backgroundColor: palette.lime,
      borderRadius: Radius.chip,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    sourceBadgeText: {
      fontSize: 9,
      fontWeight: '800',
      color: palette.secondary,
      letterSpacing: 0.7,
    },
    routeTitle: {
      fontSize: 22,
      letterSpacing: -0.6,
      fontWeight: '800',
      color: palette.ink,
    },
    locationName: {
      fontSize: 12,
      color: palette.muted,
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
      color: palette.secondary,
      marginTop: 8,
      lineHeight: 18,
    },
    statsRow: {
      flexDirection: 'row',
      backgroundColor: palette.ink,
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
      color: '#BBC1E5',
      letterSpacing: 0.5,
    },
    statValue: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
      marginTop: 2,
    },
    divider: {
      width: 1,
      height: 22,
      backgroundColor: palette.secondary,
    },
    waypointsList: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 10,
    },
    wpChip: {
      backgroundColor: palette.paper,
      borderRadius: 10,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    wpText: {
      fontSize: 11,
      color: palette.secondary,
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
      backgroundColor: palette.paper,
      borderWidth: 1,
      borderColor: '#CBD5E1',
    },
    exportBtnText: {
      color: palette.secondary,
      fontWeight: '800',
      fontSize: 12,
    },
    pressed: {
      opacity: 0.85,
    },
  });

const lightStyles = makeStyles(palette);
const darkStyles = makeStyles(night);
