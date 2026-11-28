---
name: korea-update
description: Update the Korea 2027 trip site from new info — a booking confirmation, screenshot, PDF, decision or change. Use when the user pastes or attaches trip info, or says something like "סגרנו את X", "תעדכן באתר", "/korea-update".
---

# עדכון אתר קוריאה

The user gives new trip info in any form (pasted email, screenshot, PDF, a sentence). Turn it into content changes.

1. Read `content/README.md` and the relevant files in `content/`.
2. Extract the facts. If something essential is ambiguous (which booking, which date, an amount), ask once — briefly.
3. Update **every** place the fact belongs, but write each fact once:
   - Booking closed → `bookings.yaml`: status `booked`/`paid`, `cost`, `ref`, cancel/charge dates under `deadlines`. Remove it from `open.yaml` / `prep.yaml` if it was there.
   - Jeju module scheduled → `date:` in the module file. Remove the matching open point if it is resolved.
   - Schedule change → the day file in `content/days/`.
   - Something dropped → move it to `disqualified` in `trip.yaml` with the reason, and remove it everywhere else.
4. Run `npm run build`. Fix any validation errors.
5. Show the user a short Hebrew summary of what changed (file by file, one line each) and the `git diff --stat`.
6. Ask before committing and pushing. On yes: commit on `main` with a short Hebrew-or-English message, push — Vercel deploys in ~30 seconds.

Never edit `dist/`. Never add Chabad. Keep the Hebrew style of existing files.
