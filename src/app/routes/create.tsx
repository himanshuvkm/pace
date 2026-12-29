import { pace as palette } from '@/constants/pace';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  KeyboardAvoidingView,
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
  { label: 'Paved Road', surfaceType: 'Paved road', breakdown: { road_pct: 90, trail_pct: 10, track_pct: 0 } },
  { label: 'Trail & Gravel', surfaceType: 'Natural trail & gravel', breakdown: { road_pct: 15, trail_pct: 85, track_pct: 0 } },
  { label: 'Track & Park', surfaceType: 'Paved path / Synthetic track', breakdown: { road_pct: 55, trail_pct: 15, track_pct: 30 } },
  { label: 'Mixed Loop', surfaceType: 'Mixed road & trail', breakdown: { road_pct: 50, trail_pct: 50, track_pct: 0 } },
];

export default function CreateRouteScreen() {
  const [expanded,setExpanded]=useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useRunMode();
  const { coords, addressName, loading, isGpsActive, refreshLocation, errorMsg } = useUserLocation();

  const [title, setTitle] = useState('');
  const [customLocation, setLocationName] = useState<string>();
  const locationName = customLocation ?? (isGpsActive ? addressName : '');
  const [mapVersion, setMapVersion] = useState(0);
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
    <KeyboardAvoidingView behavior="padding" style={[styles.container, { paddingTop: insets.top }]}>
      {/* Top Bar */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.kicker, { color: theme.primary }]}>PACE   /   ROUTES</Text>
          <Text style={styles.title}>New route</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.closeBtn}>
          <Text style={styles.closeBtnText}>✕</Text>
        </Pressable>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <Modal visible={expanded} onRequestClose={()=>setExpanded(false)}>
          <View style={{flex:1,paddingTop:insets.top,paddingBottom:insets.bottom}}>
            <RouteDrawerMap expanded centerLat={waypoints.at(-1)?.lat??coords.lat} centerLng={waypoints.at(-1)?.lng??coords.lng} waypoints={waypoints} onAddWaypoint={handleAddWaypoint}/>
            <View style={[styles.mapControlsRow,{padding:12}]}>
              <Text style={styles.smallBtnText}>{distanceKm.toFixed(2)} km</Text>
              <Pressable style={styles.smallBtn} onPress={handleUndo}><Text>Undo</Text></Pressable>
              <Pressable style={styles.smallBtn} onPress={handleClear}><Text>Clear</Text></Pressable>
              <Pressable style={styles.smallBtn} onPress={()=>setExpanded(false)}><Text>Done</Text></Pressable>
            </View>
          </View>
        </Modal>
        <Pressable onPress={()=>setExpanded(true)} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:theme.primary,fontFamily:'Outfit_600SemiBold'}}>Open full-screen map ↗</Text></Pressable>
        {!expanded && <RouteDrawerMap
          key={mapVersion}
          centerLat={coords.lat}
          centerLng={coords.lng}
          waypoints={waypoints}
          onAddWaypoint={handleAddWaypoint}
        />}

        {waypoints.length === 0 && (
          <View>
            <Pressable
              accessibilityRole="button"
              disabled={loading}
              onPress={async () => {
                const start = isGpsActive ? coords : await refreshLocation();
                if (start) {
                  handleAddWaypoint(start.lat, start.lng);
                  setMapVersion((version) => version + 1);
                }
              }}
              style={[styles.startButton, { backgroundColor: theme.light }]}>
              <Text style={[styles.smallBtnText, { color: theme.primary }]}>
                {loading ? 'Locating…' : 'Start at my current location'}
              </Text>
            </Pressable>
            {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
          </View>
        )}

        {/* Map Controls & Live Distance Pill */}
        <View style={styles.mapControlsRow}>
          <View style={[styles.liveDistBadge, { backgroundColor: theme.light, borderColor: theme.primary }]}>
            <Text style={[styles.liveDistText, { color: theme.primary }]}>
              {distanceKm.toFixed(2)} km • {waypoints.length} pts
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
              <Text style={styles.smallBtnText}>Clear</Text>
            </Pressable>
          </View>
        </View>

        {/* Live Elevation & Surface Telemetry Preview */}
        <ElevationProfileChart illustrative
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
            <Text style={styles.saveBtnText}>Publish route</Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.paper,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 28, letterSpacing: -1,
    fontWeight: '900',
    color: palette.ink,
    marginTop: 2,
  },
  closeBtn: {
    backgroundColor: palette.paper, borderRadius: 24, padding: 12,
  },
  closeBtnText: {
    fontSize: 20,
    color: palette.muted,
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
  startButton: {
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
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
    color: palette.secondary,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 16,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    color: palette.muted,
    letterSpacing: 0.8,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: palette.paper,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink,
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
    backgroundColor: palette.paper,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: Radius.button,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  surfacePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.secondary,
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
