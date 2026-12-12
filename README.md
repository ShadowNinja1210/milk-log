# Milk Log (React Native / Expo)

Offline-first app for a milkman and his customers. Backend: Supabase project `milkman-app` (Mumbai).
Slice 1 = login (Google + invite code), Hindi/English, daily route with approve/edit/history,
customers + invite codes, products, customer self-service with cutoff.

## 1. One-time Supabase dashboard setup (project milkman-app)
1. Authentication > Sign In / Providers: enable **Google** (add your Google OAuth client ID + secret) and **Anonymous sign-ins**.
2. Authentication > URL Configuration > Redirect URLs, add: `milklog://auth/callback`
   (and `exp://**` if you test in Expo Go).
3. Make the milkman account: sign in once with Google in the app, then in the SQL editor run
   `insert into public.profiles (user_id, role) select id, 'milkman' from auth.users where email = 'YOUR_EMAIL';`

## 2. Run it
```bash
npm install
npx expo start            # scan with a development build
npm run typecheck
```
Config lives in `.env` (URL + publishable key; safe to ship, data is protected by row-level security).

## 3. Build the APK and ship updates without reinstalling
```bash
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest update:configure
npx eas-cli@latest build -p android --profile preview      # installable APK, once
npx eas-cli@latest update --channel preview --message "fix"  # every later JS/UI change
```
Changes to native modules or app.json need a new build; everything else goes out with `eas update`.

## Security notes
- Login session is AES-encrypted on the phone (key kept in the Android Keystore via SecureStore).
- The offline cache is encrypted the same way and wiped on sign-out.
- Invite codes: 96-bit random, single-use, 48h expiry, only a hash is stored, claim attempts are rate-limited.
- Customers can only read/write their own rows; cutoff and review status are enforced in the database, not the app.
