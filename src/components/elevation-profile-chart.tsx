import { night, pace as palette } from '@/constants/pace';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Radius } from '@/constants/theme';
import { SurfaceBreakdown } from '@/types/route';
import { useRunMode } from '@/context/mode-context';

interface ElevationProfileChartProps {
  illustrative?: boolean;
  profile?: number[];
  elevationGainM: number;
  surfaceBreakdown?: SurfaceBreakdown;
}

export function ElevationProfileChart({
  illustrative,profile,
  elevationGainM,
  surfaceBreakdown,
}: ElevationProfileChartProps) {
  const { theme, colors } = useRunMode();
  const styles=colors===palette?lightStyles:darkStyles;
  const samples = profile && profile.length >= 2 ? profile : [215, 218, 222, 220, 224, 219, 216];
  const points = samples.length <= 80 ? samples : Array.from({ length: 80 }, (_, i) =>
    samples[Math.round(i * (samples.length - 1) / 79)]);
  const minVal = samples.reduce((low, v) => Math.min(low, v), Infinity);
  const maxVal = samples.reduce((high, v) => Math.max(high, v), -Infinity);
  const span = Math.max(1, maxVal - minVal);

  const roadPct = surfaceBreakdown?.road_pct ?? 70;
  const trailPct = surfaceBreakdown?.trail_pct ?? 20;
  const trackPct = surfaceBreakdown?.track_pct ?? Math.max(0, 100 - roadPct - trailPct);

  return (
    <View style={styles.container}>
      {/* Elevation Graph Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionLabel}>{illustrative?'ILLUSTRATIVE PROFILE':'ELEVATION'}</Text>
        <Text style={[styles.gainBadge, { color: theme.primary }]}>
          {illustrative?'No terrain data':`+${elevationGainM} m · ${minVal}–${maxVal} m ASL`}
        </Text>
      </View>

      {/* Sparkline Bar Chart */}
      <View style={styles.chartBox}>
        {points.map((val, idx) => {
          const normalized = (val - minVal) / span;
          const heightPct = Math.round(25 + normalized * 75);
          return (
            <View key={idx} style={styles.barSlot}>
              <View
                style={[
                  styles.barFill,
                  {
                    height: `${heightPct}%`,
                    backgroundColor: theme.primary,
                    opacity: 0.45 + normalized * 0.55,
                  },
                ]}
              />
            </View>
          );
        })}
      </View>

      {/* Surface Breakdown Bar & Chips */}
      <View style={styles.surfaceHeader}>
        <Text style={styles.sectionLabel}>TERRAIN</Text>
        <View style={styles.surfaceBar}>
          {roadPct > 0 ? <View style={[styles.segRoad, { flex: roadPct }]} /> : null}
          {trailPct > 0 ? <View style={[styles.segTrail, { flex: trailPct }]} /> : null}
          {trackPct > 0 ? <View style={[styles.segTrack, { flex: trackPct }]} /> : null}
        </View>
      </View>

      <View style={styles.chipRow}>
        {roadPct > 0 ? (
          <View style={styles.surfaceChip}>
            <View style={[styles.dot, { backgroundColor: '#3B82F6' }]} />
            <Text style={styles.chipText}>Road {roadPct}%</Text>
          </View>
        ) : null}
        {trailPct > 0 ? (
          <View style={styles.surfaceChip}>
            <View style={[styles.dot, { backgroundColor: '#D97706' }]} />
            <Text style={styles.chipText}>Trail {trailPct}%</Text>
          </View>
        ) : null}
        {trackPct > 0 ? (
          <View style={styles.surfaceChip}>
            <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
            <Text style={styles.chipText}>Track {trackPct}%</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const makeStyles = (palette:typeof night)=>StyleSheet.create({
  container: {
    backgroundColor: palette.paper,
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: palette.line,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: palette.muted,
    letterSpacing: 0.8,
  },
  gainBadge: {
    fontSize: 11,
    fontWeight: '800',
  },
  chartBox: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    paddingTop: 4,
    paddingHorizontal: 2,
  },
  barSlot: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  surfaceHeader: {
    marginTop: 10,
    gap: 5,
  },
  surfaceBar: {
    height: 6,
    borderRadius: 4,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: palette.line,
  },
  segRoad: {
    backgroundColor: '#3B82F6',
  },
  segTrail: {
    backgroundColor: '#D97706',
  },
  segTrack: {
    backgroundColor: '#10B981',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  surfaceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: Radius.chip,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
    color: palette.secondary,
  },
});

const lightStyles=makeStyles(palette);
const darkStyles=makeStyles(night);
