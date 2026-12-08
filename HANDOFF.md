# Ledger handoff

Paste this into a Claude Code chat opened in `~/coding/ledger-app` on your machine. The chat has your GitHub and Cloudflare logins, which the cloud session did not.

## State

- Project: Ledger, an offline-first training log (Vite, React, TypeScript, Zustand, Dexie, PWA, Capacitor Android).
- Location: `~/coding/ledger-app`. Git repo on `main`, 2 commits, clean tree. No remote yet.
- Target: `LeonLester/ledger` (public), site at https://ledger.coachleonidas.com, signed APK on the `android-latest` release.
- Pipeline copied from `~/coding/mealcost`: `.github/workflows/deploy.yml` (wrangler deploy), `.github/workflows/android.yml` (signed APK to release, in-app updater reads it), `wrangler.jsonc` (route `ledger.coachleonidas.com`).
- Built and tested in the cloud session: `npm run build`, `npm test` (tracker, 13 splits, 6 powerlifting programs, PR engine) and a browser click-through all pass. Not tested on a phone.

## Do this, in order

1. Check tools: `gh auth status`, `npx wrangler whoami`. If either is signed out, run `gh auth login` and `npx wrangler login`.
2. Install and verify locally: `npm install`, `npm test`, `npm run build`.
3. Create and push the repo:
   ```
   gh repo create LeonLester/ledger --public --source . --push
   ```
   Commit identity is already set to `leonidask914@gmail.com` / "Leonidas Karagiannis".
4. Set the secrets. Reuse the values mealcost uses (`gh secret list -R LeonLester/mealcost` shows the names only; the values come from the Cloudflare dashboard).
   ```
   gh secret set CLOUDFLARE_ACCOUNT_ID
   gh secret set CLOUDFLARE_API_TOKEN
   ```
   Token needs: Workers Scripts edit and Workers Routes edit on the coachleonidas.com zone.
   Account ID: Cloudflare dashboard, Workers & Pages, right-hand panel.
5. Optional, so APK updates install over the old app: set the Android keystore secrets the way `android.yml` expects. Without them the workflow caches a generated keystore, which works until the cache is evicted.
6. Trigger the first run: `git commit --allow-empty -m "first deploy" && git push`, then `gh run watch`.
7. Verify:
   - `curl -I https://ledger.coachleonidas.com` returns 200 and the PWA installs.
   - `gh release view android-latest` lists `ledger.apk` and notes containing "Build N".
   - Install the APK, push another commit, and confirm More, Check for updates offers the new build.
8. If the custom domain does not attach, check that `coachleonidas.com` is on the same Cloudflare account and the token has zone access. Compare with mealcost's `wrangler.jsonc`.

## What the app does

- Plan: 13 hypertrophy splits (full body 2 to 6 a week, upper/lower with any X and Y, PPL variants, PPLUL, Arnold, body part, torso/limbs, PHUL, anterior/posterior) and 6 powerlifting programs (StrongLifts 5x5, Starting Strength, GZCLP simplified, 5/3/1 BBB, Texas Method, 6 week RPE peaking). Percent programs use the 1RMs entered at setup.
- First launch: pick a program, or load sample data (Leonidas' three mesocycles). More, Erase all data returns to that screen.
- Logging: RIR or RPE, myo-reps (`8+3+3`), plate calculator, warm-ups, rest timer, exercise swap, technique rating and form tags.
- Progression: sheet only, sheet plus pump/workload/soreness feedback, or auto (capped at MRV). Double progression for load.
- PR checks (src/lib/pr.ts): heaviest weight, rep PR at that weight, e1RM PR, best e1RM at the same bodyweight, best e1RM per kg bodyweight. Live while logging and at finish.
- Progress tab: Trends, Strength (e1RM per lift, total, DOTS, rep maxes, weekly sets/tonnage/intensity/RPE) and Records.
- Bar path (src/lib/barpath.ts, src/ui/Technique.tsx): load a side-on video, mark plate centre and edge (45 cm sets scale), template tracking on device, per-rep range of motion, mean and peak concentric velocity, velocity loss, horizontal drift. Stored with the set.

## Known gaps

- Old sessions have no dates until the mesocycle start date is set in More.
- 14 muscle mappings in the sample library are guesses (flagged "Guessed" in More).
- Meso 1 and 2 plans in the sample are partial. History for 2020 to 2025 is not imported.
- Sample deadlift ("DL") has no weights, so it shows no e1RM.
- Bar path is tested on a synthetic clip only. Try real gym footage and tune `Tracker` (search radius, template size, quality threshold) in `src/lib/barpath.ts` if it loses the plate.
- Not ported from mealcost: the F-Droid repo on gh-pages.
- iOS is not built. The web PWA covers it.

## Phase 2, not started

- D1 sync and auth so Coach Leonidas clients each get an account. Every Dexie row already carries `athleteId` for this.
- Coach view: assign programs, read client logs, soreness and PR feeds.
- Import 2020 to 2025 history from the Drive training workbooks.
- Optional: velocity-based load suggestions from stored bar path data.

## Conventions

- Style: short, professional, no emojis, no em dashes in user-facing copy or messages.
- Design: see `PRODUCT.md` and `DESIGN.md` (operate-mode app, graphite and chalk, plate-blue accent `#2f6bff`, plate-colour semantics). Run the impeccable detector after UI edits.
- The Cloudflare skill is guidance only. Use `wrangler` (the project has `wrangler.jsonc`).
- Commit trailer used in this project: `Co-Authored-By: Claude ...` plus the session line.
