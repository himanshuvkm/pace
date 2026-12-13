import crypto from 'crypto';
import { routesCollection, type RouteDoc, type RouteWaypoint, type SurfaceBreakdown } from '../db';

export interface RunningRoute {
  id: string;
  creator_id: string | null;
  title: string;
  description: string;
  distance_km: number;
  surface_type: string;
  surface_breakdown: SurfaceBreakdown;
  elevation_gain_m: number;
  elevation_profile: number[];
  location_name: string;
  waypoints: RouteWaypoint[];
  source: 'curated' | 'custom' | 'gpx';
  is_public: boolean;
  created_at: string;
}

export interface CreateRouteInput {
  title: string;
  description?: string;
  distance_km?: number;
  surface_type?: string;
  surface_breakdown?: SurfaceBreakdown;
  elevation_gain_m?: number;
  elevation_profile?: number[];
  location_name: string;
  waypoints?: RouteWaypoint[];
  source?: 'curated' | 'custom' | 'gpx';
  is_public?: boolean;
}

export interface ImportGpxInput {
  gpx_xml: string;
  title?: string;
  description?: string;
  surface_type?: string;
  surface_breakdown?: SurfaceBreakdown;
  location_name?: string;
  is_public?: boolean;
}

function createHttpError(message: string, status: number): Error & { status: number } {
  const error = new Error(message) as Error & { status: number };
  error.status = status;
  return error;
}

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
  if (!Array.isArray(waypoints) || waypoints.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < waypoints.length; i += 1) {
    total += segmentDistanceKm(waypoints[i - 1], waypoints[i]);
  }
  return Math.round(total * 100) / 100;
}

function downsampleArray(values: number[], targetPoints = 12): number[] {
  if (values.length <= targetPoints) return values.map((v) => Math.round(v));
  const sampled: number[] = [];
  const step = (values.length - 1) / (targetPoints - 1);
  for (let i = 0; i < targetPoints; i += 1) {
    const idx = Math.round(i * step);
    sampled.push(Math.round(values[idx]));
  }
  return sampled;
}

export function buildElevationTelemetry(
  waypoints: RouteWaypoint[],
  explicitGainM?: number,
  explicitProfile?: number[]
): { elevation_gain_m: number; elevation_profile: number[] } {
  if (Array.isArray(explicitProfile) && explicitProfile.length >= 2) {
    let gain = 0;
    for (let i = 1; i < explicitProfile.length; i += 1) {
      if (explicitProfile[i] > explicitProfile[i - 1]) {
        gain += explicitProfile[i] - explicitProfile[i - 1];
      }
    }
    return {
      elevation_gain_m: explicitGainM ?? Math.round(gain),
      elevation_profile: downsampleArray(explicitProfile, 12),
    };
  }

  const withElevation = waypoints.filter((w) => typeof w.elevation_m === 'number' && Number.isFinite(w.elevation_m));
  if (withElevation.length >= 2) {
    let gain = 0;
    const rawElevations = withElevation.map((w) => Number(w.elevation_m));
    for (let i = 1; i < rawElevations.length; i += 1) {
      if (rawElevations[i] > rawElevations[i - 1]) {
        gain += rawElevations[i] - rawElevations[i - 1];
      }
    }
    return {
      elevation_gain_m: explicitGainM ?? Math.round(gain),
      elevation_profile: downsampleArray(rawElevations, 12),
    };
  }

  // Synthesize deterministic micro-elevation curve from coordinates for visual telemetry
  const baseElevation = 215;
  const targetGain = Math.max(4, Math.round(explicitGainM ?? Math.max(8, waypoints.length * 4)));
  const count = Math.max(6, Math.min(10, waypoints.length > 1 ? waypoints.length * 2 : 8));
  const profile: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const phase = (i / (count - 1)) * Math.PI;
    const delta = Math.round(Math.sin(phase) * (targetGain * 0.65));
    profile.push(baseElevation + delta);
  }
  return {
    elevation_gain_m: targetGain,
    elevation_profile: profile,
  };
}

