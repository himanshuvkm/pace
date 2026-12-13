import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Radius } from '@/constants/theme';
import { apiClient } from '@/api/client';
import { useRunMode } from '@/context/mode-context';
import { useUserLocation } from '@/hooks/use-user-location';
import { RouteWaypoint, RunningRoute, SurfaceBreakdown } from '@/types/route';
import { RouteDrawerMap } from '@/components/route-drawer-map';
import { ElevationProfileChart } from '@/components/elevation-profile-chart';
import { computeRouteDistanceKm, synthesizeElevationProfile } from '@/utils/gpx';

const SURFACE_PRESETS: { label: string; surfaceType: string; breakdown: SurfaceBreakdown }[] = [
  { label: '🛣️ Paved Road', surfaceType: 'Paved road', breakdown: { road_pct: 90, trail_pct: 10, track_pct: 0 } },
  { label: '🌲 Trail & Gravel', surfaceType: 'Natural trail & gravel', breakdown: { road_pct: 15, trail_pct: 85, track_pct: 0 } },
  { label: '🏟️ Track & Park', surfaceType: 'Paved path / Synthetic track', breakdown: { road_pct: 55, trail_pct: 15, track_pct: 30 } },
  { label: '🔀 Mixed Loop', surfaceType: 'Mixed road & trail', breakdown: { road_pct: 50, trail_pct: 50, track_pct: 0 } },
];

export default function CreateRouteScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useRunMode();
  const { coords, addressName } = useUserLocation();

  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState(addressName || 'Nehru Park, New Delhi');
  const [description, setDescription] = useState('');
  const [surfaceIndex, setSurfaceIndex] = useState(0);
  const [waypoints, setWaypoints] = useState<RouteWaypoint[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSurface = SURFACE_PRESETS[surfaceIndex];
  const distanceKm = useMemo(() => computeRouteDistanceKm(waypoints), [waypoints]);
  const telemetry = useMemo(() => synthesizeElevationProfile(waypoints), [waypoints]);

  const handleAddWaypoint = (lat: number, lng: number) => {
    setError(null);
    setWaypoints((prev) => [
      ...prev,
      {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        label: prev.length === 0 ? 'Start' : `WP ${prev.length + 1}`,
      },
    ]);
  };

  const handleUndo = () => {
    setWaypoints((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setWaypoints([]);
  };

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Please give your route a title');
      return;
    }
    if (!locationName.trim()) {
      setError('Please enter a location name');
      return;
    }
    if (waypoints.length < 2) {
      setError('Tap at least 2 waypoints on the map to build your route');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const labeledWaypoints = waypoints.map((wp, idx) => ({
        ...wp,
        label: idx === 0 ? 'Start' : idx === waypoints.length - 1 ? 'Finish' : wp.label,
      }));

      await apiClient<{ route: RunningRoute }>('/api/routes', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          location_name: locationName.trim(),
          description: description.trim() || `${distanceKm} km custom route traced on RunMate`,
          distance_km: Math.max(0.1, distanceKm),
          surface_type: selectedSurface.surfaceType,
          surface_breakdown: selectedSurface.breakdown,
          elevation_gain_m: telemetry.gainM,
          elevation_profile: telemetry.profile,
          waypoints: labeledWaypoints,
          is_public: true,
        }),
      });
      router.back();
    } catch (err: any) {
      setError(err?.message || 'Could not save route');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Top Bar */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.kicker, { color: theme.primary }]}>INTERACTIVE ROUTE STUDIO</Text>
          <Text style={styles.title}>Draw Running Route</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.closeBtn}>
          <Text style={styles.closeBtnText}>✕</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {/* Interactive Map Drawer */}
        <RouteDrawerMap
          centerLat={coords.lat}
          centerLng={coords.lng}
          waypoints={waypoints}
          onAddWaypoint={handleAddWaypoint}
        />

        {/* Map Controls & Live Distance Pill */}
        <View style={styles.mapControlsRow}>
          <View style={[styles.liveDistBadge, { backgroundColor: theme.light, borderColor: theme.primary }]}>
            <Text style={[styles.liveDistText, { color: theme.primary }]}>
              📏 {distanceKm.toFixed(2)} km • {waypoints.length} pts
            </Text>
          </View>
          <View style={styles.mapActionBtns}>
            <Pressable
              accessibilityRole="button"
              onPress={handleUndo}
              disabled={waypoints.length === 0}
              style={[styles.smallBtn, waypoints.length === 0 && styles.disabled]}>
              <Text style={styles.smallBtnText}>↩ Undo</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={handleClear}
              disabled={waypoints.length === 0}
              style={[styles.smallBtn, waypoints.length === 0 && styles.disabled]}>
              <Text style={styles.smallBtnText}>🗑 Clear</Text>
            </Pressable>
          </View>
        </View>

        {/* Live Elevation & Surface Telemetry Preview */}
        <ElevationProfileChart
          profile={telemetry.profile}
          elevationGainM={telemetry.gainM}
          surfaceBreakdown={selectedSurface.breakdown}
        />

        {/* Route Metadata Form */}
        <View style={styles.formCard}>
          <Text style={styles.label}>ROUTE TITLE</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="e.g., Nehru Park Sunrise 5K"
            placeholderTextColor="#94A3B8"
          />

          <Text style={styles.label}>LOCATION / PARK NAME</Text>
          <TextInput
            style={styles.input}
            value={locationName}
            onChangeText={setLocationName}
            placeholder="e.g., Chanakyapuri, New Delhi"
            placeholderTextColor="#94A3B8"
          />

          <Text style={styles.label}>SURFACE MIX</Text>
          <View style={styles.surfaceRow}>
            {SURFACE_PRESETS.map((preset, idx) => {
              const active = idx === surfaceIndex;
              return (
                <Pressable
                  key={preset.label}
                  accessibilityRole="button"
                  onPress={() => setSurfaceIndex(idx)}
                  style={[
                    styles.surfacePill,
                    active && { backgroundColor: theme.primary, borderColor: theme.primary },
                  ]}>
                  <Text style={[styles.surfacePillText, active && styles.surfacePillTextActive]}>
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>NOTES / DESCRIPTION (OPTIONAL)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            placeholder="Shaded tarmac loop, water fountain near Gate 2..."
            placeholderTextColor="#94A3B8"
            multiline
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={handleSave}
          disabled={saving}
          style={({ pressed }) => [
            styles.saveBtn,
            { backgroundColor: theme.primary },
            saving && styles.disabled,
            pressed && styles.pressed,
          ]}>
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>✓ Publish Route to Catalog</Text>
          )}
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  closeBtn: {
    padding: 8,
  },
  closeBtnText: {
    fontSize: 20,
    color: '#64748B',
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  errorText: {
    backgroundColor: '#FEE2E2',
    color: '#B91C1C',
    padding: 12,
    borderRadius: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  mapControlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  liveDistBadge: {
    borderWidth: 1,
    borderRadius: Radius.button,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  liveDistText: {
    fontSize: 13,
    fontWeight: '800',
  },
  mapActionBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  smallBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.button,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  smallBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.8,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  surfaceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  surfacePill: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.button,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  surfacePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  surfacePillTextActive: {
    color: '#FFFFFF',
  },
  saveBtn: {
    borderRadius: Radius.button,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.85,
  },
});
