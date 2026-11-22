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
import { Runner } from '@/types/runner';
import { useRunMode } from '@/context/mode-context';
import { apiClient } from '@/api/client';
import { ModeToggle } from '@/components/mode-toggle';
import { RunnerCard } from '@/components/runner-card';
import { RadarView } from '@/components/radar-view';
import { SendInviteModal } from '@/components/send-invite-modal';
import { useUserLocation } from '@/hooks/use-user-location';
import { MapSearchBar } from '@/components/map-search-bar';
import { NativeMapView } from '@/components/native-map-view';

export default function DiscoverScreen() {
  const { mode, theme } = useRunMode();
  const {
    coords,
    addressName,
    isGpsActive,
    loading: locationLoading,
    refreshLocation,
    setManualLocation,
    searchLocation,
  } = useUserLocation();

  const [runners, setRunners] = useState<Runner[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [radiusKm, setRadiusKm] = useState(10);
  const [viewMode, setViewMode] = useState<'map' | 'feed' | 'radar'>('map');

  const [selectedRunner, setSelectedRunner] = useState<Runner | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const fetchRunners = useCallback(async () => {
    try {
      const res = await apiClient<{ runners: Runner[] }>(
        `/api/runners?mode=${mode}&radius=${radiusKm}&lat=${coords.lat}&lng=${coords.lng}`
      );
      setRunners(res.runners || []);
    } catch {
      // Handle error gracefully
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mode, radiusKm, coords.lat, coords.lng]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await apiClient<{ runners: Runner[] }>(
          `/api/runners?mode=${mode}&radius=${radiusKm}&lat=${coords.lat}&lng=${coords.lng}`
        );
        if (!cancelled) setRunners(res.runners || []);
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
  }, [mode, radiusKm, coords.lat, coords.lng]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchRunners();
  };

  const handleOpenInvite = (runner: Runner) => {
    setSelectedRunner(runner);
    setModalVisible(true);
  };

  const handleInviteSuccess = () => {
    setSuccessBanner('Rendezvous proposal dispatched! Check your Invites inbox.');
    setTimeout(() => setSuccessBanner(null), 4000);
  };

  const handleSelectPreset = (lat: number, lng: number, name: string) => {
    setManualLocation(lat, lng, name);
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={[styles.kicker, { color: theme.primary }]}>{theme.kicker}</Text>
          <Text style={styles.title}>Discover Runners</Text>
        </View>

        {/* Dual Mode Switch */}
        <ModeToggle />

        {/* Controls: Radius Filter & Feed / Map / Radar Switch */}
        <View style={styles.controlsRow}>
          {/* Radius Selector */}
          <View style={styles.radiusPills}>
            {[3, 5, 10].map((r) => (
              <Pressable
                key={r}
                accessibilityRole="button"
                onPress={() => setRadiusKm(r)}
                style={[
                  styles.radiusPill,
                  radiusKm === r && { backgroundColor: theme.primary, borderColor: theme.primary },
                ]}>
                <Text style={[styles.radiusText, radiusKm === r && styles.selectedRadiusText]}>
                  {r} km
                </Text>
              </Pressable>
            ))}
          </View>

          {/* View Toggle */}
          <View style={styles.viewToggle}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setViewMode('map')}
              style={[styles.toggleBtn, viewMode === 'map' && styles.toggleBtnActive]}>
              <Text style={[styles.toggleBtnText, viewMode === 'map' && styles.toggleTextActive]}>
                🗺️ Map
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setViewMode('feed')}
              style={[styles.toggleBtn, viewMode === 'feed' && styles.toggleBtnActive]}>
              <Text style={[styles.toggleBtnText, viewMode === 'feed' && styles.toggleTextActive]}>
                📋 Feed
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setViewMode('radar')}
              style={[styles.toggleBtn, viewMode === 'radar' && styles.toggleBtnActive]}>
              <Text style={[styles.toggleBtnText, viewMode === 'radar' && styles.toggleTextActive]}>
                🎯 Radar
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Geocoding Search & GPS Bar */}
      <MapSearchBar
        onSearch={searchLocation}
        onSelectPreset={handleSelectPreset}
        onRecenterGps={refreshLocation}
        currentAddress={addressName}
        isGpsActive={isGpsActive}
        loading={locationLoading}
      />

      {/* Success Notification Banner */}
      {successBanner ? (
        <View style={[styles.banner, { backgroundColor: theme.light, borderColor: theme.primary }]}>
          <Text style={[styles.bannerText, { color: theme.primary }]}>✓ {successBanner}</Text>
        </View>
      ) : null}

      {/* Main Content Area */}
      {loading ? (
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.loaderText}>Scanning runners within {radiusKm} km...</Text>
        </View>
      ) : viewMode === 'map' ? (
        <View style={styles.mapWrapper}>
          <NativeMapView
            userLat={coords.lat}
            userLng={coords.lng}
            radiusKm={radiusKm}
            runners={runners}
            onLocationChange={(lat, lng) => setManualLocation(lat, lng)}
            onInvite={handleOpenInvite}
            addressName={addressName}
            isGpsActive={isGpsActive}
          />
        </View>
      ) : viewMode === 'radar' ? (
        <View style={styles.radarWrapper}>
          <RadarView
            runners={runners}
            userLat={coords.lat}
            userLng={coords.lng}
            radiusKm={radiusKm}
            onInvite={handleOpenInvite}
          />
        </View>
      ) : (
        <FlatList
          data={runners}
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
            <RunnerCard runner={item} onInvite={handleOpenInvite} />
          )}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyIcon}>🏃‍♂️</Text>
              <Text style={styles.emptyTitle}>No runners found nearby</Text>
              <Text style={styles.emptySubtitle}>
                Try expanding your search radius to 10 km, moving your search pin, or switching between Athletic and Social modes.
              </Text>
            </View>
          }
        />
      )}

      {/* Send Invite Modal */}
      <SendInviteModal
        visible={modalVisible}
        runner={selectedRunner}
        initialMeetingSpot={addressName}
        initialDistanceKm={selectedRunner?.preferred_distance_km || 5.0}
        onClose={() => setModalVisible(false)}
        onSuccess={handleInviteSuccess}
      />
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
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  titleRow: {
    marginBottom: 4,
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
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  radiusPills: {
    flexDirection: 'row',
    gap: 6,
  },
  radiusPill: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F1F5F9',
  },
  radiusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  selectedRadiusText: {
    color: '#FFFFFF',
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 2,
    gap: 2,
  },
  toggleBtn: {
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  toggleBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  toggleBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  toggleTextActive: {
    color: '#0F172A',
  },
  banner: {
    marginHorizontal: 16,
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  bannerText: {
    fontSize: 13,
    fontWeight: '700',
  },
  loaderCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  mapWrapper: {
    flex: 1,
  },
  radarWrapper: {
    flex: 1,
    paddingHorizontal: 16,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 80,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 32,
    alignItems: 'center',
    marginTop: 40,
  },
  emptyIcon: {
    fontSize: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});
