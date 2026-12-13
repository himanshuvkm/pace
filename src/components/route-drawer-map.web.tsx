import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Radius } from '@/constants/theme';
import { RouteWaypoint } from '@/types/route';
import { useRunMode } from '@/context/mode-context';

export interface RouteDrawerMapProps {
  centerLat: number;
  centerLng: number;
  waypoints: RouteWaypoint[];
  onAddWaypoint: (lat: number, lng: number) => void;
}

export function RouteDrawerMap({
  centerLat,
  centerLng,
  waypoints,
  onAddWaypoint,
}: RouteDrawerMapProps) {
  const { theme } = useRunMode();

  const handleAddSamplePoint = () => {
    const base = waypoints[waypoints.length - 1] || { lat: centerLat, lng: centerLng };
    const angle = waypoints.length * 1.1;
    onAddWaypoint(
      Number((base.lat + Math.cos(angle) * 0.0045).toFixed(6)),
      Number((base.lng + Math.sin(angle) * 0.0045).toFixed(6))
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🗺️ Route Waypoint Canvas (Web)</Text>
      <Text style={styles.sub}>
        Interactive vector map tracing runs on iOS & Android. On Web, add sequential GPS points below:
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={handleAddSamplePoint}
        style={[styles.addBtn, { backgroundColor: theme.primary }]}>
        <Text style={styles.addBtnText}>+ Add Next Trackpoint ({waypoints.length} points)</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#F1F5F9',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 160,
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  sub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  addBtn: {
    marginTop: 6,
    borderRadius: Radius.button,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
