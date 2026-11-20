import React, { useState } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import { Runner } from '@/types/runner';
import { useRunMode } from '@/context/mode-context';
import { RunnerCard } from './runner-card';

interface RadarViewProps {
  runners: Runner[];
  userLat?: number;
  userLng?: number;
  radiusKm: number;
  onInvite: (runner: Runner) => void;
}

export function RadarView({
  runners,
  userLat = 28.6139,
  userLng = 77.2090,
  radiusKm,
  onInvite,
}: RadarViewProps) {
  const { theme } = useRunMode();
  const [selectedRunner, setSelectedRunner] = useState<Runner | null>(runners[0] || null);

  const screenWidth = Math.min(Dimensions.get('window').width - 32, 380);
  const radarSize = screenWidth;
  const center = radarSize / 2;

  // Convert lat/lng offset to radar XY
  const getCoordinates = (runner: Runner) => {
    const latDiff = runner.last_lat - userLat;
    const lngDiff = runner.last_lng - userLng;

    // Approximate scale: 1 degree latitude ~ 111 km
    const dYKm = latDiff * 111;
    const dXKm = lngDiff * 111 * Math.cos((userLat * Math.PI) / 180);

    // Normalize to radar radius
    const maxRadius = radiusKm > 0 ? radiusKm : 10;
    const xPct = dXKm / maxRadius;
    const yPct = -dYKm / maxRadius; // North is up (-Y)

    // Clamp to stay inside circle
    const distanceNorm = Math.sqrt(xPct * xPct + yPct * yPct);
    const clampedDist = Math.min(distanceNorm, 0.92);
    const angle = Math.atan2(yPct, xPct);

    const x = center + Math.cos(angle) * clampedDist * (center - 24);
    const y = center + Math.sin(angle) * clampedDist * (center - 24);

    return { x, y };
  };

  return (
    <View style={styles.container}>
      {/* Radar Container */}
      <View style={[styles.radarCircle, { width: radarSize, height: radarSize, borderColor: theme.light }]}>
        {/* Distance Rings */}
        <View style={[styles.ring, { width: radarSize * 0.75, height: radarSize * 0.75, borderColor: '#E2E8F0' }]} />
        <View style={[styles.ring, { width: radarSize * 0.5, height: radarSize * 0.5, borderColor: '#E2E8F0' }]} />
        <View style={[styles.ring, { width: radarSize * 0.25, height: radarSize * 0.25, borderColor: '#CBD5E1' }]} />

        {/* Axis Crosshairs */}
        <View style={styles.verticalAxis} />
        <View style={styles.horizontalAxis} />

        {/* Direction Badges */}
        <Text style={[styles.cardinal, styles.north]}>N</Text>
        <Text style={[styles.cardinal, styles.south]}>S</Text>
        <Text style={[styles.cardinal, styles.east]}>E</Text>
        <Text style={[styles.cardinal, styles.west]}>W</Text>

        {/* Distance Ring Labels */}
        <Text style={styles.ringLabel}>{radiusKm} km</Text>
        <Text style={[styles.ringLabel, { top: center - (radarSize * 0.5) / 2 - 12 }]}>
          {Math.round((radiusKm / 2) * 10) / 10} km
        </Text>

        {/* Center User Dot */}
        <View style={[styles.userDot, { backgroundColor: theme.primary }]}>
          <View style={[styles.pulseRing, { borderColor: theme.primary }]} />
        </View>

        {/* Runner Pins */}
        {runners.map((runner) => {
          const { x, y } = getCoordinates(runner);
          const isSelected = selectedRunner?.id === runner.id;
          const pinColor = runner.mode_preference === 'running_date' ? '#F43F5E' : '#10B981';

          return (
            <Pressable
              key={runner.id}
              accessibilityRole="button"
              onPress={() => setSelectedRunner(runner)}
              style={[
                styles.runnerPin,
                { left: x - 15, top: y - 15, backgroundColor: pinColor },
                isSelected && styles.selectedPin,
              ]}>
              <Text style={styles.pinText}>{runner.name?.[0]?.toUpperCase() ?? 'R'}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Selected Runner Preview */}
      <View style={styles.selectionSection}>
        <Text style={styles.selectionHeading}>
          {selectedRunner ? 'SELECTED RUNNER' : 'TAP A PIN ON THE RADAR'}
        </Text>
        {selectedRunner ? (
          <RunnerCard runner={selectedRunner} onInvite={onInvite} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: 12,
  },
  radarCircle: {
    backgroundColor: '#0F172A',
    borderRadius: 9999,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  ring: {
    position: 'absolute',
    borderRadius: 9999,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  verticalAxis: {
    position: 'absolute',
    width: 1,
    height: '100%',
    backgroundColor: '#334155',
  },
  horizontalAxis: {
    position: 'absolute',
    height: 1,
    width: '100%',
    backgroundColor: '#334155',
  },
  cardinal: {
    position: 'absolute',
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
  },
  north: { top: 8 },
  south: { bottom: 8 },
  east: { right: 10 },
  west: { left: 10 },
  ringLabel: {
    position: 'absolute',
    top: 20,
    right: 20,
    color: '#475569',
    fontSize: 9,
    fontWeight: '700',
  },
  userDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  pulseRing: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    opacity: 0.6,
  },
  runnerPin: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 3,
  },
  selectedPin: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.25 }],
    zIndex: 30,
  },
  pinText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  selectionSection: {
    width: '100%',
    marginTop: 16,
  },
  selectionHeading: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#64748B',
    marginBottom: 6,
    textAlign: 'center',
  },
});
