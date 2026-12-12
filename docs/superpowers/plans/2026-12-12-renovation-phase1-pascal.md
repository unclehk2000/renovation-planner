# Renovation Planner Phase 1 on Pascal (Setup, Flooring, Pricing, Budget) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Pascal Editor plugin that turns the rooms drawn in Pascal into flooring quantities, searches UK prices through SerpApi Google Shopping, and shows a costed budget.

**Architecture:**
- **Package:** one workspace package, `packages/plugin-renovation` (`@renovation/pascal-plugin`). It provides a Renovation side panel (`EditorHostPanel`) and a Budget pane (`EditorHostView`).
- **State:** one Zod-validated `RenovationState` in the scene's site node `metadata.renovation`, so it saves, loads and undoes with the scene.
- **Derived values:** pure modules derive quantities → shopping lines → costs from the scene on every change. Nothing derived is stored.
- **Prices:** a server-only SerpApi client sits behind two thin Next.js routes. The browser never sees the key.

**Tech Stack:** Bun 1.4, Turborepo, Next.js 16, React 19, Zod 4, Zustand (`useScene`), `bun test` with happy-dom. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-12-renovation-planner-design.md` (phases 0 and 1 only; paint, furniture with the New Era bridge, kitchen and stairs get their own plans).

**Two sessions:** the work is split between a Cloud session and Claude Code on the owner's PC. Read `docs/superpowers/COORDINATION.md` before starting: it sets who owns each task and file, the branches, and the merge rules.

## Global Constraints

- Bun 1.4.4+, Node 22.23.4+ on 22.x (Pascal also accepts 24.22.1+ or 26.12.1+; not 23 or 25). Repo commands: `bun install`, `bun dev` (http://localhost:3002), `bun run check`, `bun run check-types`, `bun test` (inside the package: `bun test` in `packages/plugin-renovation`).
- Read `AGENTS.md`, `DECISIONS.md`, `apps/editor/AGENTS.md` (Next.js 16 differs from older versions: read its bundled docs before writing route code) and `wiki/architecture/plugin-authoring.md` before Task 1.
- All renovation code lives in `packages/plugin-renovation`. Outside it, change only:
  - `apps/editor/lib/bootstrap.ts` (registration lines)
  - `apps/editor/package.json` (one dependency)
  - `apps/editor/next.config.ts` (one `transpilePackages` entry)
  - `apps/editor/app/api/prices/route.ts` and `apps/editor/app/api/prices/usage/route.ts`
  - `.env.example` (one line)
- Old scenes must load unchanged (E-003). A scene without `metadata.renovation` reads as the default state. Invalid stored state is never overwritten.
- One user gesture is one undo step: every renovation edit is one `useScene.getState().updateNode` call on the state holder.
- Plugin UI strings live in `packages/plugin-renovation/src/strings.ts` (English). Do not add Lingui catalog entries.
- Scene geometry is in metres. Quantities are m² or m, shown to 2 decimals. Money is integer pence internally, shown as £ with 2 decimals, VAT-inclusive.
- Defaults (editable): waste straight 10%, diagonal 15%, herringbone 15%; underlay roll 10 m²; trim stock length 2.4 m; contingency 10%; stale after 7 days; warn when 50 or fewer searches are left.
- SerpApi request: `engine=google_shopping`, `gl=uk`, `hl=en-gb`, `google_domain=google.co.uk`, `location` from settings, `sort_by=1`. Searches run only on an explicit click. No polling, no automatic refresh.
- `SERPAPI_KEY` comes from the root `.env` (git-ignored, loaded by `bun dev`). Only `src/server/` reads it. Never put it in scenes, exports, logs or responses.
- No direct requests to retailer websites. Prices not in £ are discarded.
- Never push to the upstream repository.

## Review Focus

1. **A room whose floor area cannot be worked out.** Examples: an open enclosure, a polygon with fewer than 3 points, or a clear outline that comes back empty. Expect the line to say an area is needed and offer an override, never NaN or 0 packs. Tested in Task 3 (`needsInput: 'area'`).
2. **Search results with no parseable pack size, a missing `extracted_price`, or a non-£ price.** Expect coverage-less results kept with "enter coverage", the price parsed from the `price` string, and non-£ results dropped. Tested in Task 4.
3. **SerpApi failures: no key, invalid key (401), quota used up (429), network error, "no results" reply.** Expect a specific message and no change to saved choices. "No results" is an empty list, not an error. Tested in Task 5.
4. **The scene changes under the plan, or its stored data is bad.** Examples: zones re-detected with new ids, a room or spec deleted, `metadata.renovation` failing validation. Expect stale ids ignored and quantities recomputed. Invalid stored data is reported and never overwritten. Tested in Task 1 (`never overwrites invalid stored state`), Task 3 (`ignores rooms assigned to a missing spec`) and Task 6 (`ignores choices for lines that no longer exist`).
5. **Floating-point rounding at exact pack boundaries** (26.40 m² ÷ 2.40 m² = 11.000000000000002). Expect 11 packs, not 12. Tested in Task 3.

---

### Task 1: Fork, plugin package, registration, renovation state

**Files:**
- Create in `packages/plugin-renovation/`:
  - `package.json`, `tsconfig.json`, `bunfig.toml`: mirror `pascalorg/plugin-trees` and `packages/nodes/bunfig.toml`.
  - `src/index.ts`, `src/strings.ts`, `src/panel/renovation-panel.tsx`, `src/view/budget-view.tsx` (placeholders for now).
  - `src/state/schema.ts`, `src/state/defaults.ts`, `src/state/store.ts`.
  - `src/state/store.test.ts`, `src/__fixtures__/scene.ts`.
- `src/__fixtures__/scene.ts` exports test helpers: `seedScene(extra?: AnyNode[])`, which builds Site → Building → Level, sets `useScene` and clears history. It also exports `siteId`, `levelId`, `seedSiteMetadata(metadata)`, and `current()`, which returns `[nodes, rootNodeIds]`.
- Modify: `apps/editor/lib/bootstrap.ts`, `apps/editor/package.json` (`"@renovation/pascal-plugin": "*"`), `apps/editor/next.config.ts` (add to `transpilePackages`).

**Interfaces:**
- Produces: the Zod schemas below (exported as both schema and inferred type). Also:
  - `createRenovationState(): RenovationState`
  - `stateHolderId(nodes: Readonly<Record<string, AnyNode>>, rootNodeIds: readonly string[]): string | null`: the first root of type `site`, else the first root.
  - `readRenovation(nodes, rootNodeIds): { state: RenovationState; invalid: boolean }`
  - `updateRenovation(change: (state: RenovationState) => void): void`
  - `useRenovation(): { state: RenovationState; invalid: boolean }` (a `useScene` selector hook)
  - `renovationPlugin: Plugin` (`{ id: 'renovation:planner', apiVersion: 1, nodes: [] }`)
  - `renovationHostPanel: EditorHostPanel` (id `renovation:planner:panel`, label `Renovation`, icon `{ kind: 'iconify', name: 'lucide:hammer' }`, `defaultInstalled: true`)
  - `budgetHostView: EditorHostView` (id `renovation:planner:budget`, label `Budget`, icon `lucide:receipt`)

The Zod schemas infer exactly these types:

```ts
export type Stage = 'flooring' | 'paint' | 'furniture' | 'kitchen' | 'stairs';
export type FloorType = 'solid' | 'engineered' | 'laminate' | 'lvt';
export type LayPattern = 'straight' | 'diagonal' | 'herringbone';
export type Subfloor = 'timber' | 'concrete';
export type ProductUnit = 'pack' | 'roll' | 'length' | 'item';
export type LineKind = 'boards' | 'underlay' | 'dpm' | 'scotia' | 'doorbar' | 'removal' | 'tool';
export type CoverageKind = 'area' | 'length' | 'item';
export interface RenovationSettings {
  wastePct: Record<LayPattern, number>; contingencyPct: number; underlayRollM2: number;
  trimLengthM: number; staleDays: number; searchLocation: string;
}
export interface FlooringSpec {
  id: string; name: string; floorType: FloorType; pattern: LayPattern;
  packCoverageM2: number | null; underlayBuiltIn: boolean; subfloor: Subfloor; skirtingStays: boolean;
  wastePct?: number;
}
export interface RoomRenovation { flooringSpecId?: string; areaOverrideM2?: number; perimeterOverrideM?: number }
export interface Product {
  id: string; title: string; retailer: string; url: string; pricePence: number;   // integer
  unit: ProductUnit; coverage: number | null; source: 'serpapi' | 'manual'; fetchedAt: string; thumbnail?: string;
}
export interface LineChoice {
  chosenProductId?: string; alternativeIds: string[];                              // max 3
  query?: string; lastSearch?: { query: string; searchedAt: string; results: Product[] };
}
export interface RenovationState {
  version: 1; settings: RenovationSettings; flooringSpecs: FlooringSpec[];
  rooms: Record<string, RoomRenovation>;   // key: zone id
  products: Product[]; choices: Record<string, LineChoice>; ownedTools: string[];
}
```
Bounds: percentages 0–50, sizes > 0, `staleDays >= 1`, `searchLocation` up to 100 characters, `url` http(s).

- [ ] **Step 1: Set up the fork**

```bash
git clone https://github.com/unclehk2000/renovation-planner.git
cd renovation-planner
git remote add upstream https://github.com/pascalorg/editor.git
git remote set-url --push upstream DISABLED
git checkout renovation-phase-1
bun install && bun run check-types && bun test
```
Expected: the existing suite passes. The spec, this plan and `COORDINATION.md` are already on `renovation-phase-1`.

- [ ] **Step 2: Write the failing tests** in `src/state/store.test.ts`

The tests seed `useScene` with a Site → Building → Level scene from `src/__fixtures__/scene.ts`, following the setup in `packages/core/src/store/derived-node-guard.test.ts`, and call `clearSceneHistory()`.

```ts
test('a scene without renovation data reads as the default state', () => {
  const { nodes, rootNodeIds } = useScene.getState();
  expect(readRenovation(nodes, rootNodeIds)).toEqual({ state: createRenovationState(), invalid: false });
});
test('an update writes to the site metadata as one undo step', () => {
  updateRenovation((s) => { s.settings.searchLocation = 'Birmingham, England, United Kingdom'; });
  const site = useScene.getState().nodes[siteId]!;
  expect((site.metadata as any).renovation.settings.searchLocation).toBe('Birmingham, England, United Kingdom');
  useScene.temporal.getState().undo();
  expect((useScene.getState().nodes[siteId]!.metadata as any).renovation).toBeUndefined();
});
test('an update that changes nothing records nothing', () => {
  updateRenovation(() => {});
  expect(useScene.temporal.getState().pastStates).toHaveLength(0);
});
test('never overwrites invalid stored state', () => {
  seedSiteMetadata({ renovation: { version: 2 } });
  expect(readRenovation(...current()).invalid).toBe(true);
  expect(() => updateRenovation((s) => { s.ownedTools.push('spacers'); })).toThrow('Renovation data in this scene is not valid');
  expect((useScene.getState().nodes[siteId]!.metadata as any).renovation).toEqual({ version: 2 });
});
test('falls back to the first root when the scene has no site', () => { /* building as root → its id */ });
test('keeps other metadata keys on the holder', () => { /* metadata { note: 'x' } survives an update */ });
```

- [ ] **Step 3: Run to verify failure**: `cd packages/plugin-renovation && bun test src/state`. Expected: FAIL.
- [ ] **Step 4: Implement** the schema, defaults and store.
  - `updateRenovation` reads through `readRenovation`, throws when it is invalid, and clones with `structuredClone`. It then applies `change`, compares JSON, and when the state changed calls `updateNode(holderId, { metadata: { ...holder.metadata, renovation: next } })` once.
  - `index.ts` exports the manifest, panel and view. Panel and view components render a heading only for now.
  - Register them in `bootstrap.ts` beside the other plugins:
    - `extendPluginDiscovery(async () => [renovationPlugin])`
    - `registerEditorHostPanel(renovationHostPanel)`
    - `registerEditorHostView(budgetHostView)`
- [ ] **Step 5: Verify.** `bun test` (package) PASS; `bun run check` and `bun run check-types` PASS. Then `bun dev`, open http://localhost:3002: the Renovation panel shows in the sidebar rail and Budget in the view picker.
- [ ] **Step 6: Commit**: `git add -A && git commit -m "feat(renovation): plugin package, registration and scene-stored state"`

---

### Task 2: Per-room quantities from the Pascal scene

**Files:**
- Create: `src/quantities.ts`, `src/quantities.test.ts`, `src/__fixtures__/rooms.ts`

**Interfaces:**
- Consumes: `deriveZoneQuantityReport`, `levelWallCover`, `difference`, `area`, `WallNode`, `ZoneNode`, `DoorNode` (all from `@pascal-app/core`).
- Produces:

```ts
export interface RoomQuantities {
  zoneId: string; name: string; levelId: string;
  floorAreaM2: number | null;   // report.floorSurface when available, else area(clear outline); null when neither works
  perimeterM: number | null;    // perimeter of the clear outline (outer rings + holes)
  doorIds: string[]; doorWidthM: number;
  approximate: boolean;         // true when floorSurface was unavailable and the clear outline was used
}
export function roomQuantities(nodes: Readonly<Record<string, AnyNode>>): RoomQuantities[];  // every zone; outdoor roomType skipped
```

Rules:
- The clear outline is `difference({ outer: zone.polygon, holes: zone.holes }, levelWallCover(wallsOnZoneLevel))`.
- A door belongs to a zone when its centre lies within 0.05 m of the zone polygon's boundary. The door is on wall `door.wallId ?? door.parentId`, and its centre is `wall.start + (door.position[0] / length) · (wall.end − wall.start)`.

Fixtures (metres, walls 0.10 thick and 2.40 high, zones `autoFromWalls: false`, all built with the core `*.parse` functions):
- `singleRoomNodes()`:
  - Zone polygon `[[0,0],[4.1,0],[4.1,3.1],[0,3.1]]`, with walls on each edge.
  - Door `door_1` on the first wall: `position: [2.05, 1, 0]`, width 0.8, height 2.0.
- `twoRoomNodes()`:
  - Zones `[[0,0],[4.1,0],[4.1,3.1],[0,3.1]]` and `[[4.1,0],[8.2,0],[8.2,3.1],[4.1,3.1]]`.
  - Six outer walls, plus `wall_mid` from `[4.1,0]` to `[4.1,3.1]`.
  - Door `door_mid` on `wall_mid`: `position: [1.55, 1, 0]`, width 0.8.
- `lShapedNodes()`: zone ring `[0,0],[6.1,0],[6.1,3.1],[3.1,3.1],[3.1,6.1],[0,6.1]`, with walls on each edge.

- [ ] **Step 1: Write the failing tests**

```ts
test('measures the single room between wall faces', () => {
  const [q] = roomQuantities(singleRoomNodes());
  expect(q.floorAreaM2).toBeCloseTo(12.0, 2);
  expect(q.perimeterM).toBeCloseTo(14.0, 2);
  expect(q.doorIds).toEqual(['door_1']);
  expect(q.doorWidthM).toBeCloseTo(0.8, 2);
  expect(q.approximate).toBe(true);           // no floor plate in the fixture
});
test('measures an L-shaped room correctly at the inside corner', () => {
  const [q] = roomQuantities(lShapedNodes());
  expect(q.floorAreaM2).toBeCloseTo(27.0, 2);
  expect(q.perimeterM).toBeCloseTo(24.0, 2);
});
test('counts a shared door in both rooms', () => {
  const qs = roomQuantities(twoRoomNodes());
  expect(qs).toHaveLength(2);
  for (const q of qs) { expect(q.floorAreaM2).toBeCloseTo(12.0, 2); expect(q.doorIds).toEqual(['door_mid']); }
});
test('returns null area for an open enclosure', () => {
  // zone with autoFromWalls: true, enclosureStatus: 'open' → floorAreaM2 null, perimeterM null
});
```

- [ ] **Step 2: Run to verify failure**: `bun test src/quantities.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `roomQuantities` with the rules above. Group walls by the zone's `parentId` (level).
- [ ] **Step 4: Run to verify it passes.** Expected: PASS. Then draw a 4.10 × 3.10 m room in `bun dev` with 0.10 m walls and check that the panel's debug line shows 12.00 m² (add the line temporarily, remove it before committing).
- [ ] **Step 5: Commit**: `git commit -m "feat(renovation): per-room clear floor area, perimeter and doors"`

