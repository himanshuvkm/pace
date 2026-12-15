# RunMate — Master Execution Plan & Project Roadmap

> **Reference Documents:**
> - Strategic Vision & Specs: [pacedetails.md](file:///home/himanshu/Documents/Projects/pace/pacedetails.md)
> - Architectural Guidelines: [AGENTS.md](file:///home/himanshu/Documents/Projects/pace/AGENTS.md)
> - Current Local Time: November 2026

---

## 1. Executive Status Assessment

### 1.1 Project Overview
**RunMate** is a dual-mode running social platform addressing the solitary runner's dilemma by pairing runners hyper-locally (3–10 km) for either **Athletic Mode** ("Pace Partner", focused on pace calibration ±15–30 sec/km) or **Social Mode** ("Running Date", focused on casual conversational miles and post-run coffee).

### 1.2 Current Implementation State (What is Completed)
The project has successfully established a clean, robust, full-stack foundation:

| Capability | Backend State | Mobile Client State | Status |
| :--- | :--- | :--- | :--- |
| **Authentication & Tokens** | Express + JWT (HS256) + bcryptjs + Google OAuth verification | `AuthContext` + `expo-secure-store` + login/register/Google screens | ✅ Complete |
| **Athletic Passport & Onboarding** | SQL schema (`users`), onboarding update endpoint | Multi-step onboarding: pace, distance, slot, vibes chips | ✅ Complete |
| **Dual-Mode Engine** | `mode_preference` filtering (`pace_partner`, `running_date`, `both`) | Theme switching between Emerald (`#10B981`) and Rose (`#F43F5E`) | ✅ Complete |
| **Pace Compatibility Engine** | Haversine formula + pace delta score formula $\max(50, 100 - \Delta p \times 20)$ | Visual compatibility percentage chips on runner cards | ✅ Complete |
| **Runner Discovery** | `/api/runners` with distance calculation, radius filtering, seed runners | Feed list (`FlatList`) + 2D mathematical `RadarView` | ✅ Complete |
| **Rendezvous Protocol** | `run_invites` schema, state machine (`pending`, `accepted`, `declined`, `completed`) | `SendInviteModal` (5-point contract) + `InvitesScreen` (inbox/outbox) | ✅ Complete |
| **Coordination Chat** | `/api/chats/:inviteId` (GET/POST) gated by accepted invite status | `ChatScreen` with optimistic UI updates and 3-second polling sync | ✅ Complete |
| **Safety Beacon** | Emergency phone in user profile, PATCH endpoint | `SafetyBeaconModal` with WhatsApp & SMS deep links + GPS pin | ✅ Complete |
| **Curated Routes** | `routes` schema with distance, waypoints JSONB, elevation | `RoutesScreen` with route cards and "Find Partners" trigger | ✅ Complete |
| **Test Coverage & Quality** | 32 Jest unit & integration tests passing 100% | TypeScript (`tsc --noEmit`) and Expo Lint (`expo lint`) passing 100% | ✅ Complete |

---

### 1.3 Gap Analysis (What is Missing Relative to `pacedetails.md`)
While the functional logic is operational, several core requirements and advanced capabilities from `pacedetails.md` remain to be completed:

1. **Hardware Geolocation (`expo-location`)**: Currently, coordinates are hardcoded or read from static user profiles. The client lacks dynamic hardware GPS polling, permission dialogs, and geocoding fallbacks.
2. **Interactive Native Vector Maps**: `pacedetails.md` specifies GPU-accelerated 60fps mapping with draggable user pins, translucent radius overlays, and custom markers. The client currently relies on a 2D mathematical radar view without a native map.
3. **Interactive Meeting Spot Selection**: The 5-point contract currently uses predefined static meeting spots rather than an interactive map picker with reverse geocoding.
4. **Meeting Spot GPS Check-in & Geofence Verification**: Rendezvous status can be toggled manually, but lacks automated GPS arrival verification (< 100m proximity).
5. **Real-Time Communication (WebSockets / Push Notifications)**: Chat currently polls via HTTP every 3 seconds. Real-time message streaming, push notifications (`expo-notifications`), and unread badges are needed.
6. **Post-Run Flow & Cafe Perks Engine**: After a run is completed, runners should receive a post-run summary, rate pace accuracy, and unlock a dynamic QR coupon for partner cafes (e.g., Blue Tokai, Third Wave).
7. **Interactive Route Builder & GPX Telemetry**: Users cannot create or draw custom routes on a map or import GPX traces with elevation visualization.
8. **Automated Safety Beacon Timers**: Safety Beacon is currently manual dispatch; missing safety countdown timers (dead-man's switch).
9. **External Verification (Strava Sync & Photo Upload)**: Ability to sync real pace metrics from Strava and upload authentic avatar photos.
10. **Production Database & Cloud Deployment**: Migration path from local PGlite to Cloud PostgreSQL (Supabase/Neon/RDS) with pooling and environment configuration.

---

## 2. Project Roadmap & Work Breakdown

The remaining work is divided into **7 progressive, modular phases**:

```
┌────────────────────────────────────────────────────────────────────────┐
│                          RUNMATE ROADMAP                               │
├────────────────────────────────────────────────────────────────────────┤
│ Phase 1: Real Hardware Geolocation & Interactive Map Experience        │
│ Phase 2: Meeting Spot Map Picker, Geofencing & Push Notifications       │
│ Phase 3: Real-Time Synchronization (WebSockets) & Enhanced Chat        │
│ Phase 4: Post-Run Flow, Pace Ratings & Cafe Perks (QR Vouchers)        │
│ Phase 5: Route Builder, Elevation Telemetry & GPX Import/Export        │
│ Phase 6: Strava Activity Sync, Photo Uploads & Automated Safety Timers │
│ Phase 7: Production Hardening, Cloud DB Migration & EAS Cloud Builds   │
└────────────────────────────────────────────────────────────────────────┘
```

---

### Phase 1: Real Hardware Geolocation & Interactive Map Experience
**Objective:** Replace hardcoded user coordinates and static radar with native hardware GPS tracking and a full-screen interactive vector map.

- [x] **1.1 Geolocation Integration (`expo-location`)**
  - Install `expo-location` via `npx expo install expo-location`.
  - Create `src/hooks/use-user-location.ts` with foreground permission requesting, high-accuracy GPS acquisition, and graceful fallback to cached/default coordinates.
  - Automatically sync live coordinates to backend `PATCH /api/users/profile` (`last_lat`, `last_lng`).
- [x] **1.2 Native Map Screen Implementation**
  - Build cross-platform Map component supporting interactive vector mapping on iOS/Android (`native-map-view.tsx`) with graceful fallback for Web (`native-map-view.web.tsx`).
  - Implement dynamic translucent radius circle (3 km, 5 km, 10 km) that scales with the selected filter and reflects the active mode color (Emerald vs Rose).
  - Add interactive draggable user marker (`onDragEnd`) that triggers real-time runner proximity recalculation.
  - Render custom Emerald (Pace) and Rose (Date) runner markers displaying compatibility score badges.
- [x] **1.3 Map Search & Geocoding Bar**
  - Add `MapSearchBar` to Discover screen allowing runners to search landmarks/neighborhoods (via geocoding API), jump to popular runner hotspot presets (Nehru Park, Lodhi Gardens, India Gate, Siri Fort), and snap back to hardware GPS.
- [x] **1.4 Verification & Tests**
  - Verify location permissions flow and fallback behavior.
  - Ensure zero regressions on feed and radar views, with 100% passing tests, linting, and typecheck.

---

### Phase 2: Meeting Spot Map Picker, Geofencing & Push Notifications
**Objective:** Enable custom meeting spot selection on an interactive map, automate rendezvous arrival verification, and alert runners via native push notifications.

- [x] **2.1 Interactive Meeting Spot Map Picker**
  - Extend `SendInviteModal` with an interactive mini-map or modal picker.
  - Allow runners to drag a pin to any park gate or trail entrance, fetching the spot name via reverse geocoding.
  - Retain quick preset buttons for popular local running spots.
- [x] **2.2 GPS Geofence Arrival Check-In**
  - Add `arrived_at_spot` status to `run_invites`.
  - Client compares current hardware GPS against meeting spot coordinates. When within 100 meters, unlock a 1-tap "I've Arrived at the Spot" check-in button.
  - Notify partner immediately when their running buddy has reached the rendezvous location.
- [x] **2.3 Push Notifications Setup (`expo-notifications`)**
  - Install `expo-notifications` via `npx expo install expo-notifications`.
  - Add push token registration in backend (`push_token` column on `users` table, `/api/users/push-token` endpoint).
  - Dispatch automated push notifications for:
    - New rendezvous proposal received.
    - Proposal accepted or declined.
    - Partner arrived at meeting spot.
    - New chat message received.

---

### Phase 3: Real-Time Synchronization (WebSockets) & Enhanced Chat
**Objective:** Upgrade communication from 3-second polling to instantaneous WebSockets and enhance coordination features.

- [x] **3.1 WebSocket Server Integration**
  - Integrate `ws` or `socket.io` server attached to Express HTTP server.
  - Authenticate WebSocket connections via JWT in handshake query/header.
  - Join client to room `invite:<inviteId>`.
- [x] **3.2 Client Real-Time Chat Hook**
  - Create `src/hooks/use-realtime-chat.ts` managing WebSocket connection, reconnects, and message streams.
  - Maintain optimistic local send with server acknowledgment.
  - Add typing indicators ("Riya is typing...") and read receipts.
- [x] **3.3 In-Chat Action Bar**
  - Add 1-tap live location snippet button inside chat.
  - Display pinned rendezvous summary banner at top of chat screen (target time, spot name, distance).
  - Add direct route directions link (launches Google Maps / Apple Maps navigation to the meeting spot).

---

### Phase 4: Post-Run Flow, Pace Ratings & Cafe Perks (QR Vouchers)
**Objective:** Deliver on RunMate's monetization and social retention moat with post-run reviews and partner cafe discount vouchers.

- [x] **4.1 Post-Run Completion & Athletic Review Screen**
  - Create `src/app/run/complete/[id].tsx` modal triggered upon marking an invite as `completed`.
  - **Pace Accuracy Rating:** Did your partner run at their stated pace? (Faster, Spot on ±10s/km, Slower).
  - **Vibe Endorsements:** Tap to endorse badges (#Punctual, #GreatPacer, #GreatConversations, #NegativeSplitter).
  - Update user streak count and reputation score on backend.
- [x] **4.2 "Post-Run Perks" Cafe Voucher Engine**
  - Backend schema: `cafe_partners` (name, address, lat, lng, logo_url, discount_pct) and `vouchers` (code, user_id, invite_id, expires_at).
  - Automatically match completed rendezvous spots to nearby partner cafes within 2 km (e.g., Blue Tokai, Third Wave Coffee).
  - Generate a scannable dynamic QR voucher card (15% off) presented to both runners upon completion.

---

### Phase 5: Route Builder, Elevation Telemetry & GPX Import/Export
**Objective:** Provide runners with rich route creation, elevation profiling, and GPX telemetry.

- [x] **5.1 Interactive Route Creator**
  - Build `src/app/routes/create.tsx` screen with map drawing capability.
  - Tap or trace path on map to generate sequential waypoints.
  - Compute total distance ($d = \sum d_i$) and approximate elevation profile.
- [x] **5.2 GPX File Import / Export**
  - Support importing `.gpx` files from Strava, Garmin, or Apple Watch.
  - Parse GPX trackpoints into route waypoints and persist to backend.
  - Export curated RunMate routes to GPX.
- [x] **5.3 Route Elevation & Surface Telemetry Display**
  - Enhance `RoutesScreen` with elevation profile graph and road vs trail surface breakdown chips.
  - Attach curated routes directly into `SendInviteModal` proposals.

---

### Phase 6: Strava Activity Sync, Photo Uploads & Automated Safety Timers
**Objective:** Eliminate pace dishonesty, provide authentic visual profiles, and enhance emergency safety automation.

- [x] **6.1 Strava OAuth & Activity Telemetry Sync**
  - Implement Strava API integration (OAuth2 flow via `expo-auth-session`).
  - Pull runner's last 10 activities: calculate verified average training pace, longest recent run, and 5K/10K bests.
  - Display "Verified Strava Athlete" badge on runner card and profile.
- [x] **6.2 Profile Avatar Upload**
  - Integrate `expo-image-picker` for authentic photo capture or gallery upload.
  - Backend image upload handler with file size validation and thumbnail generation.
- [x] **6.3 Automated Safety Beacon Timer (Dead-Man's Switch)**
  - Add safety timer configuration to `SafetyBeaconModal`: runner sets estimated run duration (e.g., 45 minutes).
  - If the run is not marked `completed` within duration + 30 minutes grace period, the app triggers a persistent push alert: *"Are you safe?"*.
  - If unacknowledged, automatically send emergency SMS / WhatsApp dispatch with last known GPS coordinates.

---

### Phase 7: Production Hardening, Cloud DB Migration & EAS Cloud Builds
**Objective:** Transition codebase from development/prototype to scalable production infrastructure.

- [x] **7.1 Cloud Database Hardening & Migrations (MongoDB)**
  - Configure dual MongoDB adapter in `server/src/db/index.ts`:
    - When `MONGODB_URI` points to Cloud MongoDB Atlas (`mongodb+srv://...`) or local `mongod`, connect with configurable connection pooling (`maxPoolSize`, `minPoolSize`, timeouts).
    - When `MONGODB_URI=memory://` (or `NODE_ENV=test`), fallback to embedded `mongodb-memory-server` for zero-config development & tests.
  - Create versioned, idempotent migration runner (`server/src/db/migrations.ts`) and `/health` + `/ready` readiness probes.
- [x] **7.2 API Security & Rate Limiting**
  - Add `helmet`, CORS restriction, and `express-rate-limit` to API server.
  - Implement request validation using `zod` schemas for all endpoints.
- [x] **7.3 EAS Cloud Builds & Native Configuration**
  - Configure `eas.json` with development, preview, and production build profiles.
  - Set up Android permissions in `app.json` (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `CAMERA`, `POST_NOTIFICATIONS`) and iOS usage descriptions.
  - Execute end-to-end smoke tests (`server/tests/e2e-smoke.test.ts`).

---

## 3. Prioritized Execution Matrix

| Priority | Phase | Impact | Effort | Prerequisite |
| :---: | :--- | :--- | :--- | :--- |
| **P0** | **Phase 1: Real Hardware GPS & Interactive Map** | High (core UX differentiator) | Medium | None |
| **P0** | **Phase 2: Meeting Spot Map Picker & Geofencing** | High (closes 5-point contract loop) | Medium | Phase 1 |
| **P1** | **Phase 3: Real-Time Synchronization (WebSockets)** | High (eliminates 3s polling lag) | Medium | None |
| **P1** | **Phase 4: Post-Run Flow & Cafe Perks QR** | High (retention & monetization moat) | Medium | Phase 2 |
| **P2** | **Phase 5: Route Builder & GPX Telemetry** | Medium (enhances route catalog) | Medium | Phase 1 |
| **P2** | **Phase 6: Strava Sync & Automated Safety Timers** | High (trust & athlete verification) | High | Phase 1 |
| **P3** | **Phase 7: Cloud DB Migration & Production EAS** | High (scalability & app store release) | Medium | All phases |

---

## 4. Verification & Quality Gates

Every phase must satisfy the following checks before being marked complete:
1. `npx tsc --noEmit` runs with 0 errors across root and server.
2. `npx expo lint` runs with 0 warnings or errors.
3. `npm test --prefix server` runs all unit and integration test suites with 100% pass rate.
4. Mobile navigation remains fluid without blocking the JavaScript main thread.
5. All environment fallbacks (e.g. mock location when GPS denied, offline cache) operate gracefully.
