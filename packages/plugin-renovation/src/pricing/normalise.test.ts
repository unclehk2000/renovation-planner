import { expect, test } from 'bun:test'
import type { DerivedLine } from '../flooring'
import type { CoverageKind, Product } from '../state/schema'
import {
  coverageKindFor,
  isStale,
  lineCostPence,
  normaliseResult,
  parseCoverage,
  pricePence,
  unitPricePence,
} from './normalise'

const T = '2026-12-12T10:00:00.000Z'

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    title: 'Oak flooring',
    retailer: 'B&Q',
    url: 'https://example.co.uk/p1',
    pricePence: 4000,
    unit: 'pack',
    coverage: 2.22,
    source: 'serpapi',
    fetchedAt: T,
    ...overrides,
  }
}

const boardsLine: DerivedLine = {
  key: 'flooring:s1:boards',
  stage: 'flooring',
  kind: 'boards',
  label: 'Engineered oak – boards',
  need: 13.2,
  needUnit: 'm2',
  quantity: 6,
  unit: 'pack',
  coverage: 2.22,
  working: '',
  roomShares: { zone_single: 1 },
}

test.each([
  ['Oak Engineered Flooring 14mm 2.22m² Pack', 'area', 2.22],
  ['Laminate 1.86 m2 per pack', 'area', 1.86],
  ['Pack of 8 - 2.13sqm', 'area', 2.13],
  ['Underlay 10 sq m roll', 'area', 10],
  ['Scotia 18mm x 18mm 2.4m', 'length', 2.4],
  ['Pine scotia 2400mm', 'length', 2.4],
  ['Door bar', 'item', null],
  ['Oak flooring sample', 'area', null],
])('parses %s', (title, kind, expected) => {
  expect(parseCoverage(title, kind as CoverageKind)).toBe(expected)
})

test('reads £ prices and rejects other currencies', () => {
  expect(pricePence({ title: 't', source: 's', price: '£1,234.50' })).toBe(123450)
  expect(pricePence({ title: 't', source: 's', price: '£24.99', extracted_price: 24.99 })).toBe(
    2499,
  )
  expect(
    pricePence({ title: 't', source: 's', price: '$24.99', extracted_price: 24.99 }),
  ).toBeNull()
  expect(pricePence({ title: 't', source: 's', extracted_price: 24.99 })).toBeNull()
})

test('keeps a result without coverage so the owner can enter it', () => {
  const p = normaliseResult(
    {
      title: 'Oak flooring',
      source: 'B&Q',
      price: '£40.00',
      product_link: 'https://example.co.uk/p',
    },
    'area',
    'pack',
    T,
  )
  expect(p).not.toBeNull()
  expect(p!.coverage).toBeNull()
  expect(p!.retailer).toBe('B&Q')
  expect(p!.pricePence).toBe(4000)
  expect(p!.source).toBe('serpapi')
})

test('drops results with no link or no £ price', () => {
  expect(
    normaliseResult({ title: 'Oak 2.22m²', source: 'B&Q', price: '£40.00' }, 'area', 'pack', T),
  ).toBeNull()
  expect(
    normaliseResult(
      {
        title: 'Oak 2.22m²',
        source: 'Shop',
        price: '€40.00',
        product_link: 'https://example.com/p',
      },
      'area',
      'pack',
      T,
    ),
  ).toBeNull()
})

test('gives the same id to the same link when the result has no product id', () => {
  const r = {
    title: 'Oak',
    source: 'B&Q',
    price: '£40.00',
    product_link: 'https://example.co.uk/p',
  }
  expect(normaliseResult(r, 'area', 'pack', T)!.id).toBe(normaliseResult(r, 'area', 'pack', T)!.id)
})

test('works out unit price and line cost with the product’s own pack size', () => {
  expect(unitPricePence(product({ pricePence: 4000, coverage: 2.22 }))).toBe(1802)
  expect(unitPricePence(product({ unit: 'item', coverage: null, pricePence: 1200 }))).toBe(1200)
  expect(unitPricePence(product({ coverage: null }))).toBeNull()
  expect(lineCostPence(boardsLine, product({ pricePence: 4000, coverage: 2.22 }))).toBe(24000)
  expect(lineCostPence(boardsLine, product({ pricePence: 4500, coverage: 2.4 }))).toBe(27000)
})

test('marks prices older than 7 days as stale', () => {
  const now = new Date(T)
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString()
  expect(isStale(product({ fetchedAt: daysAgo(8) }), now, 7)).toBe(true)
  expect(isStale(product({ fetchedAt: daysAgo(6) }), now, 7)).toBe(false)
})

test('maps each line kind to the coverage it is bought by', () => {
  expect(coverageKindFor.boards).toBe('area')
  expect(coverageKindFor.scotia).toBe('length')
  expect(coverageKindFor.removal).toBe('item')
})
