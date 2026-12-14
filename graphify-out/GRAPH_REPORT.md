# Graph Report - ledger-app  (2026-12-14)

## Corpus Check
- 160 files · ~185,318 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1649 nodes · 5184 edges · 59 communities (54 shown, 5 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 52 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d3950597`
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

## God Nodes (most connected - your core abstractions)
1. `useStore` - 149 edges
2. `handle()` - 55 edges
3. `Seg()` - 47 edges
4. `useSync` - 35 edges
5. `Sheet()` - 35 edges
6. `api()` - 34 edges
7. `Meso` - 26 edges
8. `useView()` - 24 edges
9. `useData()` - 23 edges
10. `syncNow()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `handle()` --calls--> `back`  [INFERRED]
  worker/index.ts → scripts/test-calendar.mjs
- `leverGeometry()` --calls--> `arc`  [INFERRED]
  src/lib/leverpath.ts → scripts/test-lever.mjs
- `jointProfile()` --calls--> `m`  [INFERRED]
  src/lib/leverpath.ts → scripts/test-core.mjs
- `Trends()` --calls--> `dec`  [INFERRED]
  src/ui/BodyProgress.tsx → scripts/test-core.mjs
- `handle()` --calls--> `put()`  [INFERRED]
  worker/index.ts → scripts/test-vaultsync.mjs

## Hyperedges (group relationships)
- **Offline-first sync architecture** — readme_offline_first, readme_outbox_sync, worker_index, readme_d1_database, readme_hub_durable_object [EXTRACTED 0.95]
- **Build, deploy and release pipeline** — readme_deploy_pipeline, readme_android_pipeline, readme_staging, wrangler [EXTRACTED 0.95]
- **Ledger design rules** — design_plate_colour_rule, design_one_accent_rule, design_swatch_rule, design_tabular_rule, design_no_nested_card_rule, design_flat_by_default [EXTRACTED 0.95]

## Communities (59 total, 5 thin omitted)

### Community 0 - "Client Notes and Vault Sync"
Cohesion: 0.05
Nodes (94): SplitRow, WEEKDAYS, convertLayout(), cycleDays(), layoutDays(), spread(), alternateWeeks(), baseLayout() (+86 more)

### Community 1 - "Train, Cardio and Timed Sessions"
Cohesion: 0.05
Nodes (86): esc(), SplitRow, cleanCount(), cleanEvery(), cleanMins(), cleanUnit(), CoachEvent, coachEventLines() (+78 more)

### Community 2 - "Auth and Point Picker"
Cohesion: 0.07
Nodes (59): made(), remember(), startAssignment(), openLink(), DAY_NAMES, KINDS, PRESETS, ReminderKind (+51 more)

### Community 3 - "Program Files and Links"
Cohesion: 0.07
Nodes (60): AREAS, BODY_FIELDS, BODY_KEYS, BodyField, BodyKey, change(), FIELD, isActive() (+52 more)

### Community 4 - "BLE Fitness Machine Scale"
Cohesion: 0.06
Nodes (61): ClientNote, NOTE_SECTIONS, SECTION_KEYS, body(), cell(), clientMarkdown(), day(), indexNote() (+53 more)

### Community 5 - "Learn Content and i18n"
Cohesion: 0.06
Nodes (53): ALL_BRANDS, MACHINE_NAMES, MACHINES, SETUP_NAMES, STYLE_NAMES, weightForReps(), muscleColor(), unitLabel() (+45 more)

### Community 6 - "Progress and Strength Charts"
Cohesion: 0.04
Nodes (50): isMyo(), setCredit(), a, armed, base, bwHist, ctx, cur (+42 more)

### Community 7 - "Worker API and Calendar Feeds"
Cohesion: 0.06
Nodes (42): FN, fail(), isObj(), item(), LogFile, optNum(), parseLogFile(), parseProgramFile() (+34 more)

### Community 8 - "Sync, Local DB and Live Hub"
Cohesion: 0.11
Nodes (40): L, SIMPLE_TABS, checkUpdate(), syncSystemBars(), startLiveNotice(), dismissNotice(), markSeen(), noticesOf() (+32 more)

### Community 9 - "Sample Data and Catalog"
Cohesion: 0.08
Nodes (44): Example, EXAMPLES, Faq, FAQS, GROUPS, MICRO, RULE, START (+36 more)

### Community 10 - "Lever Tool"
Cohesion: 0.12
Nodes (41): getLang(), BUILT, checkFormula(), compile(), DEFAULT_WARM, DOTS, E1RM_LABEL, E1RM_TEXT (+33 more)

### Community 11 - "Body Log and Charts"
Cohesion: 0.09
Nodes (42): setLang(), Account, ApiError, loadAuth(), saveAuth(), setToken(), KINDS, LedgerDB (+34 more)

### Community 12 - "Library, Machines and RepMax"
Cohesion: 0.07
Nodes (37): addr(), Advert, be16(), C0_PROPS, echoes(), EUFY_FINAL, hex(), le16() (+29 more)

### Community 13 - "Simple Mode and Settings"
Cohesion: 0.09
Nodes (31): curve(), LEVER_DEFAULT, LEVER_PRESETS, loadFor(), Pt, rad(), raw(), summarize() (+23 more)

### Community 14 - "Account, Admin and API Client"
Cohesion: 0.05
Nodes (34): a, all8, back, base, dbl, dirty, eight, file (+26 more)

### Community 15 - "Coach Client View"
Cohesion: 0.06
Nodes (38): src/lib/barpath.ts (Tracker), Plate Colour Rule, Tabular Rule (tabular numerals), Roboto Variable typography system, Volume track component, First deploy checklist (gh, wrangler, secrets), Known gaps, Phase 2: sync, auth, coach view, history import (+30 more)

### Community 16 - "Docs: Product and Bar Path"
Cohesion: 0.12
Nodes (33): addDays(), Added, alias(), cleanSchedule(), compact(), cycleOf(), dayIndex(), dayNo() (+25 more)

### Community 17 - "Lever Path and Joints"
Cohesion: 0.18
Nodes (30): addMonths(), addWorkout(), byDate(), CalInput, Entry, googleLink(), putPlanned(), remove() (+22 more)

### Community 18 - "Bar Path Tracker"
Cohesion: 0.09
Nodes (27): CAT, CatEntry, POOL, activateProgram(), Library, buildFitNotes(), CAT_MUSCLE, dayNum() (+19 more)

### Community 19 - "Calendar Tests"
Cohesion: 0.06
Nodes (33): Buttons, Colors, Components, Design System: Ledger, Do:, Do's and Don'ts, Don't:, Elevation & Depth (+25 more)

### Community 20 - "Formulas and Scoring"
Cohesion: 0.17
Nodes (27): LiveNotice, liveSession(), noticeKey(), where(), phoneWeekday(), AppUpdate, beep(), buzz() (+19 more)

### Community 21 - "Live Pose Angles"
Cohesion: 0.17
Nodes (25): LIFT_LABEL, LIFTS, effReps(), Formulas, POLY(), score(), bestE1rm(), fmtW() (+17 more)

### Community 22 - "Programs and Templates"
Cohesion: 0.15
Nodes (26): Pt, JointId, angDiff(), at(), JointFrame, jointProfile(), leverCsv(), LeverGeo (+18 more)

### Community 23 - "FitNotes Import"
Cohesion: 0.14
Nodes (26): LIFT_NAME, Generated, TEMPLATES, mergeBody(), EMPTY, Schedule, FnSummary, moveGroup() (+18 more)

### Community 24 - "Builder Schedule Layout"
Cohesion: 0.14
Nodes (29): roundOrder(), runs(), openLearn(), PLATE_COLORS, plateLoad(), warmups(), pickVariant(), variantOf() (+21 more)

### Community 25 - "Reminders"
Cohesion: 0.17
Nodes (23): anchorOf(), entriesBetween(), isRolling(), planned(), todayISO(), blockSec(), newBlock(), Phase (+15 more)

### Community 26 - "Calendar View"
Cohesion: 0.14
Nodes (20): angle3(), AngleRep, bestSide(), idx(), jointAngle(), JOINTS, LM, P3 (+12 more)

### Community 27 - "Lever Path Tests"
Cohesion: 0.19
Nodes (21): Data, changed(), listener(), Adjustment, BarPathRec, BodyLog, BodyWeight, ExerciseDef (+13 more)

### Community 28 - "Set Expansion and RIR"
Cohesion: 0.09
Nodes (20): a, b, chk, F, flat, fr, g, gm (+12 more)

### Community 29 - "Mealcost and Samples"
Cohesion: 0.15
Nodes (17): acc(), desc(), L(), linear(), lp(), main(), Maxes, Program (+9 more)

### Community 30 - "Coach Calendar"
Cohesion: 0.22
Nodes (17): toGray(), LiveSample, pairSamples(), rate(), resistanceByRom(), RomPoint, ScaleReading, SCALES (+9 more)

### Community 31 - "Volume and Progression"
Cohesion: 0.13
Nodes (15): addDays(), rng(), SAMPLE_OPTS(), sampleYear(), START, Year, DAYS, Opts (+7 more)

### Community 32 - "Log Sheet and Session View"
Cohesion: 0.18
Nodes (12): Gray, Circle, detectPlates(), fitCircle(), y, PlateMark, Line, paintMarks() (+4 more)

### Community 33 - "Live Resistance"
Cohesion: 0.21
Nodes (8): Analysis, analyze(), smooth(), Tracker, useClip(), BarPathTool(), TAGS, TechSheet()

### Community 34 - "Machines Data"
Cohesion: 0.13
Nodes (10): cur, cur2, hack, lib, mesos, prs, prs2, r (+2 more)

### Community 35 - "Coach Inbox and Assignments"
Cohesion: 0.15
Nodes (8): a, closed, full, n, r, t, tn, untouched

### Community 36 - "Program Generator Pool"
Cohesion: 0.18
Nodes (9): a, b, big, c, e, frame(), rnd(), small (+1 more)

### Community 37 - "Detect Tests"
Cohesion: 0.26
Nodes (9): cap(), MergePart, MergeResult, mergeVariants(), suggestMerges(), uid(), words(), MergeVariations() (+1 more)

### Community 38 - "Superset Groups"
Cohesion: 0.17
Nodes (11): Accessibility & Inclusion, Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product (+3 more)

### Community 39 - "Cycle and Planned Dates"
Cohesion: 0.2
Nodes (9): D1Database, D1PreparedStatement, D1Result, DurableObjectNamespace, DurableObjectState, DurableObjectStub, Env, Mailer (+1 more)

### Community 40 - "Date Helpers"
Cohesion: 0.2
Nodes (9): Accounts, sync and coaching, Deploy and updates, Features, Ledger, Programs, records and bar path, Rotations and A/B days, Run, Running it with real clients (+1 more)

### Community 41 - "Cloudflare Env Types"
Cohesion: 0.2
Nodes (9): code:block1 (gh repo create LeonLester/ledger --public --source . --push), code:block2 (gh secret set CLOUDFLARE_ACCOUNT_ID), Conventions, Do this, in order, Known gaps, Ledger handoff, Phase 2, not started, State (+1 more)

### Community 42 - "Volume Plan Ramps"
Cohesion: 0.33
Nodes (8): MyoCfg, parseReps(), repsLabel(), repsText(), setsLine(), setsSummary(), SPLIT, parseSets()

### Community 43 - "Program Tests"
Cohesion: 0.24
Nodes (7): bwAt(), Pr, PrKind, Row, sessionPrs(), orderKey(), kinds()

### Community 44 - "Calendar Placement"
Cohesion: 0.46
Nodes (7): connectMealcost(), disconnectMealcost(), load(), save(), Saved, soon(), syncMealcost()

### Community 45 - "Design Rules: Flat and Tonal"
Cohesion: 0.38
Nodes (4): h(), log(), ok(), t

### Community 46 - "Design Rules: Accent and Supersets"
Cohesion: 0.33
Nodes (6): One Accent Rule, Plate Blue single accent (#2f6bff), Rest timer bar component, Superset frame and letter badge, Rest timer with notification, Supersets with A1/B2 letters

### Community 47 - "Order Tests"
Cohesion: 0.33
Nodes (4): Flat-By-Default Rule (no resting shadows), The Programming Sheet (creative north star), Five-step tonal surface ladder, Project conventions (no emojis, no em dashes)

### Community 49 - "Durable Object Hub"
Cohesion: 0.5
Nodes (4): src/lib/pr.ts, Mealcost app bodyweight link, PR engine (records checks), Progress: Trends, Strength, Records

## Knowledge Gaps
- **402 isolated node(s):** `good`, `g`, `wrapped`, `thanos`, `t` (+397 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `useStore` connect `Auth and Point Picker` to `Client Notes and Vault Sync`, `Train, Cardio and Timed Sessions`, `Program Files and Links`, `BLE Fitness Machine Scale`, `Learn Content and i18n`, `Sync, Local DB and Live Hub`, `Sample Data and Catalog`, `Lever Tool`, `Simple Mode and Settings`, `Lever Path and Joints`, `Formulas and Scoring`, `Live Pose Angles`, `Programs and Templates`, `FitNotes Import`, `Builder Schedule Layout`, `Reminders`, `Lever Path Tests`, `Mealcost and Samples`, `Live Resistance`, `Detect Tests`, `Calendar Placement`?**
  _High betweenness centrality (0.087) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `handle()` (e.g. with `back` and `link()`) actually correct?**
  _`handle()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `good`, `g`, `wrapped` to the rest of the system?**
  _402 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Client Notes and Vault Sync` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Train, Cardio and Timed Sessions` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Auth and Point Picker` be split into smaller, more focused modules?**
  _Cohesion score 0.07 - nodes in this community are weakly interconnected._
- **Should `Program Files and Links` be split into smaller, more focused modules?**
  _Cohesion score 0.07 - nodes in this community are weakly interconnected._