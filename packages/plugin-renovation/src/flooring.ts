import type { RoomQuantities } from './quantities'
import type {
  FlooringSpec,
  FloorType,
  LineKind,
  ProductUnit,
  RenovationState,
  RoomRenovation,
  Stage,
} from './state/schema'
import { FLOORING_TOOLS, TOOL_NAMES, type ToolId } from './tools'

export interface DerivedLine {
  key: string
  stage: Stage
  kind: LineKind
  label: string
  need: number | null
  needUnit: 'm2' | 'm' | 'count'
  quantity: number | null
  unit: ProductUnit
  coverage: number | null
  working: string
  /** zoneId → share of this line's cost; sums to 1. Empty means the whole job. */
  roomShares: Record<string, number>
  needsInput?: 'area' | 'coverage'
}

/** Whole units to buy. Rounds the ratio to 6 places first so float noise never adds a unit. */
export function unitsFor(need: number, coverage: number): number {
  return Math.ceil(Number((need / coverage).toFixed(6)))
}

const fmt = (n: number) => n.toFixed(2)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

interface SpecGroup {
  spec: FlooringSpec
  rooms: { q: RoomQuantities; r: RoomRenovation }[]
}

function chosenCoverage(state: RenovationState, key: string): number | null {
  const id = state.choices[key]?.chosenProductId
  return state.products.find((p) => p.id === id)?.coverage ?? null
}

function sumOrNull(values: (number | null)[]): number | null {
  return values.some((v) => v === null)
    ? null
    : values.reduce<number>((s, v) => s + (v as number), 0)
}

function sharesBy(rooms: { q: RoomQuantities; r: RoomRenovation }[]): Record<string, number> {
  const areas = rooms.map(({ q, r }) => r.areaOverrideM2 ?? q.floorAreaM2)
  const total = sumOrNull(areas)
  return Object.fromEntries(
    rooms.map(({ q }, i) => [q.zoneId, total ? (areas[i] as number) / total : 1 / rooms.length]),
  )
}

/** One area-based line: need m² against a coverage per unit. */
function areaLine(
  key: string,
  kind: LineKind,
  label: string,
  unit: ProductUnit,
  unitWord: string,
  area: number | null,
  factor: number,
  coverage: number | null,
  roomShares: Record<string, number>,
): DerivedLine {
  const need = area === null ? null : area * factor
  const base = {
    key,
    stage: 'flooring' as const,
    kind,
    label,
    need,
    needUnit: 'm2' as const,
    unit,
    coverage,
    roomShares,
  }
  if (need === null || area === null) {
    return { ...base, quantity: null, working: 'Room area needed', needsInput: 'area' }
  }
  if (coverage === null) {
    return {
      ...base,
      quantity: null,
      working: `${fmt(need)} m² needed; enter the coverage per ${unitWord}`,
      needsInput: 'coverage',
    }
  }
  const quantity = unitsFor(need, coverage)
  const factorText = factor === 1 ? '' : ` × ${fmt(factor)}`
  return {
    ...base,
    quantity,
    working: `${fmt(area)} m²${factorText} ÷ ${fmt(coverage)} m² = ${fmt(need / coverage)} → ${plural(quantity, unitWord)}`,
  }
}

function specLines(group: SpecGroup, state: RenovationState): DerivedLine[] {
  const { spec, rooms } = group
  const prefix = `flooring:${spec.id}`
  const area = sumOrNull(rooms.map(({ q, r }) => r.areaOverrideM2 ?? q.floorAreaM2))
  const shares = sharesBy(rooms)
  const waste = spec.wastePct ?? state.settings.wastePct[spec.pattern]
  const lines: DerivedLine[] = []

  const boardsKey = `${prefix}:boards`
  lines.push(
    areaLine(
      boardsKey,
      'boards',
      `${spec.name} – boards`,
      'pack',
      'pack',
      area,
      1 + waste / 100,
      chosenCoverage(state, boardsKey) ?? spec.packCoverageM2,
      shares,
    ),
  )
  if (!spec.underlayBuiltIn) {
    const key = `${prefix}:underlay`
    lines.push(
      areaLine(
        key,
        'underlay',
        `${spec.name} – underlay`,
        'roll',
        'roll',
        area,
        1,
        chosenCoverage(state, key) ?? state.settings.underlayRollM2,
        shares,
      ),
    )
  }
  if (spec.subfloor === 'concrete') {
    const key = `${prefix}:dpm`
    lines.push(
      areaLine(
        key,
        'dpm',
        `${spec.name} – damp-proof membrane`,
        'roll',
        'roll',
        area,
        1,
        chosenCoverage(state, key),
        shares,
      ),
    )
  }
  if (spec.skirtingStays) lines.push(scotiaLine(`${prefix}:scotia`, spec, rooms, shares, state))
  return lines
}

