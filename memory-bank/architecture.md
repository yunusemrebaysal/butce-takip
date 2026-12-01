# Architecture

- Stack: Vanilla HTML5, CSS3, ES6+ JavaScript + `@supabase/supabase-js@2` UMD CDN (zero build step, static files on GitHub Pages).
- Offline-First + Cloud Sync (`db.js`):
  - Local cache in `localStorage` (`butce_v1`) for instant rendering and offline use.
  - Offline mutation queue (`butce_pending_v1`) flushed sequentially when online.
  - Supabase Postgres tables (`categories`, `income_sources`, `transactions`, `off_days`, `month_adjustments`) protected by RLS (`(select auth.uid()) = user_id`, `anon` revoked) and subscribed via `supabase_realtime`.
- Offline/PWA: `manifest.json` + `sw.js` (`butce-v3` cache).
- Views (`app.js`): `dashboard` (with cloud pill + clickable weekday/leave pill), `transactions`, `stats`, `budget` (cloud sync card, weekday & leave manager, sources, categories, summary).
