CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  name TEXT NOT NULL,
  avatar_url TEXT,
  auth_provider TEXT NOT NULL DEFAULT 'local',
  google_id TEXT UNIQUE,
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  bio TEXT DEFAULT '',
  gender TEXT DEFAULT '',
  mode_preference TEXT NOT NULL DEFAULT 'both',
  pace_min_per_km NUMERIC NOT NULL DEFAULT 5.30,
  preferred_distance_km NUMERIC NOT NULL DEFAULT 5.0,
  preferred_time_slot TEXT NOT NULL DEFAULT 'morning',
  running_vibe TEXT[] NOT NULL DEFAULT '{}',
  streak_count INT NOT NULL DEFAULT 1,
  last_lat DOUBLE PRECISION NOT NULL DEFAULT 28.6139,
  last_lng DOUBLE PRECISION NOT NULL DEFAULT 77.2090,
  emergency_contact TEXT DEFAULT '',
  push_token TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS run_invites (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  run_mode TEXT NOT NULL DEFAULT 'pace_partner',
  target_date TEXT NOT NULL,
  target_time TEXT NOT NULL,
  meeting_spot_name TEXT NOT NULL,
  meeting_lat DOUBLE PRECISION NOT NULL,
  meeting_lng DOUBLE PRECISION NOT NULL,
  planned_distance_km NUMERIC NOT NULL DEFAULT 5.0,
  post_run_plan TEXT,
  route_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  sender_arrived BOOLEAN NOT NULL DEFAULT false,
  receiver_arrived BOOLEAN NOT NULL DEFAULT false,
  sender_arrived_at TIMESTAMP WITH TIME ZONE,
  receiver_arrived_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  invite_id TEXT NOT NULL REFERENCES run_invites(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS routes (
  id TEXT PRIMARY KEY,
  creator_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  distance_km NUMERIC NOT NULL,
  surface_type TEXT DEFAULT 'road',
  elevation_gain_m NUMERIC DEFAULT 25,
  location_name TEXT NOT NULL,
  waypoints JSONB NOT NULL DEFAULT '[]',
  is_public BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
