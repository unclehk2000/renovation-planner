import { afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { act } from 'react'
import { singleRoomNodes } from '../__fixtures__/rooms'
import { current, seedScene, seedSiteMetadata } from '../__fixtures__/scene'
import { createRenovationState } from '../state/defaults'
import type { Product, RenovationState } from '../state/schema'
import { readRenovation } from '../state/store'
import { ShoppingSection } from './shopping-section'
import { blur, button, byLabel, click, setValue, text, useTestDom } from './test-dom'

const dom = useTestDom()
const boards = 'flooring:s1:boards'
const realFetch = globalThis.fetch

function state(extra: (s: RenovationState) => void = () => {}): RenovationState {
  const s = createRenovationState()
  s.settings.searchLocation = 'Birmingham, England, United Kingdom'
  s.flooringSpecs.push({
    id: 's1',
    name: 'Engineered oak',
    floorType: 'engineered',
    pattern: 'straight',
    packCoverageM2: null,
    underlayBuiltIn: false,
    subfloor: 'timber',
    skirtingStays: true,
  })
  extra(s)
  return s
}

const oak = (pricePence: number, coverage: number): Product => ({
  id: `oak_${pricePence}`,
  title: `Oak ${coverage}m²`,
  retailer: 'B&Q',
  url: 'https://www.diy.com/oak',
  pricePence,
  unit: 'pack',
  coverage,
  source: 'serpapi',
  fetchedAt: new Date().toISOString(),
})

type Route = (init?: RequestInit) => Response
function stubFetch(routes: Record<string, Route>) {
  const fn = mock(async (url: string | URL | Request, init?: RequestInit) => {
    const route = routes[String(url)]
    if (!route) throw new Error(`unexpected fetch ${String(url)}`)
    return route(init)
  })
  globalThis.fetch = fn as unknown as typeof fetch
  return fn
}

const usage = () => Response.json({ used: 200, left: 50, warn: true })
const prices = () =>
  Response.json({
    searchedAt: new Date().toISOString(),
    results: [
      {
        title: 'Oak Flooring 2.40m² pack',
        source: 'Wickes',
        price: '£45.00',
        product_link: 'https://wickes.co.uk/a',
      },
      {
        title: 'Oak Flooring 2.22m² pack',
        source: 'B&Q',
        price: '£40.00',
        product_link: 'https://diy.com/b',
      },
      {
        title: 'Oak Flooring sample',
        source: 'Topps',
        price: '£2.00',
        product_link: 'https://topps.com/c',
      },
    ],
  })

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-result-row]')]
const within = (el: HTMLElement, name: string) =>
  [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)!

beforeEach(() =>
  seedScene(Object.values(singleRoomNodes({ metadata: { renovation: { flooringSpecId: 's1' } } }))),
)
afterEach(() => {
  globalThis.fetch = realFetch
})

test('search, choose and see the line cost', async () => {
  seedSiteMetadata({ renovation: state() })
  const fetchFn = stubFetch({ '/api/prices/usage': usage, '/api/prices': prices })
  await dom.render(<ShoppingSection />)
  await settle()
  expect(text()).toContain('50 searches left this month')

  await click(button('Search prices for Engineered oak – boards'))
  await settle()
  const body = JSON.parse(
    String(fetchFn.mock.calls.find(([url]) => url === '/api/prices')![1]!.body),
  )
  expect(body).toEqual({
    q: 'engineered wood flooring',
    location: 'Birmingham, England, United Kingdom',
  })
  expect(rows()[0]!.textContent).toContain('£18.02/m²') // sorted by unit price
  expect(rows()[1]!.textContent).toContain('£18.75/m²')
  expect(rows()[2]!.textContent).toContain('Enter coverage') // no pack size → last

  await click(within(rows()[0]!, 'Choose'))
  expect(text()).toContain('6 packs · £240.00')
  const saved = readRenovation(...current()).state
  expect(saved.products.find((p) => p.id === saved.choices[boards]!.chosenProductId)).toMatchObject(
    {
      retailer: 'B&Q',
      pricePence: 4000,
      coverage: 2.22,
    },
  )
})

test('a quota error shows its message and keeps the chosen product', async () => {
  const chosen = oak(4000, 2.22)
  seedSiteMetadata({
    renovation: state((s) => {
      s.products.push(chosen)
      s.choices[boards] = { chosenProductId: chosen.id, alternativeIds: [] }
    }),
  })
  stubFetch({
    '/api/prices/usage': usage,
    '/api/prices': () => Response.json({ error: 'quota' }, { status: 429 }),
  })
  await dom.render(<ShoppingSection />)
  await settle()
  const before = readRenovation(...current()).state

  await click(button('Search prices for Engineered oak – boards'))
  await settle()
  expect(text()).toContain("This month's searches are used up")
  expect(readRenovation(...current()).state).toEqual(before)
  expect(text()).toContain('6 packs · £240.00')
})

test('search is disabled until a location is set', async () => {
  seedSiteMetadata({
    renovation: state((s) => {
      s.settings.searchLocation = ''
    }),
  })
  stubFetch({ '/api/prices/usage': usage, '/api/prices': prices })
  await dom.render(<ShoppingSection />)
  await settle()
  expect(button('Search prices for Engineered oak – boards').disabled).toBe(true)

  const location = byLabel<HTMLInputElement>('Search location')
  await setValue(location, 'Leeds, England, United Kingdom')
  await blur(location)
  expect(readRenovation(...current()).state.settings.searchLocation).toBe(
    'Leeds, England, United Kingdom',
  )
  expect(button('Search prices for Engineered oak – boards').disabled).toBe(false)
})

test('usage that cannot be read shows nothing', async () => {
  seedSiteMetadata({ renovation: state() })
  stubFetch({
    '/api/prices/usage': () => Response.json({ error: 'no-key' }, { status: 503 }),
    '/api/prices': prices,
  })
  await dom.render(<ShoppingSection />)
  await settle()
  expect(text()).not.toContain('searches left')
})
