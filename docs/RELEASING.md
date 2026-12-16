# Releasing Milk Log

Two kinds of update reach phones. Pick by what changed.

| What changed | How it ships | Phone needs |
|---|---|---|
| Screens, texts, logic (JavaScript only) | **EAS Update** (one command) | Nothing. Opens the app, gets the fix, shows "Restart now". |
| Native code, new Expo package, app.json (icon, permissions, version) | **New APK** on the website | Tap the update card, install over the old app. |

## A. Small fix, no reinstall (EAS Update)

```powershell
npx eas-cli update --channel production --platform android --environment production --message "what changed"
```

- Only phones that already have an APK built with the same `version` in app.json get it
  (`runtimeVersion` policy is `appVersion`). Raising `version` starts a new group that needs a new APK.
- Phones fetch it when the app opens (and again when it returns to the front, at most every 30 minutes).
  The new code runs from the next open; a green "Restart now" card also offers it straight away.
- `--environment production` is required. EAS then ignores the local `.env`, so the Supabase URL and public key
  come from EAS environment variables (`eas env:list --environment production`). They are already set.
  If you ever change the backend, change them there too, or the update ships a blank app.
- **An update goes live to every phone at once and cannot be tested by the phones first.** Run
  `npm run typecheck` and test the change in Expo Go or the emulator before publishing. If a bad one goes out,
  immediately publish the last good code again (undo the change, run the same command).
- Anything outside JavaScript (new native package, app.json icon/permissions/version) needs a new APK (section B).

## B. New APK

1. In `app.json` raise `expo.version` (e.g. 1.1.0 to 1.2.0) and `expo.android.versionCode` by 1.
2. Build (from the project folder):
   ```powershell
   $env:CI=1; npx expo prebuild --platform android --no-clean --no-install
   git checkout -- package.json          # prebuild rewrites the "android" script
   cd android
   $env:NODE_ENV="production"
   .\gradlew assembleRelease -PreactNativeArchitectures=armeabi-v7a,arm64-v8a "-Dorg.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m"
   ```
   Output: `android\app\build\outputs\apk\release\app-release.apk`.
   `app.config.js` removes a duplicate Android intent filter that EAS rejects; leave it in place.
   Keep it **under 50 MB** (free Supabase plan limit). Two phone architectures only, no emulator `x86_64`.
3. Open https://milklog.refactrix.com/admin, sign in with the owner's Google account, pick the APK,
   type the version (it must equal app.json) and the notes in Hindi and English, press **Upload and publish**.
4. Done. `https://milklog.refactrix.com/download/latest` gives the new file, the releases page lists it,
   and every installed app shows the "new version" card on its next open.

Tick **Required update** only when old versions must not be used (for example the database changed).

## Signing key: do not lose it

`C:\Users\Mohit\milklog-keys\` holds `milklog-release.jks` and `keystore.properties`. Back both up together
(cloud drive and a USB stick). Android only installs an update over an app signed with the **same** key.
If the key is lost, every phone must uninstall the app first (customers lose nothing server-side, but it is painful).
The key's SHA-256 fingerprint is listed in `web/.well-known/assetlinks.json` (it makes invite links open the app).

## Where things live

- Releases list: table `app_releases`; APK files: public Supabase bucket `releases` (file name `milklog-<version>.apk`).
- Only users in `private.release_admins` can publish (row level security + storage policies).
- Website: Vercel project `milk-log-web`, folder `web/` (static pages and the `api/latest.js` redirect).
