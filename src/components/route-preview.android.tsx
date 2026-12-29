import { svgDataUri } from '@/utils/svg';
import { View } from 'react-native';
import { Image } from 'expo-image';
import type { RouteWaypoint } from '@/types/route';

// A route list can contain many previews. Draw each path without a WebView per row.
export function RoutePreview({ points }: { points: RouteWaypoint[] }) {
  // Bound the thumbnail work even for dense GPX recordings. Keep both ends.
  const stride = Math.max(1, Math.ceil(points.length / 640));
  const path = points.filter((p, i) => (i % stride === 0 || i === points.length - 1)
    && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (path.length < 2) return null;
  const longitudeScale = Math.cos((path[0].lat * Math.PI) / 180);
  const x = path.map((p) => p.lng * longitudeScale);
  const y = path.map((p) => -p.lat);
  const left = Math.min(...x),
    top = Math.min(...y);
  const width = Math.max(...x) - left,
    height = Math.max(...y) - top;
  const scale = Math.min(280 / (width || 1e-9), 140 / (height || 1e-9));
  const line = path.map((_, i) => [
    160 + (x[i] - left - width / 2) * scale,
    90 + (y[i] - top - height / 2) * scale,
  ]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 320 180">
    <polyline points="${line.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#A6331B" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="${line[0][0]}" cy="${line[0][1]}" r="7" fill="#1B4332" stroke="white" stroke-width="2"/>
  </svg>`;
  return (
    <View style={{ backgroundColor: '#edf0e8', borderRadius: 18, marginBottom: 16 }}>
      <Image
        source={svgDataUri(svg)}
        contentFit="contain"
        style={{ height: 180 }}
      />
    </View>
  );
}
