# Searche Music X

A music search and recognition app. The web interface can also be packaged as an Android APK with Capacitor.

## Run the web app

Requires Node.js 24 or newer.

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` for the server.
3. Run `npm run dev`.

## Android APK

The Android app bundles the web interface. Song search and recognition still use the Express API, so deploy the server over HTTPS before building an APK. Keep `GEMINI_API_KEY` on the server; do not put it in the Android app.

To build locally, set `VITE_API_BASE_URL` to the deployed API origin, then run:

```sh
npm install
npm run build
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```

The debug APK is created at `android/app/build/outputs/apk/debug/app-debug.apk`.

The Android build uses `https://searche-music-x.ai.studio` as its API origin. To change it, set a GitHub Actions repository variable named `MOBILE_API_BASE_URL` to the HTTPS origin of the deployed API server. The **Build Android APK** workflow uploads the APK as an Actions artifact. The artifact is available on the workflow run page for 14 days.

The API server must allow requests from the Capacitor Android origin `https://localhost`. Configure `APP_ALLOWED_ORIGINS` on the server if you need additional web origins.
