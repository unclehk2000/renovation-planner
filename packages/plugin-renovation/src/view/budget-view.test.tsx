import { afterEach, beforeEach, expect, test } from 'bun:test'
import { singleRoomNodes } from '../__fixtures__/rooms'
import { current, seedScene, seedSiteMetadata } from '../__fixtures__/scene'
import { button, byLabel, click, text, useTestDom } from '../panel/test-dom'
import { createRenovationState } from '../state/defaults'
import type { Product, RenovationState } from '../state/schema'
import { readRenovation } from '../state/store'
import { FLOORING_TOOLS } from '../tools'
import BudgetView from './budget-view'

const dom = useTestDom()
const T = '2026-12-12T10:00:00.000Z'
const engineeredTools = FLOORING_TOOLS.engineered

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

/** The Task 6 single room: boards £40.00, underlay £15.00, scotia £6.50 and a door bar £12.00. */
function pricedState(ownedTools: readonly string[]): RenovationState {
  const s = createRenovationState()
  s.flooringSpecs = [
    {
      id: 's1',
      name: 'Engineered oak',
      floorType: 'engineered',
      pattern: 'straight',
      packCoverageM2: 2.22,
      underlayBuiltIn: false,
      subfloor: 'timber',
      skirtingStays: true,
    },
  ]
  const choose = (key: string, p: Product) => {
    s.products.push(p)
    s.choices[key] = { chosenProductId: p.id, alternativeIds: [] }
  }
  choose('flooring:s1:boards', product('boards', 4000, 2.22))
  choose('flooring:s1:underlay', product('underlay', 1500, 10))
  choose('flooring:s1:scotia', product('scotia', 650, 2.4, 'Wickes'))
  choose('flooring:doorbars', product('doorbar', 1200, null, 'Wickes'))
  choose('tool:tapping-block', product('block', 1000, null))
  s.ownedTools = [...ownedTools]
  return s
}

const row = (first: string) =>
  [...document.querySelectorAll('tr')].find((tr) => tr.cells[0]?.textContent?.trim() === first)
    ?.textContent ?? ''

let downloads: { name: string; href: string }[]
beforeEach(() => {
  seedScene(Object.values(singleRoomNodes({ metadata: { renovation: { flooringSpecId: 's1' } } })))
  downloads = []
  const w = window as unknown as {
    HTMLAnchorElement: { prototype: HTMLAnchorElement }
    URL: { createObjectURL: (b: Blob) => string; revokeObjectURL: (u: string) => void }
  }
  w.HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, href: this.href })
  }
  w.URL.createObjectURL = () => 'blob:budget'
  w.URL.revokeObjectURL = () => {}
  Object.assign(globalThis, { URL: w.URL })
})
const realURL = globalThis.URL
afterEach(() => Object.assign(globalThis, { URL: realURL }))

test('the budget totals chosen products and exports CSV', async () => {
  seedSiteMetadata({ renovation: pricedState(engineeredTools) })
  await dom.render(<BudgetView />)
  expect(row('Total')).toContain('£353.10')
  expect(row('Subtotal')).toContain('£321.00')
  expect(row('Lounge')).toContain('£321.00')
  expect(text()).not.toContain('not priced yet')

  await click(button('Download CSV'))
  expect(downloads.at(-1)!.name).toMatch(/budget\.csv$/)
})

test('ticking "I own this" takes the tool out of the total', async () => {
  seedSiteMetadata({
    renovation: pricedState(engineeredTools.filter((t) => t !== 'tapping-block')),
  })
  await dom.render(<BudgetView />)
  expect(row('Total')).toContain('£364.10') // (321.00 + 10.00) × 1.10

  await click(byLabel('I own the Tapping block'))
  expect(readRenovation(...current()).state.ownedTools).toContain('tapping-block')
  expect(row('Total')).toContain('£353.10')
})

test('counts lines without a price', async () => {
  const s = pricedState(engineeredTools)
  delete s.choices['flooring:doorbars']
  seedSiteMetadata({ renovation: s })
  await dom.render(<BudgetView />)
  expect(text()).toContain('1 item not priced yet')
  expect(row('Total')).toContain(`£${(((32100 - 1200) * 1.1) / 100).toFixed(2)}`)
})
