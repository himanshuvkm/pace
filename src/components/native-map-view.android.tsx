import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeMapViewProps } from './native-map-view';
import { StreetMap } from './street-map';

export function NativeMapView({
  userLat,
  userLng,
  runners,
  radiusKm,
  onLocationChange,
  onInvite,
}: NativeMapViewProps) {
  const [selected, setSelected] = useState<string>();
  const runner = runners.find((item) => item.id === selected);
  return (
    <View style={{ flex: 1 }}>
      <StreetMap
        mode="nearby"
        center={[userLat, userLng]}
        radius={radiusKm}
        points={runners.map((r) => [r.last_lat, r.last_lng, r.match_score])}
        onMove={(lat, lng) => {
          setSelected(undefined);
          onLocationChange(lat, lng);
        }}
        onSelect={(index) => setSelected(runners[index]?.id)}
      />
      {runner && (
        <View style={styles.card}>
          <Pressable onPress={() => onInvite(runner)} style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontWeight: '700' }}>
              {runner.name} · {runner.match_score}% match
            </Text>
            <Text>{runner.pace_min_per_km} min/km · Invite to run →</Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Close runner"
            hitSlop={12}
            onPress={() => setSelected(undefined)}
          >
            <Text style={{ fontSize: 22 }}>×</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 10,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    backgroundColor: 'white',
  },
});
