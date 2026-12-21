# Searche Music X

Searche Music X includes a web app and a native Android app written in Kotlin and Jetpack Compose. The Android app records audio with Android's microphone API and calls the hosted Express API for recognition and song search.

## Android APK

The native Android project is in `android/`. It requires Java 17 or later, Android SDK 36 and Gradle 8.13.

Build locally from the project root:

```sh
cd android
gradle assembleDebug
```

The debug APK is created at `android/app/build/outputs/apk/debug/app-debug.apk`. The API origin defaults to `https://searche-music-x.ai.studio`; it can be overridden with the `MOBILE_API_BASE_URL` environment variable or Gradle property. The Gemini key must stay on the API server and is never bundled into the app.

GitHub Actions builds the native APK on pushes to Android files or when manually started. Download the `searche-music-x-native-debug-apk` artifact from the workflow run page.
