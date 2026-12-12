# Handoff log

Append-only, newest at the bottom. One line per merge or blocker:
`YYYY-MM-DD HH:MM | Cloud or PC | Task N | merged / blocked / note | details`

2026-12-12 | Cloud | — | note | Repo set up with spec, plan and coordination rules. Cloud starts Task 1.
2026-12-12 12:11 | Cloud | Task 1 | merged | Plugin package, registration in bootstrap.ts, scene-stored state (7 tests). PC: run a full `bun install` (updates bun.lock with the apps/editor dependency) and commit it, then do Task 1 Step 5's live check (Renovation panel in the sidebar, Budget in the view picker).
2026-12-12 12:13 | Cloud | Task 2 | merged | roomQuantities(nodes) in src/quantities.ts (5 tests). PC: the in-app check (4.10 × 3.10 m room → 12.00 m²) is yours.
2026-12-12 12:15 | Cloud | Task 3 | merged | flooringLines, unitsFor, defaultQuery (src/flooring.ts), TOOL_NAMES and FLOORING_TOOLS (src/tools.ts); 13 tests. No door-bar line is emitted when no doorway needs one.
2026-12-12 12:16 | Cloud | Task 4 | merged | parseCoverage, pricePence, normaliseResult, unitPricePence, lineCostPence, isStale, coverageKindFor (src/pricing/normalise.ts); 15 tests.
2026-12-12 12:18 | Cloud | Task 5 | merged | src/server/serpapi.ts (export @renovation/pascal-plugin/server), routes apps/editor/app/api/prices{,/usage}/route.ts, browser client src/pricing/client.ts; 16 tests. PC: type-check apps/editor and run the curl check (no key → {"error":"no-key"}).
2026-12-12 12:20 | Cloud | Task 6 | merged | budgetSummary, budgetCsv, shoppingListByRetailer (src/budget.ts); 9 tests. Cloud tasks 1–6 are all in: 65 tests passing in packages/plugin-renovation.
2026-12-12 12:20 | Cloud | note | For PC: (1) updateRenovation throws when a change breaks the schema — catch it in the UI and show a message; (2) memoise useDerived on scene changes, since roomQuantities runs a wall union per room; (3) after Task 10, run the whole-branch final review.
2026-12-12 12:43 | PC | Task 1 | merged | bun.lock now lists @renovation/pascal-plugin for apps/editor (verified with bun install --frozen-lockfile); 65 package tests, check-types and check pass. Note: this PC session runs in a cloud container (no .env key, no WebGPU browser); live checks are done in headless Chromium where possible.
2026-12-12 13:04 | PC | Task 7 | merged | Renovation panel: Rooms (measured area/perimeter, ≈ when approximate, spec picker, area/perimeter overrides), flooring spec editor, Defaults; useDerived() in src/derived.ts (room geometry reused when only the state holder changed). 67 package tests, check-types, check pass. In-app: room drawn, spec assigned, each Ctrl+Z reverses one change.
2026-12-12 13:10 | PC | Task 8 | merged | Shopping section: search location, per-line query + Search (one request per click, stored as lastSearch), results sorted by unit price (no coverage last, coverage entry before choosing), Choose/Pin (max 3)/Unpin, manual products, stale price + Refresh, usage counter (amber when warn, hidden when unreadable), one message per PriceErrorCode. 71 package tests, check-types, check pass. In-app without a key: Search shows the no-key message.
