# Graph Report - ledger-app  (2026-12-14)

## Corpus Check
- 167 files · ~193,294 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1715 nodes · 5303 edges · 69 communities (61 shown, 8 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 56 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `822e6066`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- [[_COMMUNITY_Client Notes and Vault Sync|Client Notes and Vault Sync]]
- [[_COMMUNITY_Train, Cardio and Timed Sessions|Train, Cardio and Timed Sessions]]
- [[_COMMUNITY_Auth and Point Picker|Auth and Point Picker]]
- [[_COMMUNITY_Program Files and Links|Program Files and Links]]
- [[_COMMUNITY_BLE Fitness Machine Scale|BLE Fitness Machine Scale]]
- [[_COMMUNITY_Learn Content and i18n|Learn Content and i18n]]
- [[_COMMUNITY_Progress and Strength Charts|Progress and Strength Charts]]
- [[_COMMUNITY_Worker API and Calendar Feeds|Worker API and Calendar Feeds]]
- [[_COMMUNITY_Sync, Local DB and Live Hub|Sync, Local DB and Live Hub]]
- [[_COMMUNITY_Sample Data and Catalog|Sample Data and Catalog]]
- [[_COMMUNITY_Lever Tool|Lever Tool]]
- [[_COMMUNITY_Body Log and Charts|Body Log and Charts]]
- [[_COMMUNITY_Library, Machines and RepMax|Library, Machines and RepMax]]
- [[_COMMUNITY_Simple Mode and Settings|Simple Mode and Settings]]
- [[_COMMUNITY_Account, Admin and API Client|Account, Admin and API Client]]
- [[_COMMUNITY_Coach Client View|Coach Client View]]
- [[_COMMUNITY_Docs Product and Bar Path|Docs: Product and Bar Path]]
- [[_COMMUNITY_Lever Path and Joints|Lever Path and Joints]]
- [[_COMMUNITY_Bar Path Tracker|Bar Path Tracker]]
- [[_COMMUNITY_Calendar Tests|Calendar Tests]]
- [[_COMMUNITY_Formulas and Scoring|Formulas and Scoring]]
- [[_COMMUNITY_Live Pose Angles|Live Pose Angles]]
- [[_COMMUNITY_Programs and Templates|Programs and Templates]]
- [[_COMMUNITY_FitNotes Import|FitNotes Import]]
- [[_COMMUNITY_Builder Schedule Layout|Builder Schedule Layout]]
- [[_COMMUNITY_Reminders|Reminders]]
- [[_COMMUNITY_Calendar View|Calendar View]]
- [[_COMMUNITY_Lever Path Tests|Lever Path Tests]]
- [[_COMMUNITY_Set Expansion and RIR|Set Expansion and RIR]]
- [[_COMMUNITY_Mealcost and Samples|Mealcost and Samples]]
- [[_COMMUNITY_Coach Calendar|Coach Calendar]]
- [[_COMMUNITY_Volume and Progression|Volume and Progression]]
- [[_COMMUNITY_Log Sheet and Session View|Log Sheet and Session View]]
- [[_COMMUNITY_Live Resistance|Live Resistance]]
- [[_COMMUNITY_Machines Data|Machines Data]]
- [[_COMMUNITY_Coach Inbox and Assignments|Coach Inbox and Assignments]]
- [[_COMMUNITY_Program Generator Pool|Program Generator Pool]]
- [[_COMMUNITY_Detect Tests|Detect Tests]]
- [[_COMMUNITY_Superset Groups|Superset Groups]]
- [[_COMMUNITY_Cycle and Planned Dates|Cycle and Planned Dates]]
- [[_COMMUNITY_Date Helpers|Date Helpers]]
- [[_COMMUNITY_Cloudflare Env Types|Cloudflare Env Types]]
- [[_COMMUNITY_Volume Plan Ramps|Volume Plan Ramps]]
- [[_COMMUNITY_Program Tests|Program Tests]]
- [[_COMMUNITY_Calendar Placement|Calendar Placement]]
- [[_COMMUNITY_Design Rules Flat and Tonal|Design Rules: Flat and Tonal]]
- [[_COMMUNITY_Design Rules Accent and Supersets|Design Rules: Accent and Supersets]]
- [[_COMMUNITY_Order Tests|Order Tests]]
- [[_COMMUNITY_Error Boundary|Error Boundary]]
- [[_COMMUNITY_Durable Object Hub|Durable Object Hub]]
- [[_COMMUNITY_Bar Path Tracker Class|Bar Path Tracker Class]]
- [[_COMMUNITY_Email Key|Email Key]]
- [[_COMMUNITY_PR Engine and Progress Docs|PR Engine and Progress Docs]]
- [[_COMMUNITY_Swatches and Library Docs|Swatches and Library Docs]]
- [[_COMMUNITY_Privacy Notice|Privacy Notice]]
- [[_COMMUNITY_Layout Rules|Layout Rules]]
- [[_COMMUNITY_Vite Config|Vite Config]]
- [[_COMMUNITY_Web Build Script|Web Build Script]]
- [[_COMMUNITY_Mediapipe Copy|Mediapipe Copy]]
- [[_COMMUNITY_Vite Env Types|Vite Env Types]]
- [[_COMMUNITY_Handoff Doc|Handoff Doc]]
- [[_COMMUNITY_Community 61|Community 61]]
- [[_COMMUNITY_Community 62|Community 62]]
- [[_COMMUNITY_Community 63|Community 63]]

## God Nodes (most connected - your core abstractions)
1. `useStore` - 152 edges
2. `handle()` - 55 edges
3. `Seg()` - 47 edges
4. `Sheet()` - 36 edges
5. `useSync` - 35 edges
6. `api()` - 34 edges
7. `Meso` - 26 edges
8. `useView()` - 24 edges
9. `useData()` - 23 edges
10. `syncNow()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `handle()` --calls--> `back`  [INFERRED]
  worker/index.ts → scripts/test-calendar.mjs
- `Trends()` --calls--> `dec`  [INFERRED]
  src/ui/BodyProgress.tsx → scripts/test-core.mjs
- `handle()` --calls--> `put()`  [INFERRED]
  worker/index.ts → scripts/test-vaultsync.mjs
- `handle()` --calls--> `get()`  [INFERRED]
  worker/index.ts → scripts/test-vaultsync.mjs
- `Coach accounts, clients and feedback` --semantically_similar_to--> `Users: Coach Leonidas, clients, other coaches`  [INFERRED] [semantically similar]
  README.md → PRODUCT.md

## Hyperedges (group relationships)
- **Offline-first sync architecture** — readme_offline_first, readme_outbox_sync, worker_index, readme_d1_database, readme_hub_durable_object [EXTRACTED 0.95]
- **Build, deploy and release pipeline** — readme_deploy_pipeline, readme_android_pipeline, readme_staging, wrangler [EXTRACTED 0.95]
- **Ledger design rules** — design_plate_colour_rule, design_one_accent_rule, design_swatch_rule, design_tabular_rule, design_no_nested_card_rule, design_flat_by_default [EXTRACTED 0.95]

## Communities (69 total, 8 thin omitted)

### Community 0 - "Client Notes and Vault Sync"
Cohesion: 0.05
Nodes (103): addDays(), Added, addMonths(), addWorkout(), alias(), anchorOf(), byDate(), CalInput (+95 more)

### Community 1 - "Train, Cardio and Timed Sessions"
Cohesion: 0.06
Nodes (66): ALL_METRICS, BlockResult, CARDIO_MODES, lastResult(), MetricKey, METRICS, modeOf(), num() (+58 more)

### Community 2 - "Auth and Point Picker"
Cohesion: 0.05
Nodes (62): ALL_BRANDS, MACHINE_NAMES, MACHINES, SETUP_NAMES, STYLE_NAMES, ALL_MUSCLES, BY_NAME, MUSCLE_REGIONS (+54 more)

### Community 3 - "Program Files and Links"
Cohesion: 0.05
Nodes (63): ClientNote, NOTE_SECTIONS, SECTION_KEYS, body(), cell(), clientMarkdown(), day(), indexNote() (+55 more)

### Community 4 - "BLE Fitness Machine Scale"
Cohesion: 0.05
Nodes (47): FN, fail(), isObj(), item(), LogFile, optNum(), parseLogFile(), parseProgramFile() (+39 more)

### Community 5 - "Learn Content and i18n"
Cohesion: 0.1
Nodes (49): getLang(), BUILT, checkFormula(), compile(), DEFAULT_WARM, DOTS, E1RM_LABEL, E1RM_TEXT (+41 more)

### Community 6 - "Progress and Strength Charts"
Cohesion: 0.04
Nodes (48): a, armed, base, bwHist, ctx, cur, d, dated() (+40 more)

### Community 7 - "Worker API and Calendar Feeds"
Cohesion: 0.1
Nodes (44): setLang(), Account, api(), ApiError, loadAuth(), saveAuth(), setToken(), KINDS (+36 more)

### Community 8 - "Sync, Local DB and Live Hub"
Cohesion: 0.08
Nodes (44): Example, EXAMPLES, Faq, FAQS, GROUPS, MICRO, RULE, START (+36 more)

### Community 9 - "Sample Data and Catalog"
Cohesion: 0.1
Nodes (48): SplitRow, ADMINS, auth(), b64(), clean(), coachCalendarOf(), coachEventsOf(), coachName() (+40 more)

### Community 10 - "Lever Tool"
Cohesion: 0.12
Nodes (37): L, SIMPLE_TABS, checkUpdate(), syncSystemBars(), startLiveNotice(), dismissNotice(), markSeen(), noticesOf() (+29 more)

### Community 11 - "Body Log and Charts"
Cohesion: 0.09
Nodes (30): curve(), LEVER_DEFAULT, LEVER_PRESETS, loadFor(), Pt, rad(), raw(), summarize() (+22 more)

### Community 12 - "Library, Machines and RepMax"
Cohesion: 0.14
Nodes (34): AREAS, BODY_FIELDS, BODY_KEYS, BodyField, BodyKey, change(), FIELD, isActive() (+26 more)

### Community 13 - "Simple Mode and Settings"
Cohesion: 0.06
Nodes (38): src/lib/barpath.ts (Tracker), Plate Colour Rule, Tabular Rule (tabular numerals), Roboto Variable typography system, Volume track component, First deploy checklist (gh, wrangler, secrets), Known gaps, Phase 2: sync, auth, coach view, history import (+30 more)

### Community 14 - "Account, Admin and API Client"
Cohesion: 0.12
Nodes (32): roundOrder(), runs(), openLearn(), isMyo(), PLATE_COLORS, plateLoad(), warmups(), pickVariant() (+24 more)

### Community 15 - "Coach Client View"
Cohesion: 0.06
Nodes (33): Buttons, Colors, Components, Design System: Ledger, Do:, Do's and Don'ts, Don't:, Elevation & Depth (+25 more)

### Community 16 - "Docs: Product and Bar Path"
Cohesion: 0.07
Nodes (33): Building the plan from a log, code:bash (python3 scripts/sheet-to-text.py ~/Downloads/client.xlsx > ~), code:bash (printf 'FROM qwen2.5:14b\nPARAMETER num_ctx 32768\nPARAMETER), code:bash (ollama run ledger-import), code:json ({), code:json ({), code:block6 (python3 scripts/spread-dates.py --start 2025-01-06 --days Mo), If the sheet is only a plan (+25 more)

### Community 17 - "Lever Path and Joints"
Cohesion: 0.13
Nodes (27): JointId, angDiff(), at(), JointFrame, jointProfile(), leverCsv(), LeverGeo, leverGeometry() (+19 more)

### Community 18 - "Bar Path Tracker"
Cohesion: 0.17
Nodes (27): LiveNotice, liveSession(), noticeKey(), where(), phoneWeekday(), AppUpdate, beep(), buzz() (+19 more)

### Community 19 - "Calendar Tests"
Cohesion: 0.17
Nodes (25): LIFT_LABEL, LIFTS, effReps(), Formulas, POLY(), score(), bestE1rm(), fmtW() (+17 more)

### Community 20 - "Formulas and Scoring"
Cohesion: 0.2
Nodes (25): setsText(), ClientView, useViewing, useStore, EXPERIENCE, Intake, ProgramBuilder(), ClientNotes() (+17 more)

### Community 21 - "Live Pose Angles"
Cohesion: 0.15
Nodes (26): cleanCount(), cleanEvery(), cleanMins(), cleanUnit(), CoachEvent, coachEventLines(), coachFeed(), DURATIONS (+18 more)

### Community 22 - "Programs and Templates"
Cohesion: 0.13
Nodes (21): angle3(), AngleRep, bestSide(), idx(), jointAngle(), JOINTS, LM, P3 (+13 more)

### Community 23 - "FitNotes Import"
Cohesion: 0.17
Nodes (23): Data, changed(), listener(), Adjustment, BarPathRec, BodyLog, BodyWeight, Feedback (+15 more)

### Community 24 - "Builder Schedule Layout"
Cohesion: 0.13
Nodes (19): Analysis, analyze(), Gray, Pt, smooth(), toGray(), Circle, detectPlates() (+11 more)

### Community 25 - "Reminders"
Cohesion: 0.17
Nodes (22): WEEKDAYS, expand(), expandLayouts(), Row, typed(), rirForType(), setsForWeek(), RirType (+14 more)

### Community 26 - "Calendar View"
Cohesion: 0.15
Nodes (19): esc(), validEventTime(), BYDAY, DAY_NAMES, isDue(), KINDS, lastFire(), p2() (+11 more)

### Community 27 - "Lever Path Tests"
Cohesion: 0.18
Nodes (19): LiveSample, pairSamples(), rate(), resistanceByRom(), RomPoint, ScaleReading, SCALES, startScaleScan() (+11 more)

### Community 28 - "Set Expansion and RIR"
Cohesion: 0.17
Nodes (21): CAT, LIFT_NAME, Generated, activateProgram(), Library, mergeBody(), EMPTY, Schedule (+13 more)

### Community 29 - "Mealcost and Samples"
Cohesion: 0.17
Nodes (20): addr(), Advert, be16(), C0_PROPS, echoes(), EUFY_FINAL, hex(), le16() (+12 more)

### Community 30 - "Coach Calendar"
Cohesion: 0.09
Nodes (20): a, b, chk, F, flat, fr, g, gm (+12 more)

### Community 31 - "Volume and Progression"
Cohesion: 0.13
Nodes (18): buildFitNotes(), CAT_MUSCLE, dayNum(), FnBuild, FnParse, FnRow, muscleFor(), order0() (+10 more)

### Community 32 - "Log Sheet and Session View"
Cohesion: 0.12
Nodes (17): CatEntry, POOL, addDays(), rng(), SAMPLE_OPTS(), sampleYear(), START, Year (+9 more)

### Community 33 - "Live Resistance"
Cohesion: 0.21
Nodes (19): SplitRow, convertLayout(), cycleDays(), layoutDays(), spread(), muscleColor(), mesoLabel(), evenSplit() (+11 more)

### Community 34 - "Machines Data"
Cohesion: 0.12
Nodes (17): a, bad, c0(), e1, eufy(), f1, fit(), frame1() (+9 more)

### Community 35 - "Coach Inbox and Assignments"
Cohesion: 0.15
Nodes (17): acc(), desc(), L(), linear(), lp(), main(), Maxes, Program (+9 more)

### Community 36 - "Program Generator Pool"
Cohesion: 0.12
Nodes (14): alternateWeeks(), baseLayout(), sessionBases(), A, b, base, keep, r (+6 more)

### Community 37 - "Detect Tests"
Cohesion: 0.21
Nodes (13): applyBatch(), defaultIncrement(), coarse(), CONTRIB, RULES, suggestContrib(), e1(), mrvFor() (+5 more)

### Community 38 - "Superset Groups"
Cohesion: 0.31
Nodes (11): made(), remember(), startAssignment(), Assignment, deleteMessage(), sendMessage(), CoachInbox(), Msg() (+3 more)

### Community 39 - "Cycle and Planned Dates"
Cohesion: 0.13
Nodes (10): cur, cur2, hack, lib, mesos, prs, prs2, r (+2 more)

### Community 40 - "Date Helpers"
Cohesion: 0.15
Nodes (8): a, closed, full, n, r, t, tn, untouched

### Community 41 - "Cloudflare Env Types"
Cohesion: 0.38
Nodes (10): PlanItem, PlanWeek, applyEdit(), applyVideo(), ClientProgram(), clone(), Scope, Combo() (+2 more)

### Community 42 - "Volume Plan Ramps"
Cohesion: 0.18
Nodes (9): a, b, big, c, e, frame(), rnd(), small (+1 more)

### Community 43 - "Program Tests"
Cohesion: 0.26
Nodes (9): cap(), MergePart, MergeResult, mergeVariants(), suggestMerges(), uid(), words(), MergeVariations() (+1 more)

### Community 44 - "Calendar Placement"
Cohesion: 0.17
Nodes (11): Accessibility & Inclusion, Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product (+3 more)

### Community 45 - "Design Rules: Flat and Tonal"
Cohesion: 0.33
Nodes (11): custom, joinPrev(), L, layout(), linkPrev(), parseLetter(), prefix(), relabel() (+3 more)

### Community 46 - "Design Rules: Accent and Supersets"
Cohesion: 0.29
Nodes (9): MyoCfg, setCredit(), parseReps(), repsLabel(), repsText(), setsLine(), setsSummary(), SPLIT (+1 more)

### Community 47 - "Order Tests"
Cohesion: 0.38
Nodes (7): fmtSets(), diffSets(), rampTargets(), suggestSets(), volumeOf(), Weights, PlanSession

### Community 48 - "Error Boundary"
Cohesion: 0.2
Nodes (9): D1Database, D1PreparedStatement, D1Result, DurableObjectNamespace, DurableObjectState, DurableObjectStub, Env, Mailer (+1 more)

### Community 49 - "Durable Object Hub"
Cohesion: 0.24
Nodes (7): bwAt(), Pr, PrKind, Row, sessionPrs(), orderKey(), kinds()

### Community 50 - "Bar Path Tracker Class"
Cohesion: 0.2
Nodes (9): Accounts, sync and coaching, Deploy and updates, Features, Ledger, Programs, records and bar path, Rotations and A/B days, Run, Running it with real clients (+1 more)

### Community 51 - "Email Key"
Cohesion: 0.2
Nodes (9): code:block1 (gh repo create LeonLester/ledger --public --source . --push), code:block2 (gh secret set CLOUDFLARE_ACCOUNT_ID), Conventions, Do this, in order, Known gaps, Ledger handoff, Phase 2, not started, State (+1 more)

### Community 52 - "PR Engine and Progress Docs"
Cohesion: 0.38
Nodes (4): h(), log(), ok(), t

### Community 53 - "Swatches and Library Docs"
Cohesion: 0.33
Nodes (4): Flat-By-Default Rule (no resting shadows), The Programming Sheet (creative north star), Five-step tonal surface ladder, Project conventions (no emojis, no em dashes)

### Community 54 - "Privacy Notice"
Cohesion: 0.33
Nodes (6): One Accent Rule, Plate Blue single accent (#2f6bff), Rest timer bar component, Superset frame and letter badge, Rest timer with notification, Supersets with A1/B2 letters

### Community 59 - "Vite Env Types"
Cohesion: 0.5
Nodes (4): src/lib/pr.ts, Mealcost app bodyweight link, PR engine (records checks), Progress: Trends, Strength, Records

## Knowledge Gaps
- **425 isolated node(s):** `good`, `g`, `wrapped`, `thanos`, `t` (+420 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `useStore` connect `Formulas and Scoring` to `Client Notes and Vault Sync`, `Train, Cardio and Timed Sessions`, `Auth and Point Picker`, `Program Files and Links`, `Learn Content and i18n`, `Sync, Local DB and Live Hub`, `Lever Tool`, `Body Log and Charts`, `Library, Machines and RepMax`, `Account, Admin and API Client`, `Lever Path and Joints`, `Bar Path Tracker`, `Calendar Tests`, `Live Pose Angles`, `FitNotes Import`, `Builder Schedule Layout`, `Reminders`, `Calendar View`, `Set Expansion and RIR`, `Volume and Progression`, `Live Resistance`, `Coach Inbox and Assignments`, `Detect Tests`, `Superset Groups`, `Cloudflare Env Types`, `Program Tests`, `Order Tests`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **Why does `Seg()` connect `Cloudflare Env Types` to `Client Notes and Vault Sync`, `Train, Cardio and Timed Sessions`, `Auth and Point Picker`, `Coach Inbox and Assignments`, `Live Resistance`, `Learn Content and i18n`, `Worker API and Calendar Feeds`, `Sync, Local DB and Live Hub`, `Body Log and Charts`, `Library, Machines and RepMax`, `Account, Admin and API Client`, `Lever Path and Joints`, `Calendar Tests`, `Formulas and Scoring`, `Programs and Templates`, `Builder Schedule Layout`, `Lever Path Tests`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `handle()` (e.g. with `back` and `link()`) actually correct?**
  _`handle()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `good`, `g`, `wrapped` to the rest of the system?**
  _425 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Client Notes and Vault Sync` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Train, Cardio and Timed Sessions` be split into smaller, more focused modules?**
  _Cohesion score 0.06 - nodes in this community are weakly interconnected._
- **Should `Auth and Point Picker` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._