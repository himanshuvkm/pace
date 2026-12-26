import MapView, { Polyline, Marker } from 'react-native-maps';
import { View } from 'react-native';
import { RouteWaypoint } from '@/types/route';

export function RoutePreview({ points }: { points: RouteWaypoint[] }) {
  if (points.length < 2) return null;
  const path = points.map((p) => ({ latitude: p.lat, longitude: p.lng }));
  const lat = path.map((p) => p.latitude),
    lng = path.map((p) => p.longitude);
  const bounds = (values: number[]) => [Math.min(...values), Math.max(...values)];
  const [south, north] = bounds(lat),
    [west, east] = bounds(lng);
  return (
    <View style={{ borderRadius: 18, overflow: 'hidden', marginBottom: 16 }} pointerEvents="none">
      <MapView
        liteMode
        scrollEnabled={false}
        zoomEnabled={false}
        style={{ height: 180 }}
        initialRegion={{
          latitude: (north + south) / 2,
          longitude: (west + east) / 2,
          latitudeDelta: Math.max(0.003, (north - south) * 1.6),
          longitudeDelta: Math.max(0.003, (east - west) * 1.4),
        }}
      >
        <Polyline coordinates={path} strokeWidth={4} strokeColor="#A6331B" />
        <Marker coordinate={path[0]} pinColor="#1B4332" />
      </MapView>
    </View>
  );
}
