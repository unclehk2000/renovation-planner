# Renovation planner design spec

Dec 12, 2026 · @michael

## Purpose

A personal renovation planner that runs locally on the owner's PC, built on a fork of [Pascal Editor](https://github.com/pascalorg/editor), with [3D New Era AI](https://github.com/3dneweraai/3d-new-era-ai) as the furniture workshop. It turns a drawn floor plan into quantities, a priced shopping list and a running budget for each stage of the renovation. The stages follow the order of the real work:

1. Replace carpets with wood flooring (first, and needed soonest).
2. Paint selected rooms.
3. Furnish: buy furniture, or design and build it.
4. Replace the kitchen.

Existing planners stop at the picture. HomeByMe and IKEA Kreativ show rooms in 3D but do not cost the job. Paid design services such as [Westwing Premium](https://www.westwing.co.uk/p/designservice/) (£199 per room) produce a shopping list but no DIY quantities. The owner has a Design and Technology background (WJEC) and also wants the making side: design a piece of furniture and get the parts, materials and tools needed to build it.

Success means that, before buying anything for a stage, the app answers three questions from the owner's own plan: how much is needed, what it will cost, and where it is cheapest.

## Goals, non-goals, anti-goals

**Goals**

- Per-room quantities from the plan: floor area, perimeter, net wall area, ceiling area.
- Flooring and paint calculators that add waste and round up to whole packs and tins.
- Furniture: buy a priced item, or build from a sized template that outputs a cut list, sheet layout, hardware, tools and build steps.
- Kitchen: a costed run of units, worktops and appliances.
- UK retail prices from Google Shopping (via SerpApi), converted to £/m², £/litre or £/item. Manual link-and-price entry as a fallback.
- One budget, by room and by stage, including VAT, showing the chosen product and its alternatives.
- Runs on the owner's PC; project data stays there.

**Non-goals**

- A free-form sketch-and-extrude CAD interface. Carcass furniture comes from New Era's joinery engine and framed furniture from templates; both give cut lists and 3D models.
- Accounts, sharing, multi-user use, or deploying a public site.
- Structural, electrical or plumbing calculations, and Building Regulations checks.
- Rendering beyond what Pascal already has.
- Buying through the app. There is no checkout and no payment handling.

**Anti-goals** (failure even if the app works)

- Numbers that look precise but are wrong. Every quantity shows its inputs (area, waste %, coverage, coats) and can be overridden.
- Using up the 250 free searches a month. Searches run only when the owner asks and results are cached; there is no background polling.
- A fork that can no longer take upstream fixes. Changes live in new files and in optional fields.
- Scraping retailer websites directly.

## Approaches

The owner chose Pascal Editor as the app, 3D New Era AI as the furniture workshop, and Google Shopping through SerpApi for prices.

| Option | Trade-off | Decision |
| --- | --- | --- |
| Pascal as the app, renovation as a Pascal plugin; New Era alongside for joinery and cut lists | Largest and most active base (MIT, about 25k stars), with rooms, floor finishes, paint, kitchen cabinets, stairs and plugin panels and views; two apps run during furniture work | **Chosen** |
| New Era as the app, with flooring, pricing and budget added in Rust | One desktop app with joinery and quantities built in; smaller project, harder to customise, weaker 3D and kitchen tools | Rejected |
| openPlan3D fork, New Era only for furniture | Least rework of the first plan; weakest base of the three | Superseded |
| Sweet Home 3D with Java plugins | Mature, prices per item; Java plugins, dated UI | Rejected |

The editors are built on different stacks (React and Next.js, Rust, Svelte), so they cannot share one codebase. They connect through Pascal's plugin system, New Era's local MCP and REST interfaces, and code reused under their MIT and Apache licences. [threejs-sims-house-builder](https://github.com/ch-bas/threejs-sims-house-builder) (MIT, React and Three.js) has no plugin system or API, so it contributes ideas and code only: build and furnish modes, furniture sets, procedural floor and wall patterns.

| Price source | Trade-off | Decision |
| --- | --- | --- |
| Google Shopping via [SerpApi](https://serpapi.com/google-shopping-api) | Searches many UK retailers at once; [free plan](https://serpapi.com/pricing) of 250 searches a month, then $25 a month for 1,000 | **Chosen** |
| Product links pasted by hand | Free; the owner does all the finding | Kept as the manual fallback |
| Claude via the Anthropic API, matching like-for-like products | Best at judging similar products; pay per lookup, slower | Possible later upgrade |

## The base: Pascal Editor

Pascal Editor (MIT, last commit 11 Dec 2026) is a local-first 3D building editor built with React 19, Next.js 16, Three.js with WebGPU, Zustand, Zod, Bun 1.4 and Turborepo. `bun install` then `bun dev` runs it at `http://localhost:3002` with no environment variables. It needs a browser with WebGPU, which current Chrome and Edge have.

| Already there | Where |
| --- | --- |
| Scene graph of typed nodes (site, building, level, wall, zone = room, slab, ceiling, door, window, item, cabinet, stair) in metres; every node has a free `metadata` record | `packages/core/src/schema/nodes/` |
| Rooms detected from walls; zone polygons follow wall centre lines | `packages/core/src/lib/space-detection.ts` |
| Room report: footprint area, perimeter, boundary walls, clear floor surface after openings (when a floor plate exists), gross wall surface, volume | `deriveZoneQuantityReport`, `packages/core/src/lib/zone-quantities.ts` |
| Wall bodies as polygons, polygon booleans | `levelWallCover`, `difference`, `area` from `@pascal-app/core` |
| Room floor finishes (including scripted plank and tile layouts), paint regions, wall face finishes | zone `floor.finish` and `floor.script`, `SurfacePaintRegion` |
| Kitchen cabinets: base, wall, drawer, sink, tall, oven tower, dishwasher, fridge, worktops | `packages/nodes/src/cabinet/` |
| Scene store with undo | `useScene.getState().updateNode`, `packages/core/src/store/` |
| Plugins: node packs plus `EditorHostPanel` (side panel) and `EditorHostView` (full pane), registered in `apps/editor/lib/bootstrap.ts` | `wiki/architecture/plugin-authoring.md`; example [plugin-trees](https://github.com/pascalorg/plugin-trees) |
| API routes behind the self-host gate in `apps/editor/proxy.ts` | `apps/editor/app/api/` |
| MCP server with scene tools | `packages/mcp` |

**Rules carried over from the repo's `AGENTS.md` and `DECISIONS.md`**

- Old scenes must still load (E-003).
- Dependencies point core → viewer → editor; the plugin depends on them and nothing depends on the plugin.
- Tests run with `bun test`; checks with `bun run check` and `bun run check-types`.
- Core packages translate UI text through Lingui. The plugin keeps its own English strings in `src/strings.ts`; its folder is outside the repo's literal-string scan.

**Rules for this fork**

- Keep an `upstream` remote and pull fixes from it; never push upstream.
- All renovation code lives in `packages/plugin-renovation`. Outside it, only the registration lines in `bootstrap.ts`, one dependency line in `apps/editor/package.json` and two thin API route files change.

## The workshop: 3D New Era AI

3D New Era AI (Apache-2.0 or MIT, release 3.12.1 on 9 Dec 2026) is a Rust home designer with desktop apps for Windows (Microsoft Store), macOS and Linux. Its joinery engine turns a few parameters into every board with thickness, grooves, clearances and hardware. Its cut list merges equal boards, gives sizes in mm with edge banding, and lays boards out on sheets as DXF. It also counts paint (cheapest can mix), skirting, tiles and wallpaper.

- **Local access:** MCP at `http://127.0.0.1:7878/mcp` with tools including `joinery`, `cabinet`, `cabinet_run`, `wardrobe`, `cut_list`, `export_cut_list` and `quantities`; REST at `/api/home` and `/api/commands`.
- **Coverage:** carcass furniture (cabinets, wardrobes, shelving, worktops, slatted panels, sofas). Tables and bed frames are not in its joinery.

## Architecture of the renovation layer

The layer is one Pascal plugin package: a Renovation side panel, a Budget view, pure calculation modules, and a server module behind two API routes. Data flows one way: Pascal scene → room quantities → shopping lines → priced products → budget.

**Data:** Zod-validated state in `metadata.renovation`, in two places. The site node holds `RenovationState`, the project-wide part. Each zone holds its own room settings (`RoomRenovation`), so they travel with the room when Pascal copies a room or duplicates a floor. Both save, load and undo with the scene, scenes without them load unchanged, and stored data that fails validation is shown as read-only and never overwritten. Pascal's metadata register (`packages/core/src/contracts/reference-inventory.ts`) lists `metadata.renovation` as holding no node ids.

| Part of `RenovationState` | Holds |
| --- | --- |
| `settings` | Default waste %, paint coverage and coats, contingency %, search location (town), stock sizes, stale-after days |
| `flooringSpecs` | Named flooring specs: floor type, lay pattern, pack coverage, underlay built in, subfloor, skirting kept |
| Zone `metadata.renovation` (per room, not in `RenovationState`) | That room's flooring spec id, area and perimeter overrides |
| `products` | Chosen and pinned products: title, retailer, URL, price in pence, unit, coverage per unit, source, `fetchedAt` |
| `choices` (keyed by shopping-line key) | Chosen product, pinned alternatives, query, last search results |
| `ownedTools` | Tools the owner already has, left out of the budget |

**Code** (all in `packages/plugin-renovation/src/` unless stated)

| Path | Does |
| --- | --- |
| `index.ts` | Plugin manifest, `EditorHostPanel` (Renovation) and `EditorHostView` (Budget) |
| `state/` | Schema, defaults, read and undoable update through `useScene` |
| `quantities.ts` | Per-room clear floor area, clear perimeter, doors per room |
| `flooring.ts`, `tools.ts` | Calculators |
| `pricing/` | Result normaliser; browser client for `/api/prices` |
| `budget.ts` | Totals, room split, CSV, shopping list by retailer |
| `server/` | SerpApi Shopping and Account clients, as the server-only export `@renovation/pascal-plugin/server` |
| `workshop/` | New Era bridge (phase 3) |
| `apps/editor/app/api/prices/route.ts`, `.../usage/route.ts` | Thin routes calling `server/` |

**Per-room geometry:** zone polygons follow wall centre lines. Floor area is the report's clear `floorSurface` when available, otherwise the zone minus wall bodies (`difference(footprint, levelWallCover(walls))`). The perimeter is measured on that clear outline. A door belongs to a room when its centre lies on the room's outline.

**API key:** `SERPAPI_KEY` lives in the repo's root `.env` (git-ignored), which `bun dev` loads. Only server code reads it; it never reaches the browser and is never written into scenes or exports.

**Running:** `bun dev` serves Pascal at `http://localhost:3002`. The New Era desktop app runs alongside only for furniture work.

## Module 1: Flooring

For each room chosen for new flooring, the module outputs packs of flooring, underlay, trims, door bars and a tool list, each priced and added to the budget.

**Inputs per room:** floor type (solid wood, engineered wood, laminate, LVT/vinyl), lay pattern (straight, diagonal, herringbone), pack coverage in m², whether underlay is built in, subfloor (timber or concrete), and whether skirting stays on. Rooms can share a spec so one product covers several rooms.

```latex
\text{packs} = \left\lceil \frac{A_{floor} \times (1 + w)}{A_{pack}} \right\rceil
```

| Output | Rule | Default (editable) |
| --- | --- | --- |
| Flooring packs | Formula above, rounded up per product, summed across rooms sharing a product before rounding | Waste w: straight 10%, diagonal 15%, herringbone 15% |
| Underlay rolls | Floor area ÷ roll coverage, rounded up; skipped if underlay is built in | Roll 10 m² |
| Damp-proof membrane | Floor area on concrete subfloors | Off for timber |
| Scotia or beading (m) | Perimeter − door widths, in stock lengths, rounded up; skipped if skirting is removed and refitted | 2.4 m lengths |
| Door bars | One per doorway where the floor type changes between rooms | — |
| Tools | Fixed list per floor type (e.g. tapping block, pull bar, spacers, saw); owned tools excluded | — |

Carpet and gripper removal appears as a task with no cost unless the owner enters one. Every output line shows its working, for example "12.00 m² × 1.10 ÷ 2.22 m² = 5.95 → 6 packs".

**Stairs (an addition; no stairs change in this renovation):** wood cladding is counted per step from Pascal's stair nodes. A straight flight has treads = risers − 1, rise = total rise ÷ risers and going = run ÷ treads. Outputs: tread and riser cladding pieces (stair width × going plus nosing overhang; width × rise), one nosing per tread plus an optional landing nosing, adhesive, and a tool list. Winders on L- and U-shaped stairs are listed as individually cut treads with higher waste. Spiral stairs are entered by hand.

## Module 2: Paint

For each room chosen for painting, the module outputs litres per surface and the cheapest mix of tin sizes, with sundries, priced and added to the budget.

**Surfaces:** walls (net of doors and windows), ceiling (equal to the floor area), and woodwork (skirting length and door frames, optional). Each surface's colour is written to Pascal's wall face or paint region, so the 3D view previews it. Pascal's gross wall surface and New Era's paint count serve as cross-checks.

```latex
\text{litres} = \frac{A_{surface} \times \text{coats}}{\text{coverage (m}^2\text{/L)}}
```

| Output | Rule | Default (editable) |
| --- | --- | --- |
| Litres per surface | Formula above | 2 coats; 12 m²/L for emulsion, or the product's stated coverage |
| Extra coat | Added for a strong colour change or a mist coat on new plaster | Off |
| Tins | Cheapest combination of the product's tin sizes that covers the litres; rooms sharing a colour and product are pooled first | Sizes from the product, e.g. 2.5 L, 5 L, 10 L |
| Sundries | Filler, sandpaper, masking tape, dust sheets, rollers, tray, brushes; the owner ticks what is needed | — |

## Module 3: Furniture, buy or build

Each piece of furniture is either bought (a catalogue item with a priced product) or built from a sized template that produces everything needed to make it.

**Buy:** place a Pascal item and attach a product; the budget line holds the price.

**Build carcass furniture** (cabinets, wardrobes, shelving, worktops): the plugin sends the piece's parameters to New Era's joinery engine over its local MCP connection. It brings back the cut list (CSV), sheet layouts (DXF) and the model (GLB), which is placed in the Pascal room as an item.

**Build framed furniture** (tables, bed frames): New Era has no generator for these, so the plugin carries its own sized templates. Whether those templates use Open CASCADE through replicad (which adds STEP export) is decided in the phase 3 plan.

| Output | Content |
| --- | --- |
| 3D model | GLB from New Era or the plugin's template, placed in the room at the chosen size |
| Cut list | Part, quantity, length × width × thickness (mm), material, grain direction, edge banding; CSV |
| Sheet layout | Parts nested on 2440 × 1220 mm sheets with saw kerf, honouring grain; DXF; gives sheets to buy |
| Timber lengths | Linear parts packed into stock lengths (e.g. 2.4 m, 3.0 m); gives lengths to buy |
| Hardware | From New Era's build, or per template |
| Tools | Derived from operations and joints (table below); owned tools excluded |
| Build steps | Ordered steps: cut, mark, joint, dry fit, glue up, finish |

| Operation or joint | Tools suggested |
| --- | --- |
| Sheet cutting | Circular saw or track saw, straightedge, clamps |
| Timber cross-cuts | Mitre saw or tenon saw, combination square |
| Pocket screws | Pocket-hole jig, drill/driver |
| Dowels | Dowelling jig, drill, dowel centres |
| Housing joints | Router with straight bit, guide |
| Mortise and tenon | Mortise chisel or router, tenon saw, marking gauge |
| Edge banding | Iron, edge trimmer |
| Finishing | Sander, abrasives, brush or cloth |

Sheet and timber products are priced through the same pricing module as flooring and paint.

## Module 4: Kitchen

The kitchen comes last. It is laid out with Pascal's own cabinets and costed by the plugin.

**Scope:** Pascal cabinet runs (base, wall, drawer, sink, tall, oven tower) and appliances (dishwasher, fridge, cooktop) along chosen walls. Defaults follow common UK sizes and are editable: unit widths 300–1000 mm, 720 mm carcass height, 600 mm worktop depth.

**Outputs:** unit list, worktop lengths in stock sizes (3.0 m and 4.1 m) with cuts and joints, plinth, end panels, handles, sink and tap, splashback area in m², all priced into the budget.

**Built rather than bought:** a run of units goes to New Era's `cabinet_run` for boards, cut list and sheet layouts, like other carcass furniture.

## Pricing and budget

Prices come from Google Shopping through SerpApi, one search per request the owner makes, cached locally. [SerpApi's free plan](https://serpapi.com/pricing) allows 250 searches a month.

**Request** ([API reference](https://serpapi.com/google-shopping-api)): `engine=google_shopping`, `q`, `gl=uk`, `hl=en-gb`, `google_domain=google.co.uk`, `location` (the owner's town, from settings), optional `min_price` / `max_price`, `sort_by=1` (price low to high). Each request returns the first page, about 40 items; there is no pagination.

**Fields used from `shopping_results`:** `title`, `source` (retailer), `price`, `extracted_price`, `product_link`, `thumbnail`, `delivery`, `rating`, `reviews`, `product_id`.

**Search flow**

1. The owner opens a shopping line (e.g. "Living room flooring").
2. The app proposes a query from the spec (e.g. "14mm engineered oak flooring"); the owner can edit it.
3. One search runs through `/api/prices`.
4. Results are normalised: pack coverage (m²), volume (L) or length (m) is parsed from the title; where parsing fails, the owner types it in. Each result gets a unit price (£/m², £/L, £/item).
5. Results are shown sorted by unit price, with retailer, delivery and link.
6. The owner picks one as chosen and can pin up to three alternatives.

**Rules**

- Searches run only on an explicit action: no background refresh, no automatic re-search.
- Results are cached with `fetchedAt`; a price older than 7 days shows as stale, with a one-search refresh button.
- The app reads searches used and left from SerpApi's Account API, which is free and does not use up searches, and warns when 50 or fewer are left (200 of 250 used).
- Results not priced in £ are discarded; the first real search must confirm that `gl=uk` returns pounds.
- Manual fallback: paste a product URL with its price and coverage.

**Budget:** lines grouped by stage (Flooring, Paint, Furniture, Kitchen) and by room. It shows totals including VAT, a contingency (default 10%), and the difference between each chosen product and its cheapest alternative. Owned tools are excluded. Export as CSV, and as a printable shopping list grouped by retailer.

## Build order and acceptance tests

The phases follow the renovation, so each one is usable before the next starts. Pricing and the budget are built in phase 1 because flooring needs them.

The tests use one synthetic room: wall centre lines 4.10 × 3.10 m with 0.10 m walls (4.00 × 3.00 m inside), 2.40 m walls, one 0.80 × 2.00 m door, one 1.20 × 1.20 m window.

| Phase | Delivers | Done when |
| --- | --- | --- |
| 0. Setup | Pascal fork runs locally; `upstream` remote; `packages/plugin-renovation` registered with an empty Renovation panel and Budget view; `SERPAPI_KEY` in `.env` | `bun run check`, `bun run check-types` and `bun test` pass; a scene with renovation state saves, reloads and undoes unchanged |
| 1. Flooring, pricing, budget | Room quantities, flooring calculator, `/api/prices`, normaliser, shopping list, budget view | Test room gives 12.00 m² floor and a 14.00 m clear perimeter; 6 packs at 2.22 m² and 10% waste, 13.20 m of scotia (6 × 2.4 m lengths), 2 underlay rolls; a real search returns £ results sorted by £/m² and the chosen product reaches the budget |
| 2. Paint | Paint calculator, tin optimiser, sundries, colours written to Pascal | Test room gives 30.56 m² net wall, 5.09 L for 2 coats; with tins 2.5 L £18, 5 L £28, 10 L £52 it picks 5 L + 2.5 L (£46); ceiling 2.00 L → one 2.5 L tin |
| 3. Furniture | Buy flow; New Era bridge for carcass pieces; templates for framed pieces; tools; placement in the room | An 800 W × 300 D × 1800 H mm bookcase built through New Era returns its cut list, sheet DXF and GLB, and appears in the Pascal room; choosing pocket screws adds a pocket-hole jig and drill/driver to the tools |
| 4. Kitchen | Pascal cabinets costed; New Era `cabinet_run` for built units | Tests written when phase 4 starts |
| 5. Stairs (addition) | Stair cladding calculator, priced like flooring | A straight stair with 14 risers, 2.60 m total rise, 1.00 m wide and a 3.00 m run gives 13 treads, 14 risers of 185.7 mm, a going of 230.8 mm and 13 nosings of 1.00 m |

## Decisions and open items

**Decided by the owner:** Pascal Editor as the app; 3D New Era AI as the furniture workshop; threejs-sims-house-builder as a source of ideas and code; build in renovation order (flooring, paint, furniture, kitchen); materials worked out per m²; prices from Google Shopping via SerpApi; stair cladding as an addition.

**Calls made in this spec** (the owner can override any of them)

- The renovation layer is one Pascal plugin in its own workspace package, with state in the site node's metadata.
- Carcass furniture goes through New Era; framed furniture uses the plugin's own templates.
- Metric units; prices in £ including VAT, treating Google Shopping prices as VAT-inclusive.
- All data stays on the PC: Pascal's local scene storage, and New Era in desktop mode.
- The default waste, coverage, coat, stock-length and contingency values given above.
- The API key is read only by server code; searches run only on request.

**Left to the builder:** panel layout; title-parsing rules for pack sizes; the nesting algorithm for template furniture; test structure.

**Owner actions:** before phase 0, install Bun 1.4.4+ and Node 22.23.4+ (or 24.22.1+). Before phase 1, create a SerpApi account, put the key in `.env`, and enter the home town for search location. Before phase 3, install the New Era desktop app.

**Stairs:** no stairs change in this renovation. The owner wants stair cladding in the app, so it is phase 5, after the stages the renovation needs.

**Sources:** [Pascal Editor](https://github.com/pascalorg/editor) and [plugin-trees](https://github.com/pascalorg/plugin-trees) (code read 12 Dec 2026) · [3D New Era AI](https://github.com/3dneweraai/3d-new-era-ai) (code read 12 Dec 2026) · [threejs-sims-house-builder](https://github.com/ch-bas/threejs-sims-house-builder) · [SerpApi Google Shopping API](https://serpapi.com/google-shopping-api) · [SerpApi pricing](https://serpapi.com/pricing) · [SerpApi Account API](https://serpapi.com/account-api) · [Westwing design service](https://www.westwing.co.uk/p/designservice/)
