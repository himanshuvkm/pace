import { pace as palette } from '@/constants/pace';
import {Image} from 'expo-image';
import {resolveAssetUrl} from '@/api/client';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import MapView, { Marker, Circle, Callout } from 'react-native-maps';
import { Radius } from '@/constants/theme';
import { Runner } from '@/types/runner';
import { useRunMode } from '@/context/mode-context';

export interface NativeMapViewProps {
  userLat: number;
  userLng: number;
  radiusKm: number;
  runners: Runner[];
  onLocationChange: (lat: number, lng: number) => void;
  onInvite: (runner: Runner) => void;
  addressName?: string;
  isGpsActive?: boolean;
}

export function NativeMapView({
  userLat,
  userLng,
  radiusKm,
  runners,
  onLocationChange,
  onInvite,
  addressName,
  isGpsActive,
}: NativeMapViewProps) {
  const { mode, theme } = useRunMode();
  const mapRef = useRef<MapView>(null);

  // Approximate lat/lng delta to frame radius comfortably
  const latitudeDelta = (radiusKm / 111) * 2.6;
  const longitudeDelta = (radiusKm / (111 * Math.cos((userLat * Math.PI) / 180))) * 2.6;

  // Animate map camera whenever userLat or userLng changes
  useEffect(() => {
    mapRef.current?.animateToRegion(
      {
        latitude: userLat,
        longitude: userLng,
        latitudeDelta,
        longitudeDelta,
      },
      600
    );
  }, [userLat, userLng, latitudeDelta, longitudeDelta]);

  const circleFillColor =
    mode === 'running_date' ? 'rgba(27, 67, 50, 0.12)' : 'rgba(166, 51, 27, 0.12)';
  const circleStrokeColor = mode === 'running_date' ? '#1B4332' : palette.blue;

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={{
          latitude: userLat,
          longitude: userLng,
          latitudeDelta,
          longitudeDelta,
        }}>
        {/* Dynamic Proximity Radius Circle */}
        <Circle
          center={{ latitude: userLat, longitude: userLng }}
          radius={radiusKm * 1000}
          fillColor={circleFillColor}
          strokeColor={circleStrokeColor}
          strokeWidth={2}
        />

        {/* Draggable User Center Pin */}
        <Marker
          coordinate={{ latitude: userLat, longitude: userLng }}
          draggable
          onDragEnd={(e) => {
            const { latitude, longitude } = e.nativeEvent.coordinate;
            onLocationChange(latitude, longitude);
          }}>
          <View style={[styles.userMarkerContainer, { borderColor: theme.primary }]}>
            <View style={[styles.userPulse, { borderColor: theme.primary }]} />
            <View style={[styles.userCenterDot, { backgroundColor: theme.primary }]}>
              <Text style={styles.userDotText}>YOU</Text>
            </View>
          </View>
          <Callout tooltip>
            <View style={styles.calloutBubble}>
              <Text style={styles.calloutTitle}>Search Center</Text>
              <Text style={styles.calloutSub}>
                {addressName || `${userLat.toFixed(4)}, ${userLng.toFixed(4)}`}
              </Text>
              <Text style={styles.calloutHint}>
                {isGpsActive ? 'Using your location' : 'Drag pin to discover other areas'}
              </Text>
            </View>
          </Callout>
        </Marker>

        {/* Nearby Runner Markers */}
        {runners.map((runner) => {
          const isDateMode = runner.mode_preference === 'running_date';
          const pinBg = isDateMode ? '#1B4332' : palette.blue;
          const photo=resolveAssetUrl(runner.avatar_thumbnail_url||runner.avatar_url);

          return (
            <Marker
              key={runner.id}
              coordinate={{ latitude: runner.last_lat, longitude: runner.last_lng }}
              tracksViewChanges={!!photo}>
              <View style={styles.runnerPinWrapper}>
                {/* Score Pill */}
                <View style={[styles.scoreBadge, { backgroundColor: pinBg }]}>
                  <Text style={styles.scoreText}>{runner.match_score}%</Text>
                </View>

                {/* Avatar Pin */}
                <View style={[styles.runnerMarker, { backgroundColor: pinBg }]}>
                  {photo?<Image style={{width:29,height:29,borderRadius:15}} source={photo}/>:<Text style={styles.runnerInitial}>
                    {runner.name?.[0]?.toUpperCase() ?? 'R'}
                  </Text>}
                </View>
              </View>

              <Callout tooltip onPress={() => onInvite(runner)}>
                <View style={styles.runnerCallout}>
                  <View style={styles.calloutHeader}>
                    <Text style={styles.calloutRunnerName}>{runner.name}</Text>
                    <Text style={styles.calloutStreak}>{runner.streak_count}d</Text>
                  </View>
                  <Text style={styles.calloutRunnerBio} numberOfLines={2}>
                    {runner.bio}
                  </Text>
                  <View style={styles.calloutStats}>
                    <Text style={styles.calloutStatItem}>{runner.pace_min_per_km} min/km</Text>
                    <Text style={styles.calloutStatItem}>{runner.distance_km.toFixed(1)} km away</Text>
                  </View>
                  <Pressable style={[styles.calloutInviteBtn, { backgroundColor: theme.primary }]}>
                    <Text style={styles.calloutInviteText}>Invite to run ➔</Text>
                  </Pressable>
                </View>
              </Callout>
            </Marker>
          );
        })}
      </MapView>

      {/* Floating Map Overlay Info Banner */}
      <View style={styles.overlayBanner}>
        <Text style={styles.overlayText}>
          Showing {runners.length} runner{runners.length === 1 ? '' : 's'} within {radiusKm} km • Drag pin to relocate
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  map: {
    ...StyleSheet.absoluteFill,
  },
  userMarkerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
  },
  userPulse: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    opacity: 0.4,
  },
  userCenterDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  userDotText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  runnerPinWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
    marginBottom: -4,
    zIndex: 2,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  scoreText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  runnerMarker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  runnerInitial: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  calloutBubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: palette.line,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
    minWidth: 160,
  },
  calloutTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.ink,
  },
  calloutSub: {
    fontSize: 11,
    color: palette.secondary,
    marginTop: 2,
  },
  calloutHint: {
    fontSize: 9,
    color: palette.muted,
    marginTop: 4,
    fontStyle: 'italic',
  },
  runnerCallout: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: palette.line,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
    width: 240,
  },
  calloutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  calloutRunnerName: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.ink,
  },
  calloutStreak: {
    fontSize: 11,
    fontWeight: '600',
    color: '#EA580C',
  },
  calloutRunnerBio: {
    fontSize: 11,
    color: palette.secondary,
    marginBottom: 8,
  },
  calloutStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: palette.paper,
    borderRadius: 6,
    padding: 6,
    marginBottom: 8,
  },
  calloutStatItem: {
    fontSize: 11,
    fontWeight: '600',
    color: palette.secondary,
  },
  calloutInviteBtn: {
    borderRadius: Radius.button,
    paddingVertical: 6,
    alignItems: 'center',
  },
  calloutInviteText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  overlayBanner: {
    position: 'absolute',
    bottom: 12,
    left: 16,
    right: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  overlayText: {
    color: palette.paper,
    fontSize: 11,
    fontWeight: '600',
  },
});