---

### Task 3: Flooring lines, tools and default queries

**Files:**
- Create: `src/flooring.ts`, `src/tools.ts`, `src/flooring.test.ts`

**Interfaces:**
- Consumes: `RoomQuantities`, `RenovationState`, `Product`.
- Produces:

```ts
export interface DerivedLine {
  key: string;      // 'flooring:<specId>:boards' | ':underlay' | ':dpm' | ':scotia' | 'flooring:doorbars' | 'flooring:removal' | 'tool:<toolId>'
  stage: Stage; kind: LineKind; label: string;
  need: number | null; needUnit: 'm2' | 'm' | 'count';
  quantity: number | null; unit: ProductUnit; coverage: number | null;
  working: string;                         // '12.00 m² × 1.10 ÷ 2.22 m² = 5.95 → 6 packs'
  roomShares: Record<string, number>;      // zoneId → share, sums to 1; {} = whole job
  needsInput?: 'area' | 'coverage';
}
export function flooringLines(rooms: RoomQuantities[], state: RenovationState): DerivedLine[];
export function unitsFor(need: number, coverage: number): number;   // Math.ceil(Number((need / coverage).toFixed(6)))
export function defaultQuery(line: DerivedLine, state: RenovationState): string;
export type ToolId = 'tapping-block' | 'pull-bar' | 'spacers' | 'mitre-saw' | 'jigsaw' | 'tape-measure'
  | 'combination-square' | 'knee-pads' | 'utility-knife' | 'straightedge';
export const TOOL_NAMES: Record<ToolId, string>;
export const FLOORING_TOOLS: Record<FloorType, ToolId[]>;
// solid, engineered, laminate: tapping-block, pull-bar, spacers, mitre-saw, jigsaw, tape-measure, combination-square, knee-pads
// lvt: utility-knife, straightedge, tapping-block, spacers, tape-measure, knee-pads
```

