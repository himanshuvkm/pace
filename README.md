# Pace

Pace is an Expo mobile app with an Express authentication API. Authentication supports email and password, Google sign in, secure native token storage, and a first-run running profile setup.

## Local setup

Install the app and API dependencies:

```sh
npm install
cp .env.example .env
cd server && npm install && cp .env.example .env
```

Set a private `JWT_SECRET` in `server/.env` (at least 32 characters). The server refuses to start with the example value. Start the API in one terminal:

```sh
cd server
npm run dev
```

Start Expo from the repository root in a second terminal:

```sh
npx expo start
```

During Expo development, the app resolves the API host from the Metro host address and connects to port `4000`. Set `EXPO_PUBLIC_API_URL` in the root `.env` to override this for a deployed API.

## Google sign in

Create OAuth client IDs for the app's iOS, Android, and web platforms in the same Google Cloud project. Put the platform client IDs in the root `.env` as `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Add all accepted IDs as a comma-separated list in `server/.env` under `GOOGLE_CLIENT_IDS`.

Google OAuth redirects require the app's configured `pace` scheme and a development build. Expo Go cannot complete the redirect back into the app. Build a development client with EAS or `npx expo run:ios|android` before testing Google sign in on a device. Email/password sign in works without Google credentials.

## Checks

```sh
npx expo lint
npx tsc --noEmit
cd server && npm run build
```

The API runs on port `4000` by default and connects to MongoDB via `MONGODB_URI` (defaulting to `mongodb://127.0.0.1:27017/pace`).
