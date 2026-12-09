---
name: ledger-nav
description: Navigate the Ledger app codebase (offline-first training log: Vite, React, Zustand, Dexie, Cloudflare Worker, D1, Capacitor Android). Use at the start of any task in this repo, when asked "where is X", "how does Y work", "what touches Z", or before editing code, to find the right file fast. Combines a hand-written map with the graphify knowledge graph in graphify-out/.
---

# Ledger navigation

Ledger is an offline-first mesocycle training log with accounts, coaching and live sync. Web PWA plus Android (Capacitor). Production: https://ledger.coachleonidas.com. Staging: Worker `ledger-staging`, deployed by pushing the `staging` branch.

## Step 1: ask the graph first

The knowledge graph is in `graphify-out/` (1,413 nodes, 61 communities, built from `src/`, `worker/`, `scripts/`, `migrations/` and the root docs).

| Need | Command |
|---|---|
| Overview, god nodes, communities | read `graphify-out/GRAPH_REPORT.md` |
| Broad "what is connected to X" | `graphify query "X"` |
| Trace a chain "how does X reach Y" | `graphify query "X" --dfs` or `graphify path "A" "B"` |
| Explain one symbol | `graphify explain "useStore"` |
| Visual map | open `graphify-out/graph.html` |
| Refresh after code edits (no LLM cost) | `graphify update .` |
| Refresh after doc edits | `/graphify . --update` |

Answer from graph output only, then open the cited file. If the graph is older than the last commits (`git log -1 --format=%cd` vs `graphify-out/graph.json`), run `graphify update .` first.

Excluded from the graph by `.graphifyignore`: `android/`, `dist/`, `www/`, `public/`, `marketing/`, `brag-output/`, generated `.test-*` files and seed JSON.

## Step 2: where things live

### Layers (read in this order for any feature)
1. `src/types.ts`: all shared shapes (`Meso`, `PlanItem`, `Session`, `SetLog`, `Settings`, `BodyLog`).
2. `src/db.ts`: Dexie local database, one per account. Every write is hooked and reported to sync.
3. `src/store.ts`: Zustand store `useStore`. The central hub: loading data, logging sets, rest timer, settings.
4. `src/sync.ts` + `src/api.ts` + `src/live.ts`: outbox, push/pull, auth token, WebSocket pokes.
5. `worker/index.ts`: the whole API (`/api/*`) plus the `Hub` Durable Object. D1 binding `DB`.
6. `src/ui/*.tsx`: screens. `src/ui/App.tsx` owns tabs and routing.

### Screens (`src/ui/`)
| Area | Files |
|---|---|
| Shell, tabs, rest bar, error boundary | `App.tsx` |
| Log a session | `Train.tsx`, `SessionView.tsx`, `LogSheet.tsx`, `TimedSession.tsx`, `SetsPlanner.tsx` |
| Plan and program building | `Plan.tsx`, `Builder.tsx`, `Programs.tsx`, `ClientProgram.tsx`, `CalendarView.tsx` |
| Progress | `Progress.tsx`, `Strength.tsx`, `Volume.tsx`, `BodyProgress.tsx`, `CardioProgress.tsx`, `charts.tsx` |
| Coach side | `Coach.tsx`, `CoachInbox.tsx`, `ClientNotes.tsx`, `ClientCalendar.tsx`, `ClientReminders.tsx`, `FormReviews.tsx`, `Admin.tsx` |
| Account and auth | `Auth.tsx`, `Account.tsx`, `Landing.tsx`, `CalendarLink.tsx` |
| Library and tools | `Library.tsx`, `Machines.tsx`, `RepMax.tsx`, `Tools.tsx`, `Lever.tsx`, `LeverVideo.tsx`, `Technique.tsx`, `LivePose.tsx`, `LiveResistance.tsx`, `PointPicker.tsx` |
| Learn, settings, import | `Learn.tsx`, `More.tsx`, `FitNotesImport.tsx`, `Samples.tsx`, `FormVideos.tsx`, `Reminders.tsx` |

Tabs: Train, Plan, Progress, Learn, Library, Clients (coach), More. Simple mode (`src/lib/mode.ts`) hides most for clients.

