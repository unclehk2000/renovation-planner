import { expect, test } from 'bun:test'
import { singleRoomNodes, twoRoomNodes } from './__fixtures__/rooms'
import { budgetCsv, budgetSummary, shoppingListByRetailer } from './budget'
import { type DerivedLine, flooringLines } from './flooring'
import { roomQuantities } from './quantities'
import { createRenovationState } from './state/defaults'
import type { FlooringSpec, Product, RenovationState } from './state/schema'

const T = '2026-12-12T10:00:00.000Z'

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

function product(
  id: string,
  pricePence: number,
  coverage: number | null,
  retailer = 'B&Q',
): Product {
  return {
    id,
    title: id,
    retailer,
    url: `https://example.co.uk/${id}`,
    pricePence,
    unit: coverage === null ? 'item' : 'pack',
    coverage,
    source: 'manual',
    fetchedAt: T,
  }
}

function choose(state: RenovationState, key: string, p: Product, alternatives: Product[] = []) {
  state.products.push(p, ...alternatives)
  state.choices[key] = { chosenProductId: p.id, alternativeIds: alternatives.map((a) => a.id) }
}

/** The single room with the four flooring products chosen. */
function pricedSingleRoom(): { state: RenovationState; lines: DerivedLine[] } {
  const state = createRenovationState()
  state.flooringSpecs = [spec()]
  choose(state, 'flooring:s1:boards', product('boards', 4000, 2.22))
  choose(state, 'flooring:s1:underlay', product('underlay', 1500, 10))
  choose(state, 'flooring:s1:scotia', product('scotia', 650, 2.4, 'Wickes'))
  choose(state, 'flooring:doorbars', product('doorbar', 1200, null, 'Wickes'))
  return {
    state,
    lines: flooringLines(
      roomQuantities(singleRoomNodes({ metadata: { renovation: { flooringSpecId: 's1' } } })),
      state,
    ),
  }
}

const nonTool = (lines: DerivedLine[]) => lines.filter((l) => l.kind !== 'tool')

test('totals the single room', () => {
  const { state, lines } = pricedSingleRoom()
  const s = budgetSummary(nonTool(lines), state)
  expect(s.subtotalPence).toBe(32100)
  expect(s.contingencyPence).toBe(3210)
  expect(s.totalPence).toBe(35310)
  expect(s.byStage.flooring).toBe(32100)
  expect(s.byRoom.zone_single).toBe(32100)
  expect(s.missingPrices).toBe(0)
})

test('splits shared lines by room so room totals add up exactly', () => {
  const state = createRenovationState()
  state.flooringSpecs = [spec({ packCoverageM2: 2.4 })]
  choose(state, 'flooring:s1:boards', product('boards', 4000, 2.4))
  const rooms = roomQuantities(twoRoomNodes()).map((q) => ({
    ...q,
    renovation: { flooringSpecId: 's1' },
  }))
  const lines = flooringLines(rooms, state)
  const s = budgetSummary(lines, state)
  expect(s.byRoom).toEqual({ zone_left: 22000, zone_right: 22000 })
})

test('allocates rounding remainders so room totals equal the line cost', () => {
  const state = createRenovationState()
  const line: DerivedLine = {
    key: 'flooring:doorbars',
    stage: 'flooring',
    kind: 'doorbar',
    label: 'Door bars',
    need: 1,
    needUnit: 'count',
    quantity: 1,
    unit: 'item',
    coverage: null,
    working: '',
    roomShares: { a: 1 / 3, b: 1 / 3, c: 1 / 3 },
  }
  choose(state, line.key, product('bar', 1000, null))
  const s = budgetSummary([line], state)
  expect(Object.values(s.byRoom).reduce((a, b) => a + b, 0)).toBe(1000)
})

test('shows the saving when a pinned alternative is cheaper', () => {
  const { state, lines } = pricedSingleRoom()
  choose(state, 'flooring:s1:boards', product('boards-240', 4500, 2.4), [
    product('boards-222', 4000, 2.22),
  ])
  const boards = budgetSummary(lines, state).lines.find((l) => l.key === 'flooring:s1:boards')!
  expect(boards.costPence).toBe(27000)
  expect(boards.cheapestPence).toBe(24000)
  expect(boards.savingPence).toBe(3000)
})

test('leaves owned tools and unpriced lines out of the total', () => {
  const { state, lines } = pricedSingleRoom()
  state.ownedTools = ['tapping-block']
  delete state.choices['flooring:s1:underlay']
  const s = budgetSummary(lines, state)
  const block = s.lines.find((l) => l.key === 'tool:tapping-block')!
  expect(block.owned).toBe(true)
  expect(block.costPence).toBe(0)
  const toolLines = lines.filter((l) => l.kind === 'tool').length
  expect(s.missingPrices).toBe(1 + toolLines - 1)
  expect(s.subtotalPence).toBe(32100 - 3000)
  expect(s.wholeJobPence).toBe(0)
})

test('counts carpet removal as free unless a product is chosen', () => {
  const { state, lines } = pricedSingleRoom()
  const removal = budgetSummary(nonTool(lines), state).lines.find(
    (l) => l.key === 'flooring:removal',
  )!
  expect(removal.costPence).toBe(0)
})

test('ignores choices for lines that no longer exist', () => {
  const { state, lines } = pricedSingleRoom()
  choose(state, 'flooring:gone:boards', product('ghost', 9999, 1))
  expect(budgetSummary(nonTool(lines), state).subtotalPence).toBe(32100)
})

test('writes the CSV', () => {
  const { state, lines } = pricedSingleRoom()
  const csv = budgetCsv(budgetSummary(nonTool(lines), state), { zone_single: 'Lounge' }).split('\n')
  expect(csv[0]).toBe('Stage,Item,Quantity,Cost (£),Cheapest (£),Saving (£)')
  expect(csv).toContain('flooring,Engineered oak – boards,6,240.00,240.00,')
  expect(csv).toContain('Room,Lounge,,321.00,,')
  expect(csv).toContain('Total,,,353.10,,')
})

test('groups the shopping list by retailer', () => {
  const { state, lines } = pricedSingleRoom()
  const groups = shoppingListByRetailer(budgetSummary(nonTool(lines), state), state)
  expect(groups.map((g) => g.retailer)).toEqual(['B&Q', 'Wickes'])
  expect(groups[0]!.totalPence).toBe(27000)
  expect(groups[0]!.items[0]).toEqual({
    label: 'Engineered oak – boards',
    quantity: 6,
    url: 'https://example.co.uk/boards',
    costPence: 24000,
  })
  expect(groups[1]!.totalPence).toBe(5100)
})
