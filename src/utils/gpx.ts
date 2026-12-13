import { Platform, Share } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getApiBaseUrl } from '@/api/client';
import { RouteWaypoint } from '@/types/route';

function segmentDistanceKm(a: RouteWaypoint, b: RouteWaypoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

export function computeRouteDistanceKm(waypoints: RouteWaypoint[]): number {
  if (waypoints.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < waypoints.length; i += 1) {
    total += segmentDistanceKm(waypoints[i - 1], waypoints[i]);
  }
  return Math.round(total * 100) / 100;
}

export function synthesizeElevationProfile(waypoints: RouteWaypoint[]): {
  gainM: number;
  profile: number[];
} {
  if (waypoints.length < 2) {
    return { gainM: 0, profile: [215, 215] };
  }
  const count = Math.min(12, Math.max(6, waypoints.length * 2));
  const profile: number[] = [];
  let gainM = 0;
  for (let i = 0; i < count; i += 1) {
    const wp = waypoints[Math.min(waypoints.length - 1, Math.floor((i / (count - 1)) * (waypoints.length - 1)))];
    const seed = Math.abs(Math.sin(wp.lat * 100 + wp.lng * 100 + i));
    const ele = Math.round(214 + seed * 14);
    if (i > 0 && ele > profile[i - 1]) {
      gainM += ele - profile[i - 1];
    }
    profile.push(ele);
  }
  return { gainM: Math.max(6, gainM), profile };
}

export async function pickAndReadGpxFile(): Promise<{ name: string; content: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    type: ['application/gpx+xml', 'application/xml', 'text/xml', '*/*'],
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  let content = '';
  if (Platform.OS === 'web') {
    const resp = await fetch(asset.uri);
    content = await resp.text();
  } else {
    const file = new File(asset.uri);
    content = await file.text();
  }

  return {
    name: asset.name || 'imported-route.gpx',
    content,
  };
}

export async function exportRouteGpxFile(routeId: string, routeTitle: string): Promise<void> {
  const url = `${getApiBaseUrl()}/api/routes/${encodeURIComponent(routeId)}/gpx`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error('Could not download GPX trace from server');
  }
  const gpxXml = await resp.text();
  const safeName = routeTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || routeId;

  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined' && typeof Blob !== 'undefined') {
      const blob = new Blob([gpxXml], { type: 'application/gpx+xml' });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = `${safeName}.gpx`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(blobUrl);
      return;
    }
    await Share.share({ message: gpxXml, title: `${routeTitle}.gpx` });
    return;
  }

  const file = new File(Paths.cache, `${safeName}.gpx`);
  file.create({ overwrite: true });
  await file.write(gpxXml);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/gpx+xml',
      dialogTitle: `Export ${routeTitle} (.gpx)`,
      UTI: 'com.topografix.gpx',
    });
  } else {
    await Share.share({ message: gpxXml, title: `${routeTitle}.gpx` });
  }
}