### Logic (`src/lib/`, pure TypeScript, unit tested)
| Topic | Files |
|---|---|
| Records and math | `pr.ts` (PR engine), `math.ts` (e1RM, sets), `formulas.ts` (estimating formulas, DOTS), `selectors.ts` (last log, history) |
| Progression and volume | `progression.ts` (Sheet / feedback / Auto), `volplan.ts`, `muscles.ts`, `rir.ts` |
| Program generation | `expand.ts` (template week to block), `groups.ts` (supersets A1/A2), `activate.ts`, `assign.ts`, `programFile.ts`, `src/data/programs.ts`, `src/data/templates.ts` |
| Calendar | `calendar.ts`, `calfmt.ts`, `coachcal.ts`, `reminders.ts` |
| Body and cardio | `body.ts`, `cardio.ts`, `timed.ts` |
| Vision and biomechanics | `barpath.ts` (Tracker), `detect.ts`, `pose.ts`, `joints.ts`, `lever.ts`, `leverpath.ts`, `mech.ts`, `scale.ts` (BLE scale), `live.ts` |
| Coach notes and export | `notes.ts`, `vault.ts`, `zip.ts`, `fitnotes.ts`, `sheet.ts` |
| Misc | `mode.ts`, `view.ts` (read-only client view), `learnNav.ts`, `links.ts`, `url.ts` |

### Data (`src/data/`)
`catalog.ts` exercise catalog, `machines.ts`, `learn.ts` (Learn content, bilingual), `sampleYear.ts` + `seed*.json` (sample mesocycles, large, lazy loaded), `src/i18n/` (Greek).

### Backend
- `worker/index.ts`: auth (signup, login, Google, password reset), `/api/sync`, `/api/live`, `/api/coach/*` (clients, programs, assign, comment, vault sync), `/api/admin/*`, calendar feeds `/api/cal/*.ics` and `/api/coachcal/*.ics`, cron `0 3 * * *`.
- `worker/vault.ts`: coach notes mirrored to a private GitHub repo (Obsidian vault). `worker/email.ts`: mailbox key normalisation. `worker/env.d.ts`: bindings.
- `migrations/NNNN_*.sql`: D1 schema. Add a new numbered file for every schema change (note: two files share `0007`, keep new numbers above `0011`).
- `wrangler.jsonc`: bindings, staging env, routes.

## Step 3: common tasks

| Task | Do this |
|---|---|
| New synced data kind | add table in `src/db.ts` (new Dexie version), add to `SyncKind` and `watch(...)`, handle in `/api/sync` in `worker/index.ts`, add migration |
| New API route | add inside the `path === ...` chain in `worker/index.ts` (auth is resolved before `/api/me`), call it through `src/api.ts` |
| New screen | create `src/ui/X.tsx`, lazy import in `App.tsx`, add to `SIMPLE_TABS` in `src/lib/mode.ts` only if clients need it |
| New pure logic | put in `src/lib/`, add `scripts/test-<name>.mjs`, then add the esbuild + node pair to the `test` script in `package.json` |
| Change a program template | `src/data/templates.ts`, `programs.ts`, then `scripts/test-prog.mjs` |
| Copy or labels | user-facing text is short, professional, no emojis, no em dashes. Greek strings live in `src/i18n/el.ts` and `src/data/learn.ts` |
| UI styling | `src/styles.css`, rules in `DESIGN.md` and `PRODUCT.md` (graphite and chalk, plate-blue `#2f6bff`, flat, no nested cards) |

## Step 4: commands

```bash
npm run dev                          # Vite on :5173 (launch.json "ledger-dev" uses :5199)
npm run build                        # tsc --noEmit + vite build
npm test                             # all esbuild-bundled test scripts
npx wrangler dev --port 8787         # app + API together (needs a prior build; COACH_KEY in .dev.vars)
npx wrangler d1 migrations apply ledger --local
npm run android:sync                 # build + cap sync
```

Always run `npm run build` (type check) and `npm test` before saying a change works.

## Deploy rules
- Push to `main` runs `.github/workflows/deploy.yml` (production) and `android.yml` (APK).
- Push to `staging` runs `staging.yml`. The user wants pushes to go straight to `main`, not only staging.
- Never put secrets or `.dev.vars` in commits. The repo is public.

## Gotchas
- `src/data/seed.json` is large. Do not Read it whole.
- `.test-*.mjs` at the root are generated build output (gitignored). Edit `scripts/test-*.mjs` instead.
- `worker/index.ts` is one 980 line file. Use `graphify query` or grep for the route string.
- Rows carry `athleteId`. Coach viewing a client uses read-only `src/lib/view.ts`.
- Last write wins per row in sync. There is no merge.