Rules:
- Rooms sharing a spec are pooled before rounding.
- Coverage comes from the chosen product, else `spec.packCoverageM2`, else `null` with `needsInput: 'coverage'`.
- Area comes from `areaOverrideM2`, else `floorAreaM2`, else `null` with `needsInput: 'area'`. The perimeter follows the same order.
- Scotia need = perimeter − door widths, only when `skirtingStays`.
- Underlay is skipped when `underlayBuiltIn`. DPM is added only for a concrete subfloor.
- A door gets one door bar when its rooms' specs differ. A room with no spec, or outside, counts as different from a room with one.
- One `flooring:removal` line ("Lift carpet and grippers", quantity 1, unit `item`) is added whenever any room has a spec.
- `roomShares` are by floor area within the spec. Door bars are shared equally among rooms that have a spec. Tools are whole-job.
- Rooms whose spec id no longer exists are ignored.

- [ ] **Step 1: Write the failing tests**, using `roomQuantities(fixture)` and a spec `s1` (`engineered`, `straight`, 2.22 m², `underlayBuiltIn: false`, `timber`, `skirtingStays: true`)

```ts
test('costs the single room: 6 packs, 2 underlay rolls, 6 scotia lengths, 1 door bar', () => {
  const lines = byKey(flooringLines(singleRoom, state));
  expect(lines['flooring:s1:boards']!.quantity).toBe(6);
  expect(lines['flooring:s1:boards']!.working).toBe('12.00 m² × 1.10 ÷ 2.22 m² = 5.95 → 6 packs');
  expect(lines['flooring:s1:underlay']!.quantity).toBe(2);
  expect(lines['flooring:s1:scotia']!.need).toBeCloseTo(13.2, 2);
  expect(lines['flooring:s1:scotia']!.quantity).toBe(6);
  expect(lines['flooring:doorbars']!.quantity).toBe(1);
  expect(lines['tool:tapping-block']).toBeDefined();
});
test('uses 15% waste for herringbone: 7 packs', () => { /* pattern 'herringbone' → 7 */ });
test('pools rooms sharing a spec and survives float error: 11 packs at 2.40 m²', () => {
  // twoRoomNodes, both on s1 with packCoverageM2 2.40 → 24.00 × 1.10 ÷ 2.40 = 11.00 → 11
});
test('adds no door bar between rooms on the same spec, one when specs differ', () => { /* 0, then 1 */ });
test('prefers the chosen product coverage over the spec value', () => { /* chosen coverage 2.40 → 6 */ });
test('asks for coverage when neither product nor spec gives one', () => { /* quantity null, needsInput 'coverage' */ });
test('asks for an area when the room area is unknown, and uses an override when given', () => { /* null → 'area'; override 10 → need 11.00 */ });
test('omits underlay when built in, scotia when skirting comes off, and adds DPM on concrete', () => { /* … */ });
test('ignores rooms assigned to a missing spec', () => { /* flooringSpecId 'gone' → no lines, no throw */ });
test('adds one carpet-removal task when any room has a spec', () => { /* 'flooring:removal' quantity 1 */ });
test('builds default queries', () => {
  // engineered herringbone boards → 'engineered wood herringbone flooring'; underlay → 'wood flooring underlay'
  // scotia → 'scotia beading 2.4m'; doorbars → 'wood door threshold bar'; removal → ''; tool → TOOL_NAMES[id]
});
```

