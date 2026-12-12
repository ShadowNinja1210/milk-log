# Milk Log — project context (read this first)

Offline-first Android app (React Native / Expo SDK 58, expo-router in `src/app`) for a milkman in Indore and his ~200 customers.
Owner: Mohit. Prefers direct recommendations, exact commands, and step-by-step guidance with checks.

## Product decisions already made
- Customer identity = name + flat/house/plot number (unique pair, case/space-insensitive). Internal UUID is the real key.
- Milkman and customers both log. Standing order (daily litres) auto-creates each day's deliveries; either side can change a single day.
- Customer edits apply immediately and show "not reviewed" until the milkman approves (any time of day). Customers cannot approve.
- Cutoff for customer changes: global setting (default 9 PM the day before), overridable per customer (night deliveries).
- History is stored for every change; the milkman sees the history button only when an entry changed 2+ times.
- Prices: global price per product, optional per-customer override, with effective-from dates (customer price wins).
- Billing cycle is chosen by the milkman (not always calendar month). Bills = monthly invoice + payments + running balance.
- Share bill as a WhatsApp message the milkman copies (direct WhatsApp sending later, once a legit API route exists).
- Languages: Hindi (default) + English toggle.
- Login: milkman = Google; customers = one-time invite code (96-bit, single-use, 48h) via anonymous Supabase session. Phone OTP is out (paid SMS).
- Updates without reinstall: EAS Update (JS/UI only; native changes need a new APK).

## Stack
Expo + expo-router, supabase-js (PKCE), TanStack Query with encrypted persisted cache + offline mutation queue
(`src/lib/query.tsx`), session encrypted via SecureStore key + AES (`src/lib/supabase.ts`), own tiny i18n (`src/lib/i18n.tsx`).
Env in `.env`: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` (publishable key; safe to ship).

## Backend: Supabase project `milkman-app` (id fwmihskfqczbwmcfzbym, Mumbai)
The live database is the source of truth for the schema (use the Supabase MCP, or `supabase db dump`). Summary:
- Tables (all RLS on): settings(single row), customers, products, prices, standing_orders, deliveries, delivery_history,
  payments, invoices, profiles, invites, invite_attempts.
- `deliveries.source` auto|customer|milkman, `status` not_reviewed|approved. Trigger `private.deliveries_guard` enforces who may
  change what, the cutoff, and resets status on customer edits. Trigger `private.deliveries_history` logs every change.
- Roles live in `profiles` (milkman | customer+customer_id). Only definer functions write profiles/invites. Never add a self-signup path to milkman.
- RPCs (signed-in only, each checks role inside): create_invite, claim_invite (rate-limited), generate_deliveries(date),
  suggest_standing_quantity, generate_invoice(customer, start, end), customer_balance, price_for.
- Helpers in schema `private` (not exposed by the API). Keep new SECURITY DEFINER functions there or revoke anon/public execute.
- Any schema change: write it as a migration, run security + performance advisors afterwards, and test with a rolled-back DO block.

## Working rules
- Install Expo packages with versions from `node_modules/expo/bundledNativeModules.json` (SDK-matched).
- Run `npm run typecheck` and an Android bundle build (`npx expo export --platform android`) before calling work done.
- Keep customer data out of logs. Never ship a Supabase secret/service key in the app.
- Git identity: every commit is authored as `ShadowNinja1210` (`ShadowNinja1210@users.noreply.github.com`). Never add
  `Co-Authored-By`, "Generated with" or any other AI attribution lines to commits or PR descriptions.

## Roadmap
Slice 1 (done): login, i18n, offline queue, Today screen with approve/edit/history, customers + invites, products, customer view.
Slice 2: per-customer prices, settings (cutoff, billing day, per-customer overrides), invoices, payments, balance, WhatsApp copy text,
"add extra item" for customers, pause/resume standing orders, Android device test fixes.