export function inferSurfaceBreakdown(
  surfaceType: string,
  explicit?: SurfaceBreakdown
): SurfaceBreakdown {
  if (explicit && typeof explicit.road_pct === 'number' && typeof explicit.trail_pct === 'number') {
    const road = Math.max(0, Math.min(100, Math.round(explicit.road_pct)));
    const trail = Math.max(0, Math.min(100 - road, Math.round(explicit.trail_pct)));
    const track = Math.max(0, 100 - road - trail);
    return { road_pct: road, trail_pct: trail, track_pct: track };
  }

  const lower = (surfaceType || '').toLowerCase();
  if (lower.includes('trail') || lower.includes('dirt') || lower.includes('gravel')) {
    return { road_pct: 15, trail_pct: 85, track_pct: 0 };
  }
  if (lower.includes('track') || lower.includes('cinder') || lower.includes('synthetic')) {
    return { road_pct: 55, trail_pct: 15, track_pct: 30 };
  }
  return { road_pct: 85, trail_pct: 15, track_pct: 0 };
}

function serializeRoute(row: RouteDoc): RunningRoute {
  const waypoints = Array.isArray(row.waypoints) ? row.waypoints : [];
  const telemetry = buildElevationTelemetry(waypoints, row.elevation_gain_m, row.elevation_profile);
  return {
    id: row.id,
    creator_id: row.creator_id,
    title: row.title,
    description: row.description || '',
    distance_km: Number(row.distance_km),
    surface_type: row.surface_type || 'Paved road',
    surface_breakdown: inferSurfaceBreakdown(row.surface_type, row.surface_breakdown),
    elevation_gain_m: Number(row.elevation_gain_m ?? telemetry.elevation_gain_m),
    elevation_profile: telemetry.elevation_profile,
    location_name: row.location_name,
    waypoints,
    source: row.source || (row.creator_id ? 'custom' : 'curated'),
    is_public: row.is_public,
    created_at: row.created_at.toISOString(),
  };
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function parseGpxXml(gpxXml: string): {
  title: string | null;
  description: string | null;
  waypoints: RouteWaypoint[];
} {
  if (!gpxXml || typeof gpxXml !== 'string' || !gpxXml.includes('<gpx')) {
    throw createHttpError('Invalid GPX XML: missing <gpx> root element', 400);
  }

  const nameMatch =
    gpxXml.match(/<trk>[\s\S]*?<name>([\s\S]*?)<\/name>/i) ||
    gpxXml.match(/<metadata>[\s\S]*?<name>([\s\S]*?)<\/name>/i) ||
    gpxXml.match(/<name>([\s\S]*?)<\/name>/i);
  const descMatch = gpxXml.match(/<desc>([\s\S]*?)<\/desc>/i);

  const rawPoints: RouteWaypoint[] = [];
  const pointRegex = /<(trkpt|rtept|wpt)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/gi;
  let match: RegExpExecArray | null;

  while ((match = pointRegex.exec(gpxXml)) !== null) {
    const attrs = match[2] || '';
    const inner = match[3] || '';
    const latMatch = attrs.match(/\blat\s*=\s*["']([^"']+)["']/i);
    const lonMatch = attrs.match(/\blon\s*=\s*["']([^"']+)["']/i);
    if (!latMatch || !lonMatch) continue;

    const lat = Number(latMatch[1]);
    const lng = Number(lonMatch[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      continue;
    }

    const eleMatch = inner.match(/<ele>([\s\S]*?)<\/ele>/i);
    const ptNameMatch = inner.match(/<name>([\s\S]*?)<\/name>/i);
    const elevation = eleMatch ? Number(eleMatch[1].trim()) : undefined;

    rawPoints.push({
      lat: Math.round(lat * 1e6) / 1e6,
      lng: Math.round(lng * 1e6) / 1e6,
      label: ptNameMatch ? decodeXmlEntities(ptNameMatch[1].trim()) : undefined,
      elevation_m: elevation !== undefined && Number.isFinite(elevation) ? Math.round(elevation * 10) / 10 : undefined,
    });
  }

  if (rawPoints.length < 2) {
    throw createHttpError('GPX file must contain at least 2 valid trackpoints or waypoints', 400);
  }

  // Downsample dense GPS files (> 120 pts) while preserving start, end, and labeled points
  let waypoints = rawPoints;
  if (rawPoints.length > 120) {
    const stride = Math.ceil(rawPoints.length / 100);
    waypoints = rawPoints.filter(
      (pt, idx) => idx === 0 || idx === rawPoints.length - 1 || Boolean(pt.label) || idx % stride === 0
    );
  }

  return {
    title: nameMatch ? decodeXmlEntities(nameMatch[1].trim()) : null,
    description: descMatch ? decodeXmlEntities(descMatch[1].trim()) : null,
    waypoints,
  };
}

export function serializeRouteToGpx(route: RunningRoute): string {
  const createdIso = route.created_at || new Date().toISOString();
  const trackpoints = route.waypoints
    .map((wp, idx) => {
      const ele =
        typeof wp.elevation_m === 'number'
          ? wp.elevation_m
          : route.elevation_profile[
              Math.min(
                route.elevation_profile.length - 1,
                Math.floor((idx / Math.max(1, route.waypoints.length - 1)) * (route.elevation_profile.length - 1))
              )
            ] ?? 215;
      const nameTag = wp.label ? `\n        <name>${escapeXml(wp.label)}</name>` : '';
      return `      <trkpt lat="${wp.lat}" lon="${wp.lng}">\n        <ele>${ele}</ele>${nameTag}\n      </trkpt>`;
    })
    .join('\n');

  const namedWaypoints = route.waypoints
    .filter((wp) => Boolean(wp.label))
    .map(
      (wp) =>
        `  <wpt lat="${wp.lat}" lon="${wp.lng}">\n    <name>${escapeXml(wp.label!)}</name>\n  </wpt>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="RunMate" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(route.title)}</name>
    <desc>${escapeXml(route.description || `${route.distance_km} km route in ${route.location_name}`)}</desc>
    <time>${createdIso}</time>
  </metadata>
${namedWaypoints ? `${namedWaypoints}\n` : ''}  <trk>
    <name>${escapeXml(route.title)}</name>
    <trkseg>
${trackpoints}
    </trkseg>
  </trk>
</gpx>
`;
}

export async function getRoutes(): Promise<RunningRoute[]> {
  const rows = await routesCollection()
    .find({ is_public: true }, { projection: { _id: 0 } })
    .sort({ created_at: -1 })
    .toArray();

  return rows.map(serializeRoute);
}

export async function getRouteById(routeId: string): Promise<RunningRoute> {
  const row = await routesCollection().findOne({ id: routeId }, { projection: { _id: 0 } });
  if (!row) {
    throw createHttpError('Route not found', 404);
  }
  return serializeRoute(row);
}

export async function createRoute(
  creatorId: string,
  input: CreateRouteInput
): Promise<RunningRoute> {
  const id = crypto.randomUUID();
  const createdAt = new Date();
  const waypoints = Array.isArray(input.waypoints) ? input.waypoints : [];
  const computedDistance = computeRouteDistanceKm(waypoints);
  const distanceKm =
    typeof input.distance_km === 'number' && input.distance_km > 0
      ? Math.round(input.distance_km * 100) / 100
      : Math.max(0.1, computedDistance);

  const surfaceType = input.surface_type || 'Paved road';
  const surfaceBreakdown = inferSurfaceBreakdown(surfaceType, input.surface_breakdown);
  const telemetry = buildElevationTelemetry(waypoints, input.elevation_gain_m, input.elevation_profile);

  const doc: RouteDoc = {
    id,
    creator_id: creatorId,
    title: input.title.trim(),
    description: (input.description || '').trim(),
    distance_km: distanceKm,
    surface_type: surfaceType,
    surface_breakdown: surfaceBreakdown,
    elevation_gain_m: telemetry.elevation_gain_m,
    elevation_profile: telemetry.elevation_profile,
    location_name: input.location_name.trim(),
    waypoints,
    source: input.source || 'custom',
    is_public: input.is_public ?? true,
    created_at: createdAt,
  };

  await routesCollection().insertOne({ ...doc });
  return serializeRoute(doc);
}

export async function importGpxRoute(
  creatorId: string,
  input: ImportGpxInput
): Promise<RunningRoute> {
  const parsed = parseGpxXml(input.gpx_xml);
  const distanceKm = Math.max(0.1, computeRouteDistanceKm(parsed.waypoints));
  const telemetry = buildElevationTelemetry(parsed.waypoints);

  const first = parsed.waypoints[0];
  const title = (input.title || parsed.title || 'Imported GPX Route').trim();
  const locationName =
    (input.location_name || `GPS Start (${first.lat.toFixed(3)}, ${first.lng.toFixed(3)})`).trim();
  const description =
    (input.description ||
      parsed.description ||
      `Imported GPX route with ${parsed.waypoints.length} trackpoints`).trim();

  return createRoute(creatorId, {
    title,
    description,
    distance_km: distanceKm,
    surface_type: input.surface_type || 'Mixed road & trail',
    surface_breakdown: input.surface_breakdown,
    elevation_gain_m: telemetry.elevation_gain_m,
    elevation_profile: telemetry.elevation_profile,
    location_name: locationName,
    waypoints: parsed.waypoints,
    source: 'gpx',
    is_public: input.is_public ?? true,
  });
}
