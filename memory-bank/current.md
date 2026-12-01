# Current State

- Active task: Weekday adjustment / leave-holiday date tracking, iOS mobile polish, PNG icons, and GitHub Pages preparation.
- App runs client-side as a standalone PWA (`index.html`, `style.css`, `db.js`, `app.js`, `manifest.json`, `sw.js`).
- Core engine calculates monthly `hafta_ici` expenses dynamically using `effectiveWeekdays = max(0, baseWeekdays - offWeekdaysCount + manualAdjustment)`.
- Remaining deployment step: Connect a GitHub remote repository and push `master`/`main` so GitHub Pages can serve HTTPS for iPhone Safari installation.
