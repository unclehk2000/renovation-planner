import { expect, test } from 'bun:test'
import { singleRoomNodes, twoRoomNodes } from './__fixtures__/rooms'
import { type DerivedLine, defaultQuery, flooringLines, unitsFor } from './flooring'
import { type RoomQuantities, roomQuantities } from './quantities'
import { createRenovationState } from './state/defaults'
import type { FlooringSpec, RenovationState, RoomRenovation } from './state/schema'

const singleRoom = roomQuantities(singleRoomNodes())
const twoRooms = roomQuantities(twoRoomNodes())

function spec(overrides: Partial<FlooringSpec> = {}): FlooringSpec {
  return {
    id: 's1',
    name: 'Engineered oak',
    floorType: 'engineered',
    pattern: 'straight',
    packCoverageM2: 2.22,
    underlayBuiltIn: false,
    subfloor: 'timber',
    skirtingStays: true,
    ...overrides,
  }
}

const assignments = new WeakMap<RenovationState, Record<string, RoomRenovation>>()

/** A state with these specs; `assign` gives rooms their spec, applied by `linesFor`. */
function stateWith(specs: FlooringSpec[], assign: Record<string, string>): RenovationState {
  const state = createRenovationState()
  state.flooringSpecs = specs
  assignments.set(
    state,
    Object.fromEntries(
      Object.entries(assign).map(([zoneId, specId]) => [zoneId, { flooringSpecId: specId }]),
    ),
  )
  return state
}

/** flooringLines with each room carrying the settings `stateWith` assigned to it. */
function linesFor(rooms: RoomQuantities[], state: RenovationState): DerivedLine[] {
  const assign = assignments.get(state) ?? {}
  return flooringLines(
    rooms.map((q) => ({ ...q, renovation: assign[q.zoneId] ?? q.renovation })),
    state,
  )
}

function byKey(lines: DerivedLine[]): Record<string, DerivedLine> {
  return Object.fromEntries(lines.map((line) => [line.key, line]))
}

const single = () => stateWith([spec()], { zone_single: 's1' })

test('costs the single room: 6 packs, 2 underlay rolls, 6 scotia lengths, 1 door bar', () => {
  const lines = byKey(linesFor(singleRoom, single()))
  expect(lines['flooring:s1:boards']!.quantity).toBe(6)
  expect(lines['flooring:s1:boards']!.working).toBe('12.00 m² × 1.10 ÷ 2.22 m² = 5.95 → 6 packs')
  expect(lines['flooring:s1:underlay']!.quantity).toBe(2)
  expect(lines['flooring:s1:scotia']!.need).toBeCloseTo(13.2, 2)
  expect(lines['flooring:s1:scotia']!.quantity).toBe(6)
  expect(lines['flooring:doorbars']!.quantity).toBe(1)
  expect(lines['tool:tapping-block']).toBeDefined()
  expect(lines['flooring:s1:boards']!.roomShares).toEqual({ zone_single: 1 })
})

test('uses 15% waste for herringbone: 7 packs', () => {
  const state = stateWith([spec({ pattern: 'herringbone' })], { zone_single: 's1' })
  expect(byKey(linesFor(singleRoom, state))['flooring:s1:boards']!.quantity).toBe(7)
})

test('pools rooms sharing a spec and survives float error: 11 packs at 2.40 m²', () => {
  const state = stateWith([spec({ packCoverageM2: 2.4 })], { zone_left: 's1', zone_right: 's1' })
  const boards = byKey(linesFor(twoRooms, state))['flooring:s1:boards']!
  expect(boards.quantity).toBe(11)
  expect(boards.roomShares.zone_left).toBeCloseTo(0.5, 6)
  expect(unitsFor(26.400000000000002, 2.4)).toBe(11)
})

test('adds no door bar between rooms on the same spec', () => {
  const state = stateWith([spec()], { zone_left: 's1', zone_right: 's1' })
  expect(byKey(linesFor(twoRooms, state))['flooring:doorbars']).toBeUndefined()
})

