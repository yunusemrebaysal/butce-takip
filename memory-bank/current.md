# Current State

- Active task: Supabase cloud sync (Auth + RLS + Realtime) and PC/mobile deletion UX fix deployed to GitHub Pages.
- Supabase project: `tsuxdtxperpzeyadparz` (`butce-takip`, region `eu-central-1`, org `pmeaueeippvnkcqcuafh`), URL `https://tsuxdtxperpzeyadparz.supabase.co`.
- Tables (`public` schema, RLS enabled with `TO authenticated` and `(select auth.uid()) = user_id`, `anon` revoked, Realtime enabled): `categories`, `income_sources`, `transactions`, `off_days`, `month_adjustments`.
- Deletion UX: Removed native `confirm()`/`alert()` dialogs; added inline 2-tap delete (`🗑️` -> `Sil?`) on transaction rows, budget items, and detail modals.
- Live hosting: GitHub Pages (`https://github.com/yunusemrebaysal/butce-takip`, `main` branch).
