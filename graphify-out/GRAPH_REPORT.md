# Graph Report - ledger-app  (2026-12-12)

## Corpus Check
- 155 files · ~169,473 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1513 nodes · 3667 edges · 73 communities (66 shown, 7 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 52 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `89255e07`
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
- [[_COMMUNITY_Community 64|Community 64]]
- [[_COMMUNITY_Community 65|Community 65]]
- [[_COMMUNITY_Community 66|Community 66]]
- [[_COMMUNITY_Community 67|Community 67]]

## God Nodes (most connected - your core abstractions)
1. `useStore` - 110 edges
2. `handle()` - 53 edges
3. `useSync` - 23 edges
4. `Seg()` - 22 edges
5. `api()` - 20 edges
6. `syncNow()` - 18 edges
7. `useData()` - 18 edges
8. `Sheet()` - 17 edges
9. `Meso` - 16 edges
10. `enterAccount()` - 16 edges

## Surprising Connections (you probably didn't know these)
- `handle()` --calls--> `put()`  [INFERRED]
  worker/index.ts → scripts/test-vaultsync.mjs
- `handle()` --calls--> `get()`  [INFERRED]
  worker/index.ts → scripts/test-vaultsync.mjs
- `handle()` --calls--> `link()`  [INFERRED]
  worker/index.ts → src/ui/Admin.tsx
- `Coach accounts, clients and feedback` --semantically_similar_to--> `Users: Coach Leonidas, clients, other coaches`  [INFERRED] [semantically similar]
  README.md → PRODUCT.md
- `handle()` --calls--> `back`  [INFERRED]
  worker/index.ts → scripts/test-calendar.mjs

## Hyperedges (group relationships)
- **Offline-first sync architecture** — readme_offline_first, readme_outbox_sync, worker_index, readme_d1_database, readme_hub_durable_object [EXTRACTED 0.95]
- **Build, deploy and release pipeline** — readme_deploy_pipeline, readme_android_pipeline, readme_staging, wrangler [EXTRACTED 0.95]
- **Ledger design rules** — design_plate_colour_rule, design_one_accent_rule, design_swatch_rule, design_tabular_rule, design_no_nested_card_rule, design_flat_by_default [EXTRACTED 0.95]

## Communities (73 total, 7 thin omitted)

### Community 0 - "Client Notes and Vault Sync"
Cohesion: 0.05
Nodes (50): FN, openLink(), fail(), isObj(), item(), LogFile, optNum(), parseLogFile() (+42 more)

### Community 1 - "Train, Cardio and Timed Sessions"
Cohesion: 0.06
Nodes (46): Example, EXAMPLES, Faq, FAQS, GROUPS, MICRO, RULE, START (+38 more)

### Community 2 - "Auth and Point Picker"
Cohesion: 0.04
Nodes (46): a, armed, base, bwHist, ctx, cur, d, dated() (+38 more)

### Community 3 - "Program Files and Links"
Cohesion: 0.06
Nodes (43): LiveNotice, liveSession(), noticeKey(), where(), a, closed, full, n (+35 more)

### Community 4 - "BLE Fitness Machine Scale"
Cohesion: 0.09
Nodes (40): ALL_METRICS, BlockResult, CARDIO_MODES, lastResult(), MetricKey, METRICS, modeOf(), num() (+32 more)

### Community 5 - "Learn Content and i18n"
Cohesion: 0.1
Nodes (43): Account, api(), ApiError, loadAuth(), saveAuth(), setToken(), LedgerDB, openDb() (+35 more)

### Community 6 - "Progress and Strength Charts"
Cohesion: 0.07
Nodes (38): Run, SIMPLE_TABS, useAdvanced, useShowAdvanced(), db, setAfterPull(), unreadCount(), useSync (+30 more)

### Community 7 - "Worker API and Calendar Feeds"
Cohesion: 0.07
Nodes (37): addr(), Advert, be16(), C0_PROPS, echoes(), EUFY_FINAL, hex(), le16() (+29 more)

### Community 8 - "Sync, Local DB and Live Hub"
Cohesion: 0.1
Nodes (43): back, reps, ADMINS, auth(), b64(), clean(), coachCalendarOf(), coachEventsOf() (+35 more)

### Community 9 - "Sample Data and Catalog"
Cohesion: 0.08
Nodes (32): AREAS, BODY_FIELDS, BODY_KEYS, BodyField, BodyKey, change(), FIELD, isActive() (+24 more)

### Community 10 - "Lever Tool"
Cohesion: 0.1
Nodes (38): addDays(), Added, addMonths(), alias(), cleanSchedule(), compact(), dayIndex(), dayNo() (+30 more)

### Community 11 - "Body Log and Charts"
Cohesion: 0.09
Nodes (30): ClientNote, NOTE_SECTIONS, SECTION_KEYS, body(), cell(), clientMarkdown(), day(), indexNote() (+22 more)

### Community 12 - "Library, Machines and RepMax"
Cohesion: 0.06
Nodes (38): src/lib/barpath.ts (Tracker), Plate Colour Rule, Tabular Rule (tabular numerals), Roboto Variable typography system, Volume track component, First deploy checklist (gh, wrangler, secrets), Known gaps, Phase 2: sync, auth, coach view, history import (+30 more)

### Community 13 - "Simple Mode and Settings"
Cohesion: 0.1
Nodes (29): Pt, JointId, angDiff(), at(), JointFrame, jointProfile(), leverCsv(), LeverGeo (+21 more)

### Community 14 - "Account, Admin and API Client"
Cohesion: 0.11
Nodes (24): CAT, Generated, activateProgram(), Library, defaultIncrement(), uid(), Reminder, Data (+16 more)

### Community 15 - "Coach Client View"
Cohesion: 0.11
Nodes (26): getLang(), addWorkout(), anchorOf(), byDate(), CalInput, cycleOf(), Entry, isRolling() (+18 more)

### Community 16 - "Docs: Product and Bar Path"
Cohesion: 0.12
Nodes (21): useMealcost, useStore, SessionsEditor(), CalendarLink(), Fold(), MODE_NAMES, ModeMenu(), MODES (+13 more)

### Community 17 - "Lever Path and Joints"
Cohesion: 0.12
Nodes (25): esc(), ics(), todayISO(), cleanCount(), cleanMins(), CoachEvent, coachEventLines(), coachFeed() (+17 more)

### Community 18 - "Bar Path Tracker"
Cohesion: 0.07
Nodes (26): EMPTY, a, all8, base, dirty, eight, file, grid (+18 more)

### Community 19 - "Calendar Tests"
Cohesion: 0.07
Nodes (29): Buttons, Colors, Components, Design System: Ledger, Do:, Do's and Don'ts, Don't:, Elevation & Depth (+21 more)

### Community 20 - "Formulas and Scoring"
Cohesion: 0.13
Nodes (23): effReps(), bestE1rm(), isMyo(), kgLoad(), MyoCfg, PLATE_COLORS, setCredit(), topSet() (+15 more)

### Community 21 - "Live Pose Angles"
Cohesion: 0.14
Nodes (20): angle3(), AngleRep, bestSide(), idx(), jointAngle(), JOINTS, LM, P3 (+12 more)

### Community 22 - "Programs and Templates"
Cohesion: 0.13
Nodes (20): fmtW(), unitLabel(), extraLoad(), Fit, fitOf(), RepRow, repTable(), resFit() (+12 more)

### Community 23 - "FitNotes Import"
Cohesion: 0.16
Nodes (25): norm(), parseNote(), scheduled(), applyNote(), branch(), clientsOf(), ensureRows(), gh() (+17 more)

### Community 24 - "Builder Schedule Layout"
Cohesion: 0.12
Nodes (20): buildFitNotes(), CAT_MUSCLE, dayNum(), FnBuild, FnParse, FnRow, FnSummary, muscleFor() (+12 more)

### Community 25 - "Reminders"
Cohesion: 0.13
Nodes (20): acc(), desc(), L(), linear(), lp(), main(), Maxes, Program (+12 more)

### Community 26 - "Calendar View"
Cohesion: 0.12
Nodes (22): BUILT, checkFormula(), compile(), DEFAULT_WARM, DOTS, E1RM_TEXT, E1rmKey, est1rm() (+14 more)

### Community 27 - "Lever Path Tests"
Cohesion: 0.14
Nodes (15): Analysis, analyze(), Gray, smooth(), toGray(), Tracker, frame(), BarPathRec (+7 more)

### Community 28 - "Set Expansion and RIR"
Cohesion: 0.09
Nodes (20): a, b, chk, F, flat, fr, g, gm (+12 more)

### Community 29 - "Mealcost and Samples"
Cohesion: 0.14
Nodes (15): diffSets(), rampTargets(), suggestSets(), volumeOf(), Weights, Mode, PlanItem, PlanSession (+7 more)

### Community 30 - "Coach Calendar"
Cohesion: 0.13
Nodes (16): BYDAY, DAY_NAMES, isDue(), KINDS, lastFire(), p2(), parseDays(), phoneWeekday() (+8 more)

### Community 31 - "Volume and Progression"
Cohesion: 0.12
Nodes (16): SplitRow, pumpLabels, blank(), BuilderForm(), BuilderProps, DraftState, evenSplit(), ExerciseEditor (+8 more)

### Community 32 - "Log Sheet and Session View"
Cohesion: 0.11
Nodes (18): exHistory(), lastLog(), sortSessions(), ClientView, useViewing, Assign(), CLIENT_TABS, ClientDetail() (+10 more)

### Community 33 - "Live Resistance"
Cohesion: 0.13
Nodes (16): addDays(), rng(), SAMPLE_OPTS(), sampleYear(), START, Year, DAYS, Opts (+8 more)

### Community 34 - "Machines Data"
Cohesion: 0.15
Nodes (15): CatEntry, LIFT_LABEL, LIFT_NAME, LIFTS, POOL, bwAt(), Pr, PR_LABEL (+7 more)

### Community 35 - "Coach Inbox and Assignments"
Cohesion: 0.17
Nodes (16): coarse(), CONTRIB, RULES, suggestContrib(), e1(), effectiveSessions(), feedbackDelta(), mrvFor() (+8 more)

### Community 36 - "Program Generator Pool"
Cohesion: 0.14
Nodes (14): LEVER_DEFAULT, LEVER_PRESETS, Pt, rad(), raw(), Summary, torque(), base (+6 more)

### Community 37 - "Detect Tests"
Cohesion: 0.15
Nodes (12): curve(), summarize(), EVERYTHING, f1(), Go, Landing(), LoggerDemo(), MachineDemo() (+4 more)

### Community 38 - "Superset Groups"
Cohesion: 0.18
Nodes (12): ALL_BRANDS, MACHINE_NAMES, MACHINES, SETUP_NAMES, variantText(), MachineVariant, SetupItem, BW_SHARES (+4 more)

### Community 39 - "Cycle and Planned Dates"
Cohesion: 0.18
Nodes (11): E1RM_LABEL, Formulas, warmups(), BarChart(), COLORS, MultiChart(), Series, Trends() (+3 more)

### Community 40 - "Date Helpers"
Cohesion: 0.19
Nodes (11): Circle, detectPlates(), fitCircle(), y, PlateMark, paintMarks(), PickSource, PickValue (+3 more)

### Community 41 - "Cloudflare Env Types"
Cohesion: 0.2
Nodes (12): LiveSample, pairSamples(), rate(), resistanceByRom(), RomPoint, ScaleReading, SCALES, startScaleScan() (+4 more)

### Community 42 - "Volume Plan Ramps"
Cohesion: 0.17
Nodes (10): loadFor(), DecBox(), LineChart(), useView(), f1(), LeverSheet(), LeverTool(), Library() (+2 more)

### Community 43 - "Program Tests"
Cohesion: 0.22
Nodes (11): made(), remember(), startAssignment(), Assignment, deleteMessage(), sendMessage(), CoachInbox(), Msg() (+3 more)

### Community 44 - "Calendar Placement"
Cohesion: 0.18
Nodes (9): plateLoad(), pickVariant(), variantOf(), withVariant(), ExerciseEditor, LeverSheet, MachineSheet, PlateCalc() (+1 more)

### Community 45 - "Design Rules: Flat and Tonal"
Cohesion: 0.18
Nodes (9): a, b, big, c, e, frame(), rnd(), small (+1 more)

### Community 46 - "Design Rules: Accent and Supersets"
Cohesion: 0.36
Nodes (11): joinPrev(), L, layout(), linkPrev(), moveGroup(), parseLetter(), prefix(), relabel() (+3 more)

### Community 47 - "Order Tests"
Cohesion: 0.17
Nodes (11): Accessibility & Inclusion, Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product (+3 more)

### Community 48 - "Error Boundary"
Cohesion: 0.24
Nodes (10): distFit(), r1(), PROG_INFO, DEFAULT_RIR_TYPES, MechSpec, ProgKind, BW_SHARES, ExerciseEditor() (+2 more)

### Community 49 - "Durable Object Hub"
Cohesion: 0.2
Nodes (9): D1Database, D1PreparedStatement, D1Result, DurableObjectNamespace, DurableObjectState, DurableObjectStub, Env, Mailer (+1 more)

### Community 50 - "Bar Path Tracker Class"
Cohesion: 0.2
Nodes (6): added, db, get(), md, put(), sql

### Community 51 - "Email Key"
Cohesion: 0.2
Nodes (9): Accounts, sync and coaching, Deploy and updates, Features, Ledger, Programs, records and bar path, Rotations and A/B days, Run, Running it with real clients (+1 more)

### Community 52 - "PR Engine and Progress Docs"
Cohesion: 0.2
Nodes (9): code:block1 (gh repo create LeonLester/ledger --public --source . --push), code:block2 (gh secret set CLOUDFLARE_ACCOUNT_ID), Conventions, Do this, in order, Known gaps, Ledger handoff, Phase 2, not started, State (+1 more)

### Community 53 - "Swatches and Library Docs"
Cohesion: 0.33
Nodes (7): expand(), expandLayouts(), Row, typed(), rirForType(), setsForWeek(), RirType

### Community 54 - "Privacy Notice"
Cohesion: 0.25
Nodes (6): Admin(), Inv, link(), Overview, Req, U

### Community 55 - "Layout Rules"
Cohesion: 0.46
Nodes (7): connectMealcost(), disconnectMealcost(), load(), save(), Saved, soon(), syncMealcost()

### Community 56 - "Vite Config"
Cohesion: 0.38
Nodes (4): h(), log(), ok(), t

### Community 57 - "Web Build Script"
Cohesion: 0.33
Nodes (4): Flat-By-Default Rule (no resting shadows), The Programming Sheet (creative north star), Five-step tonal surface ladder, Project conventions (no emojis, no em dashes)

### Community 58 - "Mediapipe Copy"
Cohesion: 0.33
Nodes (6): One Accent Rule, Plate Blue single accent (#2f6bff), Rest timer bar component, Superset frame and letter badge, Rest timer with notification, Supersets with A1/B2 letters

### Community 61 - "Community 61"
Cohesion: 0.4
Nodes (5): convertLayout(), cycleDays(), layoutDays(), spread(), SplitEditor()

### Community 63 - "Community 63"
Cohesion: 0.5
Nodes (4): src/lib/pr.ts, Mealcost app bodyweight link, PR engine (records checks), Progress: Trends, Strength, Records

## Knowledge Gaps
- **414 isolated node(s):** `good`, `g`, `wrapped`, `thanos`, `t` (+409 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `useStore` connect `Docs: Product and Bar Path` to `Train, Cardio and Timed Sessions`, `Program Files and Links`, `BLE Fitness Machine Scale`, `Progress and Strength Charts`, `Sample Data and Catalog`, `Body Log and Charts`, `Simple Mode and Settings`, `Account, Admin and API Client`, `Coach Client View`, `Lever Path and Joints`, `Programs and Templates`, `Reminders`, `Calendar View`, `Lever Path Tests`, `Mealcost and Samples`, `Coach Calendar`, `Volume and Progression`, `Log Sheet and Session View`, `Machines Data`, `Coach Inbox and Assignments`, `Superset Groups`, `Volume Plan Ramps`, `Program Tests`, `Calendar Placement`, `Error Boundary`, `Privacy Notice`, `Layout Rules`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Why does `Seg()` connect `Docs: Product and Bar Path` to `Log Sheet and Session View`, `Train, Cardio and Timed Sessions`, `Machines Data`, `BLE Fitness Machine Scale`, `Learn Content and i18n`, `Detect Tests`, `Cycle and Planned Dates`, `Sample Data and Catalog`, `Volume Plan Ramps`, `Calendar Placement`, `Simple Mode and Settings`, `Coach Client View`, `Error Boundary`, `Live Pose Angles`, `Reminders`, `Lever Path Tests`, `Mealcost and Samples`, `Volume and Progression`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `handle()` (e.g. with `back` and `link()`) actually correct?**
  _`handle()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `good`, `g`, `wrapped` to the rest of the system?**
  _414 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Client Notes and Vault Sync` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Train, Cardio and Timed Sessions` be split into smaller, more focused modules?**
  _Cohesion score 0.06 - nodes in this community are weakly interconnected._
- **Should `Auth and Point Picker` be split into smaller, more focused modules?**
  _Cohesion score 0.04 - nodes in this community are weakly interconnected._