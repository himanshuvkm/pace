# Authentication Architecture & Design Specification (Google Auth + Manual Login/Signup)

**Date**: 2026-11-10  
**Project**: RunMate / Pace Mobile App  
**Status**: Approved / In Review  

---

## 1. Executive Summary & Goals

This specification defines the complete authentication subsystem for **RunMate** (Pace), the dual-mode running social network. The system enables:
1. **Manual Email & Password Authentication**: Standard registration, password hashing, and login.
2. **Google Authentication**: Seamless Single Sign-On using OAuth2 / OpenID Connect via `expo-auth-session` on the client and token verification on the backend.
3. **Athletic Onboarding Protocol**: A post-signup setup screen allowing runners to establish their mode preference (⚡ Pace Partner vs. ❤️ Running Date), target running pace, and time slot before entering the main application.
4. **JWT Security & State Persistence**: Secure token storage using `expo-secure-store` with route gating via Expo Router v4.

---

## 2. System Architecture

```
┌────────────────────────────────────────────────────────┐
│                   EXPO MOBILE CLIENT                   │
│                                                        │
│  Navigation: Expo Router v4                            │
│  - Unauthenticated: /(auth)/login, /(auth)/register    │
│  - First-time:      /(auth)/onboarding                 │
│  - Authenticated:   /(tabs)                            │
│                                                        │
│  Auth State: AuthContext                               │
│  - Token Storage: expo-secure-store                    │
│  - Google SSO:    expo-auth-session (Web/iOS/Android)  │
│  - API Client:    Adaptive LAN Host Resolver           │
└───────────────────────────┬────────────────────────────┘
                            │
               Bearer JWT / REST JSON
                            ▼
┌────────────────────────────────────────────────────────┐
│                EXPRESS.JS BACKEND SERVER               │
│                                                        │
│  Auth Middleware: requireAuth                          │
│  - POST /api/auth/register                             │
│  - POST /api/auth/login                                │
│  - POST /api/auth/google                               │
│  - GET  /api/auth/me                                   │
│  - POST /api/auth/onboarding                           │
│                                                        │
│  Security: bcryptjs + jsonwebtoken                     │
│  OAuth: google-auth-library                            │
└───────────────────────────┬────────────────────────────┘
                            │
                    SQL Client Adapter
                            ▼
┌────────────────────────────────────────────────────────┐
│                 POSTGRESQL DATABASE                    │
│                                                        │
│  - Development: Embedded @electric-sql/pglite          │
│  - Production:  Standard PostgreSQL Connection Pool   │
│  - Table:       users                                  │
└────────────────────────────────────────────────────────┘
```

---

## 3. Database Schema

Extending the foundation established in `pacedetails.md`:

```sql
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,                          -- NULL for Google OAuth users
  name TEXT NOT NULL,
  avatar_url TEXT,
  auth_provider TEXT NOT NULL DEFAULT 'local', -- 'local' | 'google'
  google_id TEXT UNIQUE,
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  
  -- Athletic & Rendezvous Profile Fields
  bio TEXT DEFAULT '',
  gender TEXT DEFAULT '',
  mode_preference TEXT NOT NULL DEFAULT 'both', -- 'pace_partner' | 'running_date' | 'both'
  pace_min_per_km NUMERIC NOT NULL DEFAULT 5.30, -- 5:18 min/km default
  preferred_distance_km NUMERIC NOT NULL DEFAULT 5.0,
  preferred_time_slot TEXT NOT NULL DEFAULT 'morning', -- 'morning' | 'evening' | 'flexible'
  running_vibe TEXT[] NOT NULL DEFAULT '{}',
  streak_count INT NOT NULL DEFAULT 1,
  last_lat DOUBLE PRECISION NOT NULL DEFAULT 28.6139,
  last_lng DOUBLE PRECISION NOT NULL DEFAULT 77.2090,
  emergency_contact TEXT DEFAULT '',
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

---

## 4. Backend API Endpoints & Contracts

### 4.1 `POST /api/auth/register`
* **Purpose**: Register a new runner using email and password.
* **Request**:
  ```json
  {
    "name": "Alex Mercer",
    "email": "alex@example.com",
    "password": "SecurePassword123"
  }
  ```
* **Validation**:
  * `email`: valid format, lowercase sanitized.
  * `password`: $\ge 6$ characters.
  * `name`: non-empty string.
* **Success Response (201)**:
  ```json
  {
    "token": "<JWT_STRING>",
    "user": {
      "id": "usr_abc123",
      "email": "alex@example.com",
      "name": "Alex Mercer",
      "avatar_url": null,
      "auth_provider": "local",
      "mode_preference": "both",
      "pace_min_per_km": 5.3,
      "preferred_distance_km": 5.0,
      "preferred_time_slot": "morning",
      "onboarding_completed": false
    }
  }
  ```
* **Error (409)**: `{"error": "An account with this email already exists"}`

### 4.2 `POST /api/auth/login`
* **Purpose**: Authenticate an existing runner with email and password.
* **Request**:
  ```json
  {
    "email": "alex@example.com",
    "password": "SecurePassword123"
  }
  ```
* **Success Response (200)**: Returns token and sanitized `user` object.
* **Error (401)**: `{"error": "Invalid email or password"}`

### 4.3 `POST /api/auth/google`
* **Purpose**: Exchange a Google OpenID Connect ID token for a RunMate session JWT.
* **Request**:
  ```json
  {
    "idToken": "<GOOGLE_ID_TOKEN>"
  }
  ```
* **Verification**: Backend validates token using `OAuth2Client.verifyIdToken({ idToken, audience })`.
* **Upsert**:
  * If Google ID / Email already exists: logs the user in and returns session JWT.
  * If new user: creates record with Google `sub`, email, name, avatar picture, `auth_provider: 'google'`, and `onboarding_completed: false`.
* **Success Response (200)**: Returns token and sanitized `user` object.

### 4.4 `GET /api/auth/me`
* **Header**: `Authorization: Bearer <token>`
* **Success Response (200)**: Fresh `user` object from database.
* **Error (401)**: `{"error": "Unauthorized"}`

### 4.5 `POST /api/auth/onboarding`
* **Header**: `Authorization: Bearer <token>`
* **Request**:
  ```json
  {
    "mode_preference": "pace_partner",
    "pace_min_per_km": 5.15,
    "preferred_distance_km": 6.5,
    "preferred_time_slot": "morning",
    "running_vibe": ["#Sub20_5K", "#MorningMiles"]
  }
  ```
* **Process**: Updates the runner's profile and sets `onboarding_completed = true`.
* **Success Response (200)**: Updated `user` object.

---

## 5. Client Architecture (Expo Mobile Client)

### 5.1 Auth Context (`src/context/auth-context.tsx`)
* Tracks:
  * `user: User | null`
  * `token: string | null`
  * `isLoading: boolean`
* Methods:
  * `login(email, password)`
  * `register(name, email, password)`
  * `loginWithGoogle(idToken)`
  * `completeOnboarding(preferences)`
  * `logout()`
* On startup, reads token from `expo-secure-store` and invokes `GET /api/auth/me` to rehydrate state.

### 5.2 Network & LAN Resolution (`src/api/client.ts`)
* Uses `Constants.expoConfig?.hostUri` to dynamically target the host server (`http://<LAN_IP>:4000`), ensuring that iOS simulators, physical iPhones, Android emulators, and web clients connect without code changes.