- [ ] **Step 2: Run to verify failure.** Expected: FAIL.
- [ ] **Step 3: Implement.** Working strings use 2 decimals and the unit words `packs`, `rolls`, `lengths`, `bars`.
- [ ] **Step 4: Run to verify it passes.** Expected: PASS.
- [ ] **Step 5: Commit**: `git commit -m "feat(renovation): flooring calculator, tool lists and default queries"`

---

### Task 4: Price normalising

**Files:**
- Create: `src/pricing/normalise.ts`, `src/pricing/normalise.test.ts`

**Interfaces:**
- Produces:

```ts
export interface SerpShoppingResult {
  title: string; source: string; price?: string; extracted_price?: number; product_link?: string;
  thumbnail?: string; delivery?: string; rating?: number; reviews?: number; product_id?: string;
}
export function parseCoverage(title: string, kind: CoverageKind): number | null;
export function pricePence(r: SerpShoppingResult): number | null;            // null unless the price is in £
export function normaliseResult(r: SerpShoppingResult, kind: CoverageKind, unit: ProductUnit, fetchedAt: string): Product | null;
export function unitPricePence(p: Product): number | null;                   // per m², per m, or per item; rounded
export function lineCostPence(line: DerivedLine, p: Product): number | null; // unitsFor(need, p.coverage) × price for m²/m lines, else quantity × price
export function isStale(p: Product, now: Date, staleDays: number): boolean;
export const coverageKindFor: Record<LineKind, CoverageKind>;                // boards, underlay, dpm → area; scotia → length; doorbar, removal, tool → item
```

