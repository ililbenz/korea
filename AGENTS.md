# Korea 2027 trip site (korea.ilil.bz)

Static site, no framework. `content/` (YAML + Markdown) → `src/build.mjs` → `dist/`, deployed by Vercel on push to `main` (`vercel.json`).

- **Content is the source of truth.** Edit `content/`, never `dist/`. Read `content/README.md` for the schema and common operations.
- Write each fact once. Derived things (weekdays, budget totals, deadlines on home, ✓ marks in the itinerary) are computed — never hand-type them.
- `npm run build` validates content and fails with Hebrew messages on broken refs; run it after every content change.
- `npm run dev` serves on :4321 with live rebuild. `?today=YYYY-MM-DD` previews trip mode.
- Site language is Hebrew (RTL). Use ׳ (geresh) in Korean transliterations, matching existing files.
- No Chabad anywhere: matzot and wine come from Israel.
- Before structural changes, propose a plan and wait for approval.
