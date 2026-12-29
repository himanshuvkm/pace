<p align="center">
  <img src="assets/images/pace/mark.png" width="104" alt="Pace logo">
</p>

<h1 align="center">Pace</h1>

<p align="center">
  Find a running partner, agree on a route, and meet for a run.
</p>

<p align="center">
  <a href="#quickstart">Quickstart</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#testing">Testing</a> ·
  <a href="#deployment">Deployment</a>
</p>

Pace is a mobile app for runners who want company on their next run. A runner can filter nearby profiles by pace and availability, invite someone to a specific meeting spot, and use the same conversation to coordinate arrival.

## What runners can do

| Feature | Workflow |
| --- | --- |
| Discover | Browse nearby runners in a feed or on a map. Filter by pace, distance, preferred time, and Strava verification. |
| Routes | Draw a route, import or export a GPX file, and inspect distance, surface, and elevation. |
| Invitations | Propose a date, start time, meeting spot, distance, and post-run plan. |
| Chat | Exchange messages, share a location pin, open directions, and check in on arrival. |
| After the run | Review a partner, give endorsements, plan another run, and view available café vouchers. |

Pace also supports timed safety check-ins. Automatic alerts depend on a configured delivery service and an emergency contact. See [alert delivery](#alert-delivery) before enabling this feature.

## Quickstart

Use Node.js 24.3 or later in the 24.x series and npm. The app and API have separate lockfiles. Run the commands below from the repository root.

### 1. Install dependencies

```sh
git clone https://github.com/himanshuvkm/pace.git
cd pace
npm ci
npm --prefix server ci
cp -n .env.example .env
cp -n server/.env.example server/.env
```

The root install bundles Leaflet for Android. If you skipped install scripts, run `npm run postinstall` before starting Expo.

### 2. Configure the API

Generate a signing secret and paste the result into `JWT_SECRET` in `server/.env`. The API rejects the example value and secrets shorter than 32 characters.

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Choose a database in `server/.env`.

| Setup | Settings |
| --- | --- |
| Disposable demo | Set `MONGODB_URI=memory://` and `SEED_DEMO_DATA=true`. Data is lost when the process exits. The first run may download MongoDB. |
| Local MongoDB | Start MongoDB and use `MONGODB_URI=mongodb://127.0.0.1:27017/pace`. |
| Hosted MongoDB | Set `MONGODB_URI` to your connection string and `MONGODB_DB_NAME` to the database name. |

Demo data adds sample runners, routes, and café offers. Seeding is disabled in production.

### 3. Start the server and app

In the first terminal, start the API and WebSocket server.

```sh
npm --prefix server run dev
```

In a second terminal, verify database readiness and start Expo.

```sh
curl --fail http://localhost:4000/ready
npx expo start
```

Look for `"status":"ready"` and `"ok":true` in the response. Open the app on a device or emulator, register with an email address and password, and complete your running profile. No OAuth credentials are required for this flow.

## Configuration

The [app template](.env.example) contains public settings. Values prefixed with `EXPO_PUBLIC_` are embedded in the app. Keep database credentials, signing secrets, and OAuth secrets in the [server environment](server/.env.example).

### API connection

| Target | `EXPO_PUBLIC_API_URL` |
| --- | --- |
| Local development | Leave empty to use the Expo host on native devices or `http://localhost:4000` on web. |
| Physical phone with an explicit host | Use the computer's LAN address, for example `http://192.168.1.10:4000`. |
| Preview or production | Use a public HTTPS origin such as `https://api.example.com`. Omit paths, query strings, and credentials. |

WebSockets use the same host. If the phone cannot connect, open `http://<computer-lan-ip>:4000/ready` in its browser. Check the shared Wi-Fi network, the firewall, and the server's `PORT` setting. Restart Expo after changing the app environment.

### Optional integrations

| Integration | App configuration | Server configuration |
| --- | --- | --- |
| Strava activity sync | `EXPO_PUBLIC_STRAVA_CLIENT_ID` | `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` |
| Password reset | No additional setting | `PASSWORD_RESET_WEBHOOK_URL` for an HTTPS email handler |
| Safety timers | Emergency contact in the runner's profile | `SAFETY_DISPATCH_WEBHOOK_URL` for an HTTPS alert handler |
| Google sign-in | Platform client IDs in the app template | Comma-separated client IDs in `GOOGLE_CLIENT_IDS` |

Google sign-in is currently hidden in the [authentication form](src/components/auth-form.tsx). To restore it, enable the component, configure platform clients in the same Google Cloud project, and test the `pace` redirect in a development build.

## Architecture

The **Expo SDK 58** app uses React Native, TypeScript, and Expo Router. The **Express 5** API persists records in MongoDB. Chat loads history over HTTP and receives live events over WebSockets.

| Location | Responsibility |
| --- | --- |
| [src/app](src/app/) | File-based navigation, authentication, tabs, chat, and run screens |
| [src/components](src/components/) | Shared UI, platform-specific maps, profiles, and invitations |
| [src/hooks](src/hooks/) and [src/context](src/context/) | Location, chat connections, sessions, and running preferences |
| [src/api](src/api/) | Request handling, authentication headers, and API origin validation |
| [server/src/routes](server/src/routes/) and [server/src/services](server/src/services/) | HTTP endpoints, business logic, and integrations |
| [server/src/db](server/src/db/) and [server/src/ws](server/src/ws/) | Database initialization, seed data, and WebSocket rooms |
| [scripts](scripts/) and [server/tests](server/tests/) | Build helpers, release checks, and tests |

Android discovery, meeting selection, and route drawing use Leaflet with [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles. The map library ships with the app. Street tiles require connectivity. Route cards draw lightweight previews from waypoint data.

## Testing

```sh
npx expo lint
npx tsc --noEmit
node --test scripts/*.test.js
npm --prefix server run build
npm --prefix server test
```

The map test uses headless Chrome. Set `CHROME_BIN` to a Chromium executable if `google-chrome-stable` is unavailable. Without a browser, the test is skipped. The server suite uses Jest and may download a MongoDB binary on its first run.

Before distributing an Android build, check these flows on a physical phone.

- Open Discover, switch to Map, drag the center pin, and select a runner.
- Choose a meeting spot, draw a route, and verify its preview in Routes.
- Open an accepted invitation and type a multiline message. Confirm the composer and send button stay above the keyboard.
- Close and reopen the app to verify session restoration.

## Deployment

### API

Install development dependencies during the build stage and run `npm --prefix server run build`. Start the compiled API with `node dist/index.js` from `server/`. The alternative `npm start` recompiles TypeScript and requires build tools.

Set `NODE_ENV=production`, configure persistent MongoDB, and provide a private `JWT_SECRET`. Mount persistent storage at `UPLOAD_DIR` for avatars. Forward WebSocket upgrades on `/ws` and use `/ready` for health checks.

### Android builds

The [EAS profiles](eas.json) define separate development, preview, and production channels. Sign in to an Expo account with access to the linked project. If you maintain a fork, link your own EAS project and review the update URL and preview API origin before building.

| Goal | Command |
| --- | --- |
| Development client | `npx eas-cli@latest build --platform android --profile development` |
| Installable preview APK | `npx eas-cli@latest build --platform android --profile preview` |
| Production build | `npx eas-cli@latest build --platform android --profile production` |

The preview profile pins its API origin in `eas.json`. This value takes precedence over the same variable in the EAS environment. Set `EXPO_PUBLIC_API_URL` separately for production. Production builds run `npm run check:api` automatically and require a healthy, persistent database.

### Over-the-air updates

Use EAS Update for compatible JavaScript and asset changes. The [runtime fingerprint](app.json) keeps updates scoped to compatible builds. Changes to native dependencies, permissions, or other native configuration require a new build.

Run the [development checks](#testing) first. Verify that the local API origin, the preview build profile, and the EAS preview environment agree. The update command reads the selected environment separately from the build profile.

```sh
npm run check:api
npx eas-cli@latest update --channel preview --environment preview --platform android --message "Describe the change"
```

Open the installed preview build online to download the update, then close and reopen Pace to apply it.

### Alert delivery

Test the safety webhook with a controlled contact. The receiver must deduplicate requests using the timer ID in the `Idempotency-Key` header. Each request has a five-second timeout. The server retries unconfirmed requests up to twice, at least 30 seconds apart.

A successful HTTP response confirms that the service accepted the request. It does not confirm that the contact received the alert. If configuration or contact details are missing, or all attempts fail, the timer remains open for manual action.

## License

Pace is distributed under the [MIT License](LICENSE).