- [ ] **Step 1: Write the failing tests**

```ts
test.each([
  ['Oak Engineered Flooring 14mm 2.22m² Pack', 'area', 2.22],
  ['Laminate 1.86 m2 per pack', 'area', 1.86],
  ['Pack of 8 - 2.13sqm', 'area', 2.13],
  ['Underlay 10 sq m roll', 'area', 10],
  ['Scotia 18mm x 18mm 2.4m', 'length', 2.4],
  ['Pine scotia 2400mm', 'length', 2.4],
  ['Door bar', 'item', null],
  ['Oak flooring sample', 'area', null],
])('parses %s', (title, kind, expected) => expect(parseCoverage(title, kind as CoverageKind)).toBe(expected));
test('reads £ prices and rejects other currencies', () => {
  expect(pricePence({ title: 't', source: 's', price: '£1,234.50' })).toBe(123450);
  expect(pricePence({ title: 't', source: 's', price: '£24.99', extracted_price: 24.99 })).toBe(2499);
  expect(pricePence({ title: 't', source: 's', price: '$24.99', extracted_price: 24.99 })).toBeNull();
});
test('keeps a result without coverage so the owner can enter it', () => { /* coverage null, not dropped */ });
test('works out unit price and line cost with the product’s own pack size', () => {
  expect(unitPricePence(product({ pricePence: 4000, coverage: 2.22 }))).toBe(1802);
  expect(lineCostPence(boardsLine /* need 13.2 m² */, product({ pricePence: 4000, coverage: 2.22 }))).toBe(24000);
  expect(lineCostPence(boardsLine, product({ pricePence: 4500, coverage: 2.40 }))).toBe(27000);
});
test('marks prices older than 7 days as stale', () => { /* 8 days → true; 6 days → false */ });
```

- [ ] **Step 2: Run to verify failure.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Area matches `(\d+(?:[.,]\d+)?)\s*(m²|m2|sq\.?\s?m|sqm|square met(?:re|er)s?)`, case-insensitive; the first match wins.
  - Length converts every `m`/`mm`/`cm` value to metres and takes the largest value of at least 0.5 m.
  - `item` always gives `null`.
  - A result with no link or no £ price becomes `null`.
  - The product id is `product_id`, else a hash of the link.
- [ ] **Step 4: Run to verify it passes.** Expected: PASS.
- [ ] **Step 5: Commit**: `git commit -m "feat(renovation): normalise shopping results to unit prices"`

---

### Task 5: SerpApi client, local price routes, browser client

**Files:**
- Create: `src/server/serpapi.ts`, `src/server/serpapi.test.ts`, `src/pricing/client.ts`
- Create: `apps/editor/app/api/prices/route.ts`, `apps/editor/app/api/prices/usage/route.ts`
- Modify: `packages/plugin-renovation/package.json` (add the `"./server"` export), `.env.example` (`SERPAPI_KEY=`)

**Interfaces:**
- Consumes: `SerpShoppingResult`.
- Produces:

