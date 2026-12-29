# Pace

Pace helps runners find training partners, explore routes, and plan runs together. Runners can set up a profile, send invitations, coordinate in real-time chat, and review completed runs.

The mobile app uses **React Native, Expo SDK 58, and Expo Router**. A **TypeScript** server handles HTTP requests through Express, delivers live updates over WebSockets, and stores data in MongoDB.

[Local setup](#local-setup) · [Configuration](#configuration) · [Project structure](#project-structure) · [Development checks](#development-checks) · [Deployment](#deployment)

## Local setup

Use Node.js 24.3 or later in the 24.x series, npm, and a running MongoDB instance. You can use a local database or a hosted MongoDB connection. Email and password sign-in works without Google or Strava credentials.

Run the following commands from the repository root. The app and server have separate lockfiles.

### 1. Install dependencies and prepare the environment

```sh
npm ci
npm --prefix server ci
cp -n .env.example .env
cp -n server/.env.example server/.env
```

Generate a private signing secret with Node.js.

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Paste the output into `JWT_SECRET` in `server/.env`. The API rejects the example value and secrets shorter than 32 characters.

The default database is `pace` at `mongodb://127.0.0.1:27017/pace`. If you use a hosted database, set `MONGODB_URI` and `MONGODB_DB_NAME` in `server/.env` before starting the API.

### 2. Start the API

```sh
npm --prefix server run dev
```

The server initializes MongoDB and starts HTTP and WebSocket listeners on port `4000`. Leave this terminal running. To load sample runners, routes, and café offers locally, set `SEED_DEMO_DATA=true` in `server/.env`. Production ignores this flag. Existing records are preserved.

### 3. Verify the connection and start the app

In a second terminal, check that the API can reach MongoDB, then start Expo.

```sh
curl --fail http://localhost:4000/ready
npx expo start
```

Open the app on a device or emulator, create an account with an email address and password, and complete your running profile.

## Configuration

The [app environment template](.env.example) contains public client settings. Keep signing keys, database credentials, and OAuth secrets in the [server environment](server/.env.example). Values prefixed with `EXPO_PUBLIC_` are visible in the app bundle.

### Connecting to the API

Leave `EXPO_PUBLIC_API_URL` empty for local development. The [API client](src/api/client.ts) uses the Expo development host on native devices and `http://localhost:4000` on web. WebSocket connections use the same host.

If the readiness check passes on your computer but the app cannot connect on your phone, open `http://<computer-lan-ip>:4000/ready` in the phone's browser. Check that both devices share a network and that the firewall allows traffic to port `4000`. Once the address works, you can set it explicitly in the root `.env` without the `/ready` path.

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.10:4000
```

Replace the example IP with your computer's LAN address. If you change `PORT` in `server/.env`, include the new port in the app URL.

### Optional integrations

| Feature | App setting in `.env` | Server setting in `server/.env` |
| --- | --- | --- |
| Google sign-in | `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | `GOOGLE_CLIENT_IDS` accepts a comma-separated list of client IDs |
| Strava activity sync | `EXPO_PUBLIC_STRAVA_CLIENT_ID` | `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET` |
| Password reset emails | None | `PASSWORD_RESET_WEBHOOK_URL` points to an HTTPS email delivery handler |
| Safety timer alerts | None | `SAFETY_DISPATCH_WEBHOOK_URL` receives alerts for unacknowledged timers |

For Google sign-in, create the platform clients in the same Google Cloud project. Use a development build with the app's `pace` URL scheme to test the OAuth redirect. Expo Go cannot complete this redirect.

## Project structure

| Directory | Responsibility |
| --- | --- |
| [src/app](src/app/) | Expo Router screens and layouts for authentication, tabs, chat, routes, and runs |
| [src/api](src/api/) | API requests, authentication headers, and connection URLs |
| [src/components](src/components/) | Shared UI, including elevation charts and integration cards |
| [src/context](src/context/) | Shared application state |
| [server/src/routes](server/src/routes/) | Express endpoints |
| [server/src/services](server/src/services/) | Business logic and external integrations |
| [server/src/db](server/src/db/) | MongoDB initialization and seed data |
| [server/src/ws](server/src/ws/) | WebSocket connections and events |
| [server/tests](server/tests/) | API tests |

## Development checks

Run these checks from the repository root.

```sh
npx expo lint
npx tsc --noEmit
npm --prefix server run build
npm --prefix server test
```

The server test command prepares a MongoDB binary before running Jest. The first run may need network access to download it.

## Deployment

**API.** Install development dependencies in the build stage and run `npm --prefix server run build`. In the runtime environment, run `node dist/index.js` from the `server/` directory with production dependencies and server environment variables available. The `npm start` script recompiles TypeScript, so it requires build tools. Configure the reverse proxy to forward WebSocket upgrades and use `/ready` for readiness checks.

**Safety alerts.** Configure an HTTPS `SAFETY_DISPATCH_WEBHOOK_URL` and test it with a controlled contact. The receiver must deduplicate requests by the `Idempotency-Key` header (timer ID). The server allows five seconds per request and retries unconfirmed requests up to twice at intervals of at least 30 seconds. A 2xx response confirms service acceptance only. If configuration or the emergency contact is missing, or all attempts fail, the timer stays open for manual action.

**App.** Set `EXPO_PUBLIC_API_URL` to the deployed HTTPS API origin in the production build environment. Run `npm run check:api` with the same value before exporting web or publishing updates. Production EAS builds run this check automatically. It requires a successful `/ready` response with a healthy persistent database. The [EAS configuration](eas.json) defines development, preview, and production profiles. The development profile targets an Android APK or the iOS Simulator.

### Android preview updates

Install a preview APK built with Expo Updates once. For compatible JavaScript and asset changes, run the checks below before publishing to preview testers. Set the same public API origin locally and in the Expo preview environment. The Expo Update command reads the selected environment separately from the build profile.

```sh
npx expo lint
npx tsc --noEmit
node --test scripts/*.test.js
npm run check:api
npx eas-cli@latest update --channel preview --environment preview --platform android --message "Describe the change"
```

Open Pace online to download the update, then close and reopen it to apply it. The fingerprint policy separates incompatible native runtimes. Build a new APK when changing native dependencies, permissions or other native configuration.

Android discovery, meeting selection and route drawing use Leaflet with OpenStreetMap tiles. The install script bundles Leaflet locally. Set `CHROME_BIN` to a Chromium executable to run the map interaction test on systems without `google-chrome-stable`. On a physical phone, check map loading, drag the center pin, select a runner, choose a meeting spot and add two route points. Confirm that the routes list renders the path.

## License

Pace is distributed under the [MIT License](LICENSE).