function scotiaLine(
  key: string,
  spec: FlooringSpec,
  rooms: { q: RoomQuantities; r: RoomRenovation }[],
  roomShares: Record<string, number>,
  state: RenovationState,
): DerivedLine {
  const perimeter = sumOrNull(rooms.map(({ q, r }) => r.perimeterOverrideM ?? q.perimeterM))
  const doors = rooms.reduce((s, { q }) => s + q.doorWidthM, 0)
  const length = chosenCoverage(state, key) ?? state.settings.trimLengthM
  const base = {
    key,
    stage: 'flooring' as const,
    kind: 'scotia' as const,
    label: `${spec.name} – scotia beading`,
    needUnit: 'm' as const,
    unit: 'length' as const,
    coverage: length,
    roomShares,
  }
  if (perimeter === null) {
    return {
      ...base,
      need: null,
      quantity: null,
      working: 'Room perimeter needed',
      needsInput: 'area',
    }
  }
  const need = Math.max(0, perimeter - doors)
  const quantity = unitsFor(need, length)
  return {
    ...base,
    need,
    quantity,
    working: `${fmt(perimeter)} m − ${fmt(doors)} m doors = ${fmt(need)} m ÷ ${fmt(length)} m = ${fmt(need / length)} → ${plural(quantity, 'length')}`,
  }
}

function doorBarLine(
  rooms: RoomQuantities[],
  specOf: (zoneId: string) => string | undefined,
): DerivedLine | null {
  const sides = new Map<string, string[]>()
  for (const q of rooms)
    for (const id of q.doorIds) sides.set(id, [...(sides.get(id) ?? []), q.zoneId])
  const barred: string[][] = []
  for (const zoneIds of sides.values()) {
    const specs = zoneIds.map(specOf)
    if (zoneIds.length === 1) specs.push(undefined)
    if (specs.some(Boolean) && new Set(specs).size > 1)
      barred.push(zoneIds.filter((z) => specOf(z)))
  }
  if (!barred.length) return null
  const shares: Record<string, number> = {}
  for (const zoneIds of barred) {
    for (const z of zoneIds) shares[z] = (shares[z] ?? 0) + 1 / zoneIds.length / barred.length
  }
  return {
    key: 'flooring:doorbars',
    stage: 'flooring',
    kind: 'doorbar',
    label: 'Door bars',
    need: barred.length,
    needUnit: 'count',
    quantity: barred.length,
    unit: 'item',
    coverage: null,
    working: `${plural(barred.length, 'doorway')} where the flooring changes → ${plural(barred.length, 'bar')}`,
    roomShares: shares,
  }
}

function itemLine(
  key: string,
  kind: LineKind,
  label: string,
  working: string,
  roomShares: Record<string, number>,
): DerivedLine {
  return {
    key,
    stage: 'flooring',
    kind,
    label,
    need: 1,
    needUnit: 'count',
    quantity: 1,
    unit: 'item',
    coverage: null,
    working,
    roomShares,
  }
}

export function flooringLines(rooms: RoomQuantities[], state: RenovationState): DerivedLine[] {
  const specs = new Map(state.flooringSpecs.map((s) => [s.id, s]))
  const groups = new Map<string, SpecGroup>()
  for (const q of rooms) {
    const r = q.renovation
    const spec = r.flooringSpecId ? specs.get(r.flooringSpecId) : undefined
    if (!spec) continue
    const group = groups.get(spec.id) ?? { spec, rooms: [] }
    group.rooms.push({ q, r })
    groups.set(spec.id, group)
  }
  if (!groups.size) return []

  const specByZone = new Map(rooms.map((q) => [q.zoneId, q.renovation.flooringSpecId]))
  const specOf = (zoneId: string) => {
    const id = specByZone.get(zoneId)
    return id && specs.has(id) ? id : undefined
  }
  const lines = [...groups.values()].flatMap((g) => specLines(g, state))
  const bars = doorBarLine(rooms, specOf)
  if (bars) lines.push(bars)
  const allRooms = [...groups.values()].flatMap((g) => g.rooms)
  lines.push(
    itemLine(
      'flooring:removal',
      'removal',
      'Lift carpet and grippers',
      'Carpet and gripper removal',
      sharesBy(allRooms),
    ),
  )

  const tools = new Set<ToolId>(
    [...groups.values()].flatMap((g) => FLOORING_TOOLS[g.spec.floorType]),
  )
  for (const id of tools)
    lines.push(itemLine(`tool:${id}`, 'tool', TOOL_NAMES[id], 'Tool for the job', {}))
  return lines
}

const FLOOR_WORDS: Record<FloorType, string> = {
  solid: 'solid wood',
  engineered: 'engineered wood',
  laminate: 'laminate',
  lvt: 'luxury vinyl tile',
}

export function defaultQuery(line: DerivedLine, state: RenovationState): string {
  const specId = line.key.split(':')[1]
  const spec = state.flooringSpecs.find((s) => s.id === specId)
  switch (line.kind) {
    case 'boards':
      return spec
        ? `${FLOOR_WORDS[spec.floorType]}${spec.pattern === 'straight' ? '' : ` ${spec.pattern}`} flooring`
        : 'wood flooring'
    case 'underlay':
      return spec?.floorType === 'lvt' ? 'lvt underlay' : 'wood flooring underlay'
    case 'dpm':
      return 'damp proof membrane roll'
    case 'scotia':
      return `scotia beading ${state.settings.trimLengthM}m`
    case 'doorbar':
      return 'wood door threshold bar'
    case 'removal':
      return ''
    case 'tool':
      return line.label
  }
}