```ts
// @renovation/pascal-plugin/server
export interface PriceRequest { q: string; location: string; minPrice?: number; maxPrice?: number }
export type PriceErrorCode = 'no-key' | 'bad-request' | 'invalid-key' | 'quota' | 'network' | 'upstream' | 'forbidden';
export interface SearchUsage { used: number; left: number; warn: boolean }   // warn = left <= 50
export function handlePriceRequest(request: Request, deps: { key: string | undefined; fetchFn: typeof fetch }): Promise<Response>;
export function handleUsageRequest(request: Request, deps: { key: string | undefined; fetchFn: typeof fetch }): Promise<Response>;
export function isLocalRequest(request: Request): boolean;   // URL hostname is localhost, 127.0.0.1 or [::1]
// @renovation/pascal-plugin (browser)
export function searchPrices(req: PriceRequest, fetchFn?: typeof fetch): Promise<{ results: SerpShoppingResult[]; searchedAt: string }>;
export function fetchUsage(fetchFn?: typeof fetch): Promise<SearchUsage>;
export class PriceClientError extends Error { code: PriceErrorCode }
```

The routes are one line each:
- `export const POST = (request: Request) => handlePriceRequest(request, { key: process.env.SERPAPI_KEY, fetchFn: fetch })`
- `GET` the same way with `handleUsageRequest`.

Both answer with `Cache-Control: no-store`. They already sit behind `apps/editor/proxy.ts`'s self-host gate.

- [ ] **Step 1: Write the failing tests** (mocked `fetchFn` only; no real network)

```ts
test('builds the UK Google Shopping request', async () => {
  const fetchFn = mock(async () => Response.json({ shopping_results: [{ title: 'Oak', source: 'B&Q', price: '£40.00', product_link: 'https://x.co.uk' }] }));
  const res = await handlePriceRequest(post('http://localhost:3002/api/prices', { q: 'engineered oak flooring', location: 'Birmingham, England, United Kingdom' }), { key: 'k', fetchFn });
  const url = new URL(fetchFn.mock.calls[0]![0] as string);
  expect(url.origin + url.pathname).toBe('https://serpapi.com/search.json');
  expect(Object.fromEntries(url.searchParams)).toMatchObject({ engine: 'google_shopping', q: 'engineered oak flooring', gl: 'uk', hl: 'en-gb', google_domain: 'google.co.uk', location: 'Birmingham, England, United Kingdom', sort_by: '1', api_key: 'k' });
  expect(res.status).toBe(200);
  expect((await res.json()).results).toHaveLength(1);
});
test.each([
  [undefined, null, 503, 'no-key'],
  ['k', 401, 502, 'invalid-key'],
  ['k', 429, 429, 'quota'],
  ['k', 'throw', 502, 'network'],
])('maps failures (key %s, upstream %s) to %i %s', async (key, upstream, status, error) => { /* … */ });
test('treats "no results" as an empty list', async () => { /* 200 { error: "Google hasn't returned any results for this query." } → 200, results [] */ });
test('rejects bad bodies', async () => { /* q '' or > 200 chars, location > 100 chars, negative minPrice → 400 bad-request */ });
test('refuses requests that are not local', async () => { /* http://192.168.1.5:3002/api/prices → 403 forbidden */ });
test('reports usage from the free Account API and warns at 50 left', async () => {
  // GET https://serpapi.com/account.json?api_key=k → { this_month_usage: 200, plan_searches_left: 50 } → { used: 200, left: 50, warn: true }
});
test('never includes the key in a response body', async () => { /* response text has no 'k' api_key value */ });
```

- [ ] **Step 2: Run to verify failure.** Expected: FAIL.
- [ ] **Step 3: Implement.** Map `shopping_results` only. Log nothing that contains the key or the query.
- [ ] **Step 4: Run to verify it passes.** Then `bun run check-types`. With `bun dev` running and no key set, `curl -s -X POST localhost:3002/api/prices -d '{"q":"x","location":"y"}'` must return `{"error":"no-key"}`.
- [ ] **Step 5: Commit**: `git commit -m "feat(renovation): local SerpApi shopping and usage routes"`

---

### Task 6: Budget, CSV and shopping list

**Files:**
- Create: `src/budget.ts`, `src/budget.test.ts`

**Interfaces:**
- Consumes: `DerivedLine`, `lineCostPence`, `RenovationState`.
- Produces:

```ts
export interface BudgetLineCost {
  key: string; label: string; stage: Stage; quantity: number | null;
  costPence: number | null; cheapestPence: number | null; savingPence: number; owned: boolean;
}
export interface BudgetSummary {
  lines: BudgetLineCost[]; byStage: Partial<Record<Stage, number>>; byRoom: Record<string, number>;
  wholeJobPence: number; subtotalPence: number; contingencyPence: number; totalPence: number; missingPrices: number;
}
export function budgetSummary(lines: DerivedLine[], state: RenovationState): BudgetSummary;
export function budgetCsv(summary: BudgetSummary, roomNames: Record<string, string>): string;
export interface RetailerGroup { retailer: string; items: { label: string; quantity: number; url: string; costPence: number }[]; totalPence: number }
export function shoppingListByRetailer(summary: BudgetSummary, state: RenovationState): RetailerGroup[];  // chosen, unowned lines; retailers A–Z
```

