import { pace as palette } from '@/constants/pace';
import React, { useState } from 'react';
import {
  ScrollView,
  useWindowDimensions,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
  const [selectedRunner, setSelectedRunner] = useState<Runner | null>(runners[0] || null);

  const { width } = useWindowDimensions();
  const mapSize = Math.min(width - 32, 540);
  const center = mapSize / 2;

  // Convert lat/lng offsets to map visual XY
  const getCoordinates = (lat: number, lng: number) => {
    const latDiff = lat - userLat;
    const lngDiff = lng - userLng;

    const dYKm = latDiff * 111;
    const dXKm = lngDiff * 111 * Math.cos((userLat * Math.PI) / 180);

    const maxRadius = radiusKm > 0 ? radiusKm : 10;
    const xPct = dXKm / maxRadius;
    const yPct = -dYKm / maxRadius; // North is up (-Y)

    const distanceNorm = Math.sqrt(xPct * xPct + yPct * yPct);
    const clampedDist = Math.min(distanceNorm, 0.94);
    const angle = Math.atan2(yPct, xPct);

    const x = center + Math.cos(angle) * clampedDist * (center - 30);
    const y = center + Math.sin(angle) * clampedDist * (center - 30);

    return { x, y, outOfBounds: distanceNorm > 1 };
  };

  // Click on map to relocate search center
  const handleMapClick = (event: any) => {
    const nativeEvent = event.nativeEvent;
    const clickX = nativeEvent.locationX ?? nativeEvent.layerX ?? center;
    const clickY = nativeEvent.locationY ?? nativeEvent.layerY ?? center;

    const relX = (clickX - center) / (center - 30);
    const relY = (clickY - center) / (center - 30);

    const dXKm = relX * radiusKm;
    const dYKm = -relY * radiusKm;

    const latOffset = dYKm / 111;
    const lngOffset = dXKm / (111 * Math.cos((userLat * Math.PI) / 180));

    onLocationChange(userLat + latOffset, userLng + lngOffset);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Interactive Web Vector Map Container */}
      <View
        style={[
          styles.mapBoard,
          { width: mapSize, height: mapSize },
        ]}
        onPointerDown={handleMapClick}>
        {/* Subtle Map Grid Lines */}
        <View style={styles.gridLineH} />
        <View style={styles.gridLineV} />

        {/* Dynamic Proximity Radius Circle */}
        <View
          style={[
            styles.radiusCircle,
            {
              width: mapSize - 40,
              height: mapSize - 40,
              left: 20,
              top: 20,
              borderColor: mode === 'running_date' ? '#C52668' : palette.blue,
              backgroundColor:
                mode === 'running_date'
                  ? 'rgba(197, 38, 104, 0.08)'
                  : 'rgba(57, 69, 235, 0.08)',
            },
          ]}
        />
        <View
          style={[
            styles.innerCircle,
            {
              width: (mapSize - 40) * 0.5,
              height: (mapSize - 40) * 0.5,
              left: center - ((mapSize - 40) * 0.5) / 2,
              top: center - ((mapSize - 40) * 0.5) / 2,
            },
          ]}
        />

        {/* Radius Distance Labels */}
        <Text style={[styles.radiusLabel, { top: 26 }]}>{radiusKm} km radius</Text>
        <Text style={[styles.radiusLabel, { top: center - ((mapSize - 40) * 0.5) / 2 + 4 }]}>
          {Math.round((radiusKm / 2) * 10) / 10} km
        </Text>

        {/* User Search Center Marker */}
        <View style={[styles.userMarker, { left: center - 16, top: center - 16 }]}>
          <View style={[styles.userPulse, { borderColor: theme.primary }]} />
          <View style={[styles.userCenter, { backgroundColor: theme.primary }]}>
            <Text style={styles.userText}>YOU</Text>
          </View>
        </View>

        {/* Runner Markers */}
        {runners.map((runner) => {
          const { x, y } = getCoordinates(runner.last_lat, runner.last_lng);
          const isSelected = selectedRunner?.id === runner.id;
          const pinColor = runner.mode_preference === 'running_date' ? '#C52668' : palette.blue;

          return (
            <Pressable
              key={runner.id}
              accessibilityRole="button"
              onPress={(e) => {
                e.stopPropagation();
                setSelectedRunner(runner);
              }}
              style={[
                styles.runnerPin,
                { left: x - 18, top: y - 18, backgroundColor: pinColor },
                isSelected && styles.selectedRunnerPin,
              ]}>
              <View style={[styles.scoreBadge, { backgroundColor: pinColor }]}>
                <Text style={styles.scoreText}>{runner.match_score}%</Text>
              </View>
              <Text style={styles.pinText}>{runner.name?.[0]?.toUpperCase() ?? 'R'}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Selected Runner Callout Card / Action Drawer */}
      {selectedRunner ? (
        <View style={styles.drawerCard}>
          <View style={styles.drawerHeader}>
            <View>
              <Text style={styles.drawerName}>{selectedRunner.name}</Text>
              <Text style={styles.drawerSub}>
                {selectedRunner.pace_min_per_km} min/km • {selectedRunner.distance_km} km away
              </Text>
            </View>
            <View style={[styles.matchChip, { backgroundColor: theme.light }]}>
              <Text style={[styles.matchChipText, { color: theme.primary }]}>
                {selectedRunner.match_score}% Match
              </Text>
            </View>
          </View>

          <Text style={styles.drawerBio} numberOfLines={2}>
            {selectedRunner.bio}
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => onInvite(selectedRunner)}
            style={[styles.inviteBtn, { backgroundColor: theme.primary }]}>
            <Text style={styles.inviteBtnText}>Invite to run</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Helper Footer */}
      <View style={styles.footerNote}>
        <Text style={styles.footerText}>
          Tap the map to move the pin • {isGpsActive ? 'GPS' : '' + (addressName || 'Custom Location')}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  mapBoard: {
    position: 'relative',
    backgroundColor: palette.paper,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: palette.line,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  gridLineH: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: palette.line,
  },
  gridLineV: {
    position: 'absolute',
    left: '50%',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: palette.line,
  },
  radiusCircle: {
    position: 'absolute',
    borderRadius: 9999,
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  innerCircle: {
    position: 'absolute',
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderStyle: 'dotted',
  },
  radiusLabel: {
    position: 'absolute',
    left: 28,
    fontSize: 10,
    fontWeight: '700',
    color: palette.muted,
  },
  userMarker: {
    position: 'absolute',
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  userPulse: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    opacity: 0.35,
  },
  userCenter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '900',
  },
  runnerPin: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 5,
    cursor: 'pointer' as any,
  },
  selectedRunnerPin: {
    transform: [{ scale: 1.2 }],
    borderColor: palette.ink,
    zIndex: 15,
  },
  scoreBadge: {
    position: 'absolute',
    top: -8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  scoreText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
  },
  pinText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  drawerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 14,
    marginTop: 14,
    width: '92%',
    maxWidth: 480,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  drawerName: {
    fontSize: 16,
    fontWeight: '700',
    color: palette.ink,
  },
  drawerSub: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.muted,
    marginTop: 2,
  },
  matchChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  matchChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  drawerBio: {
    fontSize: 12,
    color: palette.secondary,
    marginBottom: 12,
    lineHeight: 18,
  },
  inviteBtn: {
    borderRadius: Radius.button,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  footerNote: {
    marginTop: 8,
    paddingHorizontal: 16,
  },
  footerText: {
    fontSize: 11,
    color: palette.muted,
    textAlign: 'center',
  },
});