test('adds one door bar when the rooms either side have different specs', () => {
  const state = stateWith([spec(), spec({ id: 's2', name: 'Laminate', floorType: 'laminate' })], {
    zone_left: 's1',
    zone_right: 's2',
  })
  expect(byKey(linesFor(twoRooms, state))['flooring:doorbars']!.quantity).toBe(1)
})

test('prefers the chosen product coverage over the spec value', () => {
  const state = single()
  state.products = [
    {
      id: 'p1',
      title: 'Oak 3.00m²',
      retailer: 'B&Q',
      url: 'https://example.co.uk/p1',
      pricePence: 5000,
      unit: 'pack',
      coverage: 3,
      source: 'manual',
      fetchedAt: '2026-12-12T00:00:00Z',
    },
  ]
  state.choices['flooring:s1:boards'] = { chosenProductId: 'p1', alternativeIds: [] }
  expect(byKey(linesFor(singleRoom, state))['flooring:s1:boards']!.quantity).toBe(5)
})

test('asks for coverage when neither product nor spec gives one', () => {
  const state = stateWith([spec({ packCoverageM2: null })], { zone_single: 's1' })
  const boards = byKey(linesFor(singleRoom, state))['flooring:s1:boards']!
  expect(boards.quantity).toBeNull()
  expect(boards.needsInput).toBe('coverage')
})

test('asks for an area when the room area is unknown', () => {
  const unknown: RoomQuantities[] = [{ ...singleRoom[0]!, floorAreaM2: null, perimeterM: null }]
  const boards = byKey(linesFor(unknown, single()))['flooring:s1:boards']!
  expect(boards.quantity).toBeNull()
  expect(boards.needsInput).toBe('area')
})

test('uses an area override when given', () => {
  const state = single()
  assignments.get(state)!.zone_single!.areaOverrideM2 = 10
  expect(byKey(linesFor(singleRoom, state))['flooring:s1:boards']!.need).toBeCloseTo(11.0, 6)
})

test('omits underlay when built in, scotia when skirting comes off, and adds DPM on concrete', () => {
  const state = stateWith(
    [spec({ underlayBuiltIn: true, skirtingStays: false, subfloor: 'concrete' })],
    {
      zone_single: 's1',
    },
  )
  const lines = byKey(linesFor(singleRoom, state))
  expect(lines['flooring:s1:underlay']).toBeUndefined()
  expect(lines['flooring:s1:scotia']).toBeUndefined()
  expect(lines['flooring:s1:dpm']!.need).toBeCloseTo(12.0, 2)
  expect(lines['flooring:s1:dpm']!.needsInput).toBe('coverage')
})

test('ignores rooms assigned to a missing spec', () => {
  const state = stateWith([], { zone_single: 'gone' })
  expect(linesFor(singleRoom, state)).toEqual([])
})

test('adds one carpet-removal task when any room has a spec', () => {
  expect(byKey(linesFor(singleRoom, single()))['flooring:removal']!.quantity).toBe(1)
  expect(byKey(linesFor(singleRoom, createRenovationState()))['flooring:removal']).toBeUndefined()
})

test('builds default queries', () => {
  const state = stateWith([spec({ pattern: 'herringbone' })], { zone_single: 's1' })
  const lines = byKey(linesFor(singleRoom, state))
  expect(defaultQuery(lines['flooring:s1:boards']!, state)).toBe(
    'engineered wood herringbone flooring',
  )
  expect(defaultQuery(lines['flooring:s1:underlay']!, state)).toBe('wood flooring underlay')
  expect(defaultQuery(lines['flooring:s1:scotia']!, state)).toBe('scotia beading 2.4m')
  expect(defaultQuery(lines['flooring:doorbars']!, state)).toBe('wood door threshold bar')
  expect(defaultQuery(lines['flooring:removal']!, state)).toBe('')
  expect(defaultQuery(lines['tool:tapping-block']!, state)).toBe('Tapping block')
})
