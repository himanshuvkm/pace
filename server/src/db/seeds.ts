import { query } from './index';

export async function seedInitialData(): Promise<void> {
  // Check if seed data is already present
  const existingUsers = await query<{ count: string }>('SELECT COUNT(*) as count FROM users WHERE id LIKE $1', ['seed-%']);
  const count = parseInt(existingUsers.rows[0]?.count || '0', 10);
  if (count > 0) return;

  const sampleRunners = [
    {
      id: 'seed-aarav',
      name: 'Aarav Sharma',
      email: 'aarav.sharma@runmate.local',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80',
      bio: 'Sub-20 5K chaser. Training for Delhi Half Marathon. Early riser, love tempo workouts.',
      gender: 'male',
      mode_preference: 'pace_partner',
      pace_min_per_km: 4.45,
      preferred_distance_km: 10.0,
      preferred_time_slot: 'morning',
      running_vibe: ['#Sub20_5K', '#NegativeSplits', '#MarathonTraining'],
      streak_count: 14,
      last_lat: 28.6010,
      last_lng: 77.2050,
      emergency_contact: '+919876543210',
    },
    {
      id: 'seed-riya',
      name: 'Riya Sen',
      email: 'riya.sen@runmate.local',
      avatar_url: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=256&q=80',
      bio: 'Easy conversational miles followed by iced americano at Blue Tokai. Weekend 5K runner.',
      gender: 'female',
      mode_preference: 'running_date',
      pace_min_per_km: 5.30,
      preferred_distance_km: 5.0,
      preferred_time_slot: 'morning',
      running_vibe: ['#ColdBrewLover', '#Talkative', '#WeekendMiles'],
      streak_count: 7,
      last_lat: 28.6100,
      last_lng: 77.2150,
      emergency_contact: '+919876543211',
    },
    {
      id: 'seed-kabir',
      name: 'Kabir Mehta',
      email: 'kabir.mehta@runmate.local',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80',
      bio: 'Trail runner and sunset jogger. Great conversation, zero pace ego. Post-run smoothies.',
      gender: 'male',
      mode_preference: 'both',
      pace_min_per_km: 5.15,
      preferred_distance_km: 6.5,
      preferred_time_slot: 'evening',
      running_vibe: ['#TrailRunner', '#ColdBrewLover', '#SunriseCoffee'],
      streak_count: 21,
      last_lat: 28.6250,
      last_lng: 77.2180,
      emergency_contact: '+919876543212',
    },
    {
      id: 'seed-ananya',
      name: 'Ananya Iyer',
      email: 'ananya.iyer@runmate.local',
      avatar_url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&q=80',
      bio: 'Boston Marathon qualifier aiming for 3:15. Looking for consistent weekend long-run buddies.',
      gender: 'female',
      mode_preference: 'pace_partner',
      pace_min_per_km: 4.30,
      preferred_distance_km: 15.0,
      preferred_time_slot: 'morning',
      running_vibe: ['#MarathonTraining', '#NegativeSplits', '#MorningMiles'],
      streak_count: 35,
      last_lat: 28.5920,
      last_lng: 77.2250,
      emergency_contact: '+919876543213',
    },
    {
      id: 'seed-vikram',
      name: 'Vikram Malhotra',
      email: 'vikram.malhotra@runmate.local',
      avatar_url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&q=80',
      bio: 'Casual recovery runs, sunset loops, and exploring new coffee spots on Sundays.',
      gender: 'male',
      mode_preference: 'running_date',
      pace_min_per_km: 6.00,
      preferred_distance_km: 4.0,
      preferred_time_slot: 'evening',
      running_vibe: ['#WeekendMiles', '#Talkative', '#SunriseCoffee'],
      streak_count: 5,
      last_lat: 28.6300,
      last_lng: 77.2000,
      emergency_contact: '+919876543214',
    },
    {
      id: 'seed-zara',
      name: 'Zara Khan',
      email: 'zara.khan@runmate.local',
      avatar_url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=256&q=80',
      bio: 'Morning 5Ks before the workday chaos. Pace is steady, music playlist is top notch.',
      gender: 'female',
      mode_preference: 'both',
      pace_min_per_km: 5.45,
      preferred_distance_km: 5.5,
      preferred_time_slot: 'morning',
      running_vibe: ['#MorningMiles', '#ColdBrewLover', '#NegativeSplits'],
      streak_count: 12,
      last_lat: 28.5850,
      last_lng: 77.1950,
      emergency_contact: '+919876543215',
    },
  ];

  for (const runner of sampleRunners) {
    await query(
      `INSERT INTO users (
        id, email, name, avatar_url, bio, gender, mode_preference,
        pace_min_per_km, preferred_distance_km, preferred_time_slot,
        running_vibe, streak_count, last_lat, last_lng, emergency_contact,
        onboarding_completed, auth_provider
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, true, 'local')
      ON CONFLICT (id) DO NOTHING`,
      [
        runner.id,
        runner.email,
        runner.name,
        runner.avatar_url,
        runner.bio,
        runner.gender,
        runner.mode_preference,
        runner.pace_min_per_km,
        runner.preferred_distance_km,
        runner.preferred_time_slot,
        runner.running_vibe,
        runner.streak_count,
        runner.last_lat,
        runner.last_lng,
        runner.emergency_contact,
      ]
    );
  }

  const sampleRoutes = [
    {
      id: 'route-nehru-park',
      title: 'Nehru Park Outer Loop',
      description: 'Smooth paved loop shaded by lush Gulmohar trees. Popular with early morning pacers. Great cafe spots nearby.',
      distance_km: 5.2,
      surface_type: 'Paved path / Synthetic track',
      elevation_gain_m: 18,
      location_name: 'Nehru Park, Chanakyapuri',
      waypoints: JSON.stringify([
        { lat: 28.598, lng: 77.198, label: 'Gate 2 (Rendezvous Point)' },
        { lat: 28.601, lng: 77.203, label: 'North Bend' },
        { lat: 28.595, lng: 77.202, label: 'South Lawn' },
      ]),
    },
    {
      id: 'route-lodhi-gardens',
      title: 'Lodhi Gardens Heritage Track',
      description: 'Scenic run looping around 15th-century Mughal monuments with soft dirt shoulders and manicured flowerbeds.',
      distance_km: 4.2,
      surface_type: 'Crushed stone & dirt',
      elevation_gain_m: 12,
      location_name: 'Lodhi Road, New Delhi',
      waypoints: JSON.stringify([
        { lat: 28.593, lng: 77.218, label: 'Main Gate 1' },
        { lat: 28.591, lng: 77.221, label: 'Bara Gumbad' },
        { lat: 28.589, lng: 77.219, label: 'Athpula Bridge' },
      ]),
    },
    {
      id: 'route-sanjay-van',
      title: 'Sanjay Van Woodland Trail',
      description: 'Forested dirt trail through Southern Ridge with moderate undulations and vistas of Qutub Minar.',
      distance_km: 7.5,
      surface_type: 'Natural trail & gravel',
      elevation_gain_m: 45,
      location_name: 'Sanjay Van, Qutub Institutional Area',
      waypoints: JSON.stringify([
        { lat: 28.530, lng: 77.170, label: 'Watch Tower Gate' },
        { lat: 28.525, lng: 77.175, label: 'Ridge Crest' },
      ]),
    },
    {
      id: 'route-siri-fort',
      title: 'Siri Fort Perimeter Loop',
      description: 'Wide flat loop surrounding the sports complex, marked every 500m for tempo intervals.',
      distance_km: 3.8,
      surface_type: 'Tarmac & cinder track',
      elevation_gain_m: 10,
      location_name: 'August Kranti Marg, Siri Fort',
      waypoints: JSON.stringify([
        { lat: 28.552, lng: 77.221, label: 'Complex Entrance' },
        { lat: 28.550, lng: 77.225, label: 'East Turn' },
      ]),
    },
  ];

  for (const route of sampleRoutes) {
    await query(
      `INSERT INTO routes (
        id, title, description, distance_km, surface_type,
        elevation_gain_m, location_name, waypoints, is_public
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
      ON CONFLICT (id) DO NOTHING`,
      [
        route.id,
        route.title,
        route.description,
        route.distance_km,
        route.surface_type,
        route.elevation_gain_m,
        route.location_name,
        route.waypoints,
      ]
    );
  }
}
