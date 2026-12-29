import { StreetMap } from './street-map';
import { pace as palette } from '@/constants/pace';
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { RouteWaypoint } from '@/types/route';
import { useRunMode } from '@/context/mode-context';

export interface RouteDrawerMapProps {
  expanded?: boolean;
  centerLat: number;
  centerLng: number;
  waypoints: RouteWaypoint[];
  onAddWaypoint: (lat: number, lng: number) => void;
}

export function RouteDrawerMap({
  expanded,
  centerLat,
  centerLng,
  waypoints,
  onAddWaypoint,
}: RouteDrawerMapProps) {
  const { theme } = useRunMode();

  return (
    <View style={[styles.container, expanded && { flex: 1 }]}>
      {Platform.OS === 'android' ? (
        <StreetMap
          mode="route"
          center={[centerLat, centerLng]}
          points={waypoints.map((p) => [p.lat, p.lng])}
          onMove={onAddWaypoint}
        />
      ) : (
        <MapView
          style={styles.map}
          initialRegion={{
            latitude: centerLat,
            longitude: centerLng,
            latitudeDelta: 0.025,
            longitudeDelta: 0.025,
          }}
          onPress={(e) => {
            const { latitude, longitude } = e.nativeEvent.coordinate;
            onAddWaypoint(latitude, longitude);
          }}
        >
          {waypoints.length >= 2 ? (
            <Polyline
              coordinates={waypoints.map((wp) => ({ latitude: wp.lat, longitude: wp.lng }))}
              strokeColor={theme.primary}
              strokeWidth={4}
            />
          ) : null}

          {waypoints.map((wp, idx) => (
            <Marker
              key={`${idx}-${wp.lat}-${wp.lng}`}
              coordinate={{ latitude: wp.lat, longitude: wp.lng }}
            >
              <View
                style={[
                  styles.wpDot,
                  {
                    backgroundColor:
                      idx === 0
                        ? '#10B981'
                        : idx === waypoints.length - 1
                          ? '#EF4444'
                          : theme.primary,
                  },
                ]}
              >
                <Text style={styles.wpNum}>{idx + 1}</Text>
              </View>
            </Marker>
          ))}
        </MapView>
      )}

      <View style={styles.hintPill}>
        <Text style={styles.hintText}>
          Tap anywhere on the map to trace route waypoints ({waypoints.length} added)
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 280,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: palette.line,
    position: 'relative',
  },
  map: {
    ...StyleSheet.absoluteFill,
  },
  wpDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wpNum: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  hintPill: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  hintText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});