Rules:
- A line's cost uses its chosen product. `cheapestPence` is the lowest cost among chosen plus pinned products; `savingPence` = max(0, chosen − cheapest).
- Owned tools cost 0 and are marked `owned`.
- Unpriced lines count in `missingPrices` and are left out of totals. The exception is `removal`: it costs 0 unless a product is chosen and is never counted as missing.
- `byRoom` splits by `roomShares` with the largest-remainder method, so room totals add up exactly. Empty shares go to `wholeJobPence`.
- Contingency is `Math.round(subtotal × contingencyPct / 100)`.
- Choices for keys with no current line are ignored.
- CSV header: `Stage,Item,Quantity,Cost (£),Cheapest (£),Saving (£)`. Then room totals, subtotal, contingency and total rows. £ values have 2 decimals.

- [ ] **Step 1: Write the failing tests**

```ts
test('totals the single room', () => {
  // chosen: boards £40.00 (2.22 m²), underlay £15.00 (10 m²), scotia £6.50 (2.4 m), door bar £12.00; tool lines removed
  const s = budgetSummary(nonToolLines, state);
  expect(s.subtotalPence).toBe(32100);
  expect(s.contingencyPence).toBe(3210);
  expect(s.totalPence).toBe(35310);
  expect(s.byStage.flooring).toBe(32100);
});
test('splits shared lines by room so room totals add up exactly', () => { /* two rooms, 11 × £40.00 = 44000 → 22000 each */ });
test('shows the saving when a pinned alternative is cheaper', () => { /* chosen 2.40 m² at £45.00 → 27000; pinned 2.22 m² at £40.00 → 24000; saving 3000 */ });
test('leaves owned tools and unpriced lines out of the total', () => { /* owned → 0 and owned true; unpriced → missingPrices 1 */ });
test('ignores choices for lines that no longer exist', () => { /* choices['flooring:gone:boards'] → no throw */ });
test('writes the CSV', () => { /* exact header; total row 'Total,,,353.10,,' */ });
test('groups the shopping list by retailer', () => { /* B&Q boards + underlay, Wickes scotia → two groups; B&Q 27000 */ });
```

- [ ] **Step 2: Run to verify failure.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to verify it passes.** Expected: PASS.
- [ ] **Step 5: Commit**: `git commit -m "feat(renovation): budget totals, room split, CSV and shopping list"`

---

### Task 7: Renovation panel, rooms and flooring specs

**Files:**
- Create: `src/panel/renovation-panel.tsx` (replace the placeholder), `src/panel/rooms-section.tsx`, `src/panel/spec-editor.tsx`, `src/panel/defaults-section.tsx`, `src/panel/rooms-section.test.tsx`, `src/derived.ts` (`useDerived(): { rooms: RoomQuantities[]; lines: DerivedLine[]; state: RenovationState; invalid: boolean }`, memoised on `useScene` nodes and the state)
- Modify: `src/strings.ts`

**Interfaces:**
- Consumes: `useRenovation`, `updateRenovation`, `roomQuantities`, `flooringLines`.
- Produces: `useDerived()` for Tasks 8–9.

Behaviour:
- **Layout:** the panel has three sections: Rooms, Shopping (filled in Task 8) and Defaults. It follows Pascal's panel styling: `PanelSection` from `@pascal-app/editor`, host CSS variables, no global CSS.
- **Rooms:** each room shows its name, floor area and perimeter, with "≈" when `approximate`. It has a spec picker and area and perimeter override fields.
- **Specs:** an editor creates, edits and deletes specs with every `FlooringSpec` field. Deleting a spec clears it from rooms in the same update.
- **Defaults:** edits waste % per pattern, underlay roll m², trim length m and stale days.
- **Invalid data:** when `invalid` is true, the panel shows "Renovation data in this scene can't be read" and disables editing.
- **Undo:** every change is one `updateRenovation` call; Pascal's undo reverses it.

- [ ] **Step 1: Write the failing component test** (happy-dom and `createRoot`, as in `packages/editor/src/components/editor/open-wall-ends-hint.test.tsx`; scene seeded with `singleRoomNodes()`)

```tsx
test('assigning a spec updates the scene and the room line', async () => {
  // render <RoomsSection />; create spec "Engineered oak" (straight, 2.22 m²); pick it for the room
  expect(document.body.textContent).toContain('12.00 m²');
  expect(readRenovation(...current()).state.rooms[zoneId]!.flooringSpecId).toBe(specId);
  useScene.temporal.getState().undo();
  expect(readRenovation(...current()).state.rooms[zoneId]).toBeUndefined();
});
test('shows the read-only message for invalid stored data', () => { /* seed { version: 2 } → message, inputs disabled */ });
```

- [ ] **Step 2: Run to verify failure.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to verify it passes**, then `bun run check` and `bun run check-types`. In `bun dev`, draw a room, assign a spec, and confirm Ctrl+Z reverses it.
- [ ] **Step 5: Commit**: `git commit -m "feat(renovation): renovation panel with rooms, specs and defaults"`

---

### Task 8: Shopping section, search, choose, pin, manual entry

**Files:**
- Create: `src/panel/shopping-section.tsx`, `src/panel/search-results.tsx`, `src/panel/manual-product.tsx`, `src/panel/shopping-section.test.tsx`
- Modify: `src/panel/renovation-panel.tsx`, `src/strings.ts`

**Interfaces:**
- Consumes: `useDerived`, `searchPrices`, `fetchUsage`, `PriceClientError`, `normaliseResult`, `coverageKindFor`, `unitPricePence`, `lineCostPence`, `isStale`, `defaultQuery`, `updateRenovation`.

