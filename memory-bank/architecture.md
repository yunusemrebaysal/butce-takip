# Architecture

- Stack: Vanilla HTML5, CSS3, ES6+ JavaScript (zero build step, static files).
- Persistence: Browser `localStorage` under key `butce_v1` (`transactions`, `categories`, `incomeSources`, `offDays`, `monthAdjustments`).
- Offline/PWA: `manifest.json` + `sw.js` (`butce-v2` cache).
- Views (`app.js`):
  - `dashboard`: Month switcher, clickable weekday/leave pill, net balance card, monthly estimate progress, recent transactions.
  - `transactions`: Date-grouped income/expense list.
  - `stats`: Monthly totals, weekday breakdown (calendar, leave, manual, active), category spending & budget comparison.
  - `budget`: Weekday & leave/holiday manager, income sources, expense categories (`hafta_ici` vs `sabit`), projected net summary.