### 5.3 Route Layout & Navigation Flow (`src/app/`)
* **Root Layout (`src/app/_layout.tsx`)**:
  * Monitors `isLoading`, `user`, and `token`.
  * If loading: shows branded splash screen.
  * If unauthenticated: redirects to `/(auth)/login`.
  * If authenticated & `!user.onboarding_completed`: redirects to `/(auth)/onboarding`.
  * If authenticated & `user.onboarding_completed`: allows entry into `/(tabs)`.

* **Screens**:
  1. `src/app/(auth)/login.tsx`:
     * Branded title, email/password form with clear validation.
     * Google Sign-in action button using `expo-auth-session`.
     * Link to registration.
  2. `src/app/(auth)/register.tsx`:
     * Full name, email, password, and confirm password fields.
     * Google Sign-in alternative button.
     * Link back to login.
  3. `src/app/(auth)/onboarding.tsx`:
     * Athletic intention toggle: ⚡ Pace Partner (Emerald `#10b981`), ❤️ Running Date (Rose `#f43f5e`), or Both.
     * Pace selector (slider / buttons for standard min/km paces, e.g., 4:30, 5:00, 5:30, 6:00, 6:30+).
     * Time preference (Morning, Evening, Flexible).
     * "Start Running" action button triggering `completeOnboarding`.

---

## 6. Error Handling & Security

1. **Password Safety**: Passwords hashed with `bcryptjs` with salt round 10 before persisting. Passwords are never returned in API responses.
2. **JWT Integrity**: Tokens signed with HS256 algorithm and a configurable `JWT_SECRET`.
3. **Client Storage**: Tokens persisted using `expo-secure-store` on iOS/Android keychain/keystore.
4. **Google Client ID Graceful Fallback**: If `EXPO_PUBLIC_GOOGLE_CLIENT_ID` is not yet configured in local `.env`, the app gracefully surfaces an informative alert instead of crashing, while email/password auth remains fully active.

---

## 7. Verification & Testing Plan

1. **Automated Backend Integration Tests**:
   * Test suite testing `register`, `login`, `onboarding`, and `me` endpoints.
   * Edge case verification: duplicate email rejection, invalid password rejection, unauthorized route access without token.
2. **Type Checking & Linting**:
   * Backend typecheck: `npx tsc --noEmit`.
   * Frontend typecheck: `npx tsc --noEmit`.
   * Frontend lint: `npx expo lint`.
3. **Manual Flow Verification**:
   * Register new account $\to$ Verify redirect to Onboarding.
   * Complete onboarding $\to$ Verify redirect to Tabs.
   * Log out $\to$ Verify redirect to Login.
   * Log back in with credentials $\to$ Verify immediate direct entry into Tabs.