Behaviour per line:
- **Display:** label and `working`.
- **Query:** an editable query field, prefilled from `choices[key].query ?? defaultQuery(line, state)`.
- **Search:** one request per click, stored as `lastSearch` with `updateRenovation`. Results show retailer, title, price, coverage, unit price and the cost for this line, sorted by unit price; results without coverage go last.
- **Choose and pin:** "Choose" copies the product into `products` and sets `chosenProductId`. "Pin" adds it to `alternativeIds`, up to 3. A result without coverage asks for coverage before it can be chosen.
- **Manual entry:** a manual product form with title, retailer, URL, £ price and coverage.
- **Staleness:** a chosen product past `staleDays` shows "Price from <date>", with a one-search Refresh.
- **Search counter:** the section header shows "<left> searches left this month" from `fetchUsage`, amber when `warn`. When usage cannot be read, it shows nothing.
- **Errors:** each `PriceErrorCode` has its own message in `strings.ts`. For example, `no-key` says to add `SERPAPI_KEY` to `.env` and restart `bun dev`, and `quota` says the month's searches are used up. Errors change no saved state.
- **Location:** with no `searchLocation`, Search is disabled and a location field is shown first.

- [ ] **Step 1: Write the failing component tests** (stub `globalThis.fetch` for `/api/prices` and `/api/prices/usage`)

```tsx
test('search, choose and see the line cost', async () => {
  // usage → { used: 200, left: 50, warn: true }; prices → '£40.00' 2.22m² and '£45.00' 2.40m²
  expect(text()).toContain('50 searches left this month');
  click(button('Search prices for Engineered oak – boards'));
  expect(firstResultRow()).toContain('£18.02/m²');   // sorted by unit price
  click(within(firstResultRow(), 'Choose'));
  expect(text()).toContain('6 packs · £240.00');
});
test('a quota error shows its message and keeps the chosen product', async () => { /* prices → 429 { error: 'quota' } */ });
test('search is disabled until a location is set', () => { /* … */ });
```

- [ ] **Step 2: Run to verify failure.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to verify it passes**, then the type check.
- [ ] **Step 5: Commit**: `git commit -m "feat(renovation): price search, choose, pin and manual products"`

---

### Task 9: Budget view and owned tools

**Files:**
- Create: `src/view/budget-view.tsx` (replace the placeholder), `src/view/budget-view.test.tsx`
- Modify: `src/strings.ts`

**Interfaces:**
- Consumes: `useDerived`, `budgetSummary`, `budgetCsv`, `shoppingListByRetailer`, `updateRenovation`.

Behaviour:
- **Tables:** a table by stage and a table by room (room names from `useDerived().rooms`), then whole-job, subtotal, contingency (editable %) and total.
- **Missing prices:** "<n> items not priced yet" when there are unpriced lines.
- **Savings:** a saving column where `savingPence > 0`.
- **Owned tools:** an "I own this" checkbox on each tool line, updating `ownedTools`.
- **Export:** "Download CSV" saves `<scene name> budget.csv`. "Print shopping list" renders `shoppingListByRetailer` (retailer, item, quantity, link, cost) in a print layout and calls `window.print()`.

- [ ] **Step 1: Write the failing component test**

```tsx
test('the budget totals chosen products and exports CSV', async () => {
  // seed renovation state with the four Task 6 products chosen and every tool owned
  expect(row('Total')).toContain('£353.10');
  click(button('Download CSV'));
  expect(lastDownload().name).toMatch(/budget\.csv$/);
});
test('ticking "I own this" takes the tool out of the total', () => { /* … */ });
```

- [ ] **Step 2: Run to verify failure.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to verify it passes.** In `bun dev`, open Budget from the view picker beside the 3D and plan views.
- [ ] **Step 5: Commit**: `git commit -m "feat(renovation): budget view, owned tools, CSV and print"`

---

### Task 10: Full verification and first real search

**Files:**
- Modify: `packages/plugin-renovation/README.md` (create it: setup with `SERPAPI_KEY` in `.env`, `bun dev`, where the panel and view are)

- [ ] **Step 1: Run every check**

```bash
bun run check && bun run check-types && bun test
(cd packages/plugin-renovation && bun test)
bun run build
```
Expected: all pass.

- [ ] **Step 2: Confirm the key stays private**

Put a dummy key in `.env` (`SERPAPI_KEY=leak-check-7f3a9c`), run `bun run build`, then run `grep -rF "leak-check-7f3a9c" apps/editor/.next/static`, and put the real key back afterwards.
Expected: no output. The setting's name, `SERPAPI_KEY`, may appear in the help messages; only the key's value must never appear.

- [ ] **Step 3: Old scenes still load**

Open a scene saved before the plugin existed. Expected: it opens unchanged, and the Renovation panel shows default state.

- [ ] **Step 4: First real search (owner, once)**

With `SERPAPI_KEY` in `.env`, run `bun dev`, set the search location, draw or open the house, assign a spec, and search the boards line.
Expected: results are priced in £ (this is the spec's check that `gl=uk` returns pounds); choosing one updates the budget; the usage counter drops by 1. If prices come back in another currency, stop and report it.

- [ ] **Step 5: Commit**: `git commit -m "docs(renovation): plugin setup"`
