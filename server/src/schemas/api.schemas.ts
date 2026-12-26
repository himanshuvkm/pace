import { z } from 'zod';

// Auth schemas
export const registerSchema = z.object({
  name: z
    .string('Name is required')
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email: z
    .string('Email is required')
    .trim()
    .email('Enter a valid email address')
    .max(254),
  password: z
    .string('Password must be at least 6 characters')
    .min(6, 'Password must be at least 6 characters')
    .refine(
      (val) => Buffer.byteLength(val, 'utf8') <= 72,
      'Password must be at most 72 bytes'
    ),
});

export const loginSchema = z.object({
  email: z.string().trim().email('A valid email and password are required').max(254),
  password: z.string().min(1, 'A valid email and password are required'),
});

export const googleAuthSchema = z.object({
  idToken: z.string('Google ID token is required').min(10, 'Google ID token is required').max(10_000),
});

export const onboardingSchema = z.object({
  age: z.number().int().min(18).max(120).optional(),
  gender: z.string().max(40).optional(),
  mode_preference: z.enum(['pace_partner', 'running_date', 'both']),
  pace_min_per_km: z.number().finite().min(2).max(20),
  preferred_distance_km: z.number().finite().min(1).max(100),
  preferred_time_slot: z.enum(['morning', 'evening', 'flexible']),
  running_vibe: z.array(z.string().max(40)).max(10).default([]),
});

// Users schemas
export const pushTokenSchema = z.object({
  push_token: z.string().trim().min(1, 'Valid push_token string is required').max(512),
});

export const updateProfileSchema = z.object({
  bio: z.string().max(500).optional(),
  gender: z.string().max(40).optional(),
  mode_preference: z.enum(['pace_partner', 'running_date', 'both']).optional(),
  pace_min_per_km: z.number().finite().min(2).max(20).optional(),
  preferred_distance_km: z.number().finite().min(1).max(100).optional(),
  preferred_time_slot: z.enum(['morning', 'evening', 'flexible']).optional(),
  running_vibe: z.array(z.string().max(40)).max(12).optional(),
  last_lat: z.number().finite().min(-90).max(90).optional(),
  last_lng: z.number().finite().min(-180).max(180).optional(),
  emergency_contact: z.string().max(40).optional(),
});

export const stravaSyncSchema = z
  .object({
    code: z.string().trim().min(1).max(512).optional(),
    access_token: z.string().trim().min(1).max(512).optional(),
    redirect_uri: z.string().trim().max(512).optional(),
    apply_verified_pace: z.boolean().optional(),
    demo: z.boolean().optional(),
  })
  .refine(
    (val) => Boolean(val.code || val.access_token || val.demo),
    'Provide a Strava authorization code, access_token, or demo flag'
  );

// Runners schemas
export const nearbyRunnersQuerySchema = z.object({
  mode: z.enum(['pace_partner', 'running_date', 'both']).optional().default('both'),
  radius: z.coerce.number().finite().min(0.5).max(100).optional().default(10),
  lat: z.coerce.number().finite().min(-90).max(90).optional(),
  lng: z.coerce.number().finite().min(-180).max(180).optional(),
});

// Invites schemas
export const createInviteSchema = z.object({
  receiver_id: z.string().trim().min(1, 'Receiver ID is required').max(128),
  run_mode: z.enum(['pace_partner', 'running_date']).optional().default('pace_partner'),
  target_date: z.string().trim().min(1, 'Target date is required').max(80),
  target_time: z.string().trim().min(1, 'Target time is required').max(40),
  meeting_spot_name: z.string().trim().min(1, 'Meeting spot name is required').max(200),
  meeting_lat: z.coerce.number().finite().min(-90).max(90).optional().default(28.6139),
  meeting_lng: z.coerce.number().finite().min(-180).max(180).optional().default(77.2090),
  planned_distance_km: z.coerce.number().finite().min(0.5).max(100).optional().default(5.0),
  message:z.string().trim().max(240).optional(),
  post_run_plan: z.string().max(240).nullable().optional(),
  route_id: z.string().max(128).nullable().optional(),
});

export const invitesFilterQuerySchema = z.object({
  filter: z.enum(['incoming', 'outgoing', 'all']).optional().default('all'),
});

export const updateInviteStatusSchema = z.object({
  status: z.enum(['accepted', 'declined', 'completed', 'arrived_at_spot']),
});

// Chats schemas
export const sendMessageSchema = z.object({
  content: z
    .string('Message content cannot be empty')
    .trim()
    .min(1, 'Message content cannot be empty')
    .max(2000, 'Message cannot exceed 2000 characters'),
});

// Routes schemas
const waypointSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  label: z.string().max(120).optional(),
  elevation_m: z.number().finite().min(-500).max(9000).optional(),
});

const surfaceBreakdownSchema = z.object({
  road_pct: z.number().min(0).max(100),
  trail_pct: z.number().min(0).max(100),
  track_pct: z.number().min(0).max(100).optional(),
});

export const createRouteSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(140),
    description: z.string().max(1000).optional(),
    distance_km: z.coerce.number().finite().positive().max(200).optional(),
    surface_type: z.string().max(120).optional(),
    surface_breakdown: surfaceBreakdownSchema.optional(),
    elevation_gain_m: z.coerce.number().finite().min(0).max(10000).optional(),
    elevation_profile: z.array(z.number().finite()).max(500).optional(),
    location_name: z.string().trim().min(1, 'location_name is required').max(160),
    waypoints: z.array(waypointSchema).max(2000).optional(),
    is_public: z.boolean().optional(),
  })
  .refine(
    (data) => data.distance_km !== undefined || (Array.isArray(data.waypoints) && data.waypoints.length >= 2),
    'Either distance_km or at least 2 waypoints are required'
  );

export const importGpxSchema = z.object({
  gpx_xml: z.string().min(10, 'gpx_xml string is required').max(500_000),
  title: z.string().max(140).optional(),
  description: z.string().max(1000).optional(),
  surface_type: z.string().max(120).optional(),
  surface_breakdown: surfaceBreakdownSchema.optional(),
  location_name: z.string().max(160).optional(),
  is_public: z.boolean().optional(),
});

// Runs schemas
export const cafesQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90).optional(),
  lng: z.coerce.number().finite().min(-180).max(180).optional(),
  radius: z.coerce.number().finite().min(0.5).max(100).optional().default(10),
});

export const submitReviewSchema = z.object({
  pace_accuracy: z.enum(['faster', 'spot_on', 'slower']),
  endorsements: z.array(z.string().max(40)).max(10).optional().default([]),
  notes: z.string().max(500).optional(),
});

// Safety schemas
export const startSafetyTimerSchema = z.object({
  invite_id: z.string().max(128).nullable().optional(),
  partner_name: z.string().max(120).optional(),
  meeting_spot: z.string().max(200).optional(),
  duration_minutes: z.coerce.number().finite().min(1).max(480),
  grace_minutes: z.coerce.number().finite().min(1).max(120).optional().default(30),
  emergency_contact: z.string().max(40).optional(),
  lat: z.coerce.number().finite().min(-90).max(90).optional(),
  lng: z.coerce.number().finite().min(-180).max(180).optional(),
});
