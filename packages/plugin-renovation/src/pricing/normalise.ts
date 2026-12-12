import { type DerivedLine, unitsFor } from '../flooring'
import type { CoverageKind, LineKind, Product, ProductUnit } from '../state/schema'

/** A SerpApi Google Shopping result, reduced to the fields this plugin reads. */
export interface SerpShoppingResult {
  title: string
  source: string
  price?: string
  extracted_price?: number
  product_link?: string
  thumbnail?: string
  delivery?: string
  rating?: number
  reviews?: number
  product_id?: string
}

export const coverageKindFor: Record<LineKind, CoverageKind> = {
  boards: 'area',
  underlay: 'area',
  dpm: 'area',
  scotia: 'length',
  doorbar: 'item',
  removal: 'item',
  tool: 'item',
}

const AREA = /(\d+(?:[.,]\d+)?)\s*(?:m²|m2|sq\.?\s?m|sqm|square\s+met(?:re|er)s?)/i
const LENGTH = /(\d+(?:\.\d+)?)\s*(mm|cm|metres?|meters?|m)(?![a-z²\d])/gi
const TO_METRES: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1 }

export function parseCoverage(title: string, kind: CoverageKind): number | null {
  if (kind === 'item') return null
  if (kind === 'area') {
    const match = AREA.exec(title)
    return match ? Number(match[1]!.replace(',', '.')) : null
  }
  const lengths = [...title.matchAll(LENGTH)].map(([, value, unit]) => {
    const factor = TO_METRES[unit!.toLowerCase()] ?? 1
    return Number((Number(value) * factor).toFixed(6))
  })
  const longest = Math.max(0, ...lengths)
  return longest >= 0.5 ? longest : null
}

/** Price in pence, or null unless the listing shows a £ price. */
export function pricePence(r: SerpShoppingResult): number | null {
  if (!r.price?.includes('£')) return null
  if (typeof r.extracted_price === 'number') return Math.round(r.extracted_price * 100)
  const match = /£\s*([\d,]+(?:\.\d+)?)/.exec(r.price)
  return match ? Math.round(Number(match[1]!.replace(/,/g, '')) * 100) : null
}

function hashId(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0
  return `p_${h.toString(16)}`
}

export function normaliseResult(
  r: SerpShoppingResult,
  kind: CoverageKind,
  unit: ProductUnit,
  fetchedAt: string,
): Product | null {
  const url = r.product_link
  const price = pricePence(r)
  if (!url || !/^https?:\/\//.test(url) || price === null) return null
  return {
    id: r.product_id ?? hashId(url),
    title: r.title,
    retailer: r.source,
    url,
    pricePence: price,
    unit,
    coverage: parseCoverage(r.title, kind),
    source: 'serpapi',
    fetchedAt,
    ...(r.thumbnail ? { thumbnail: r.thumbnail } : {}),
  }
}

/** Pence per m², per m, or per item. */
export function unitPricePence(p: Product): number | null {
  if (p.unit === 'item') return p.pricePence
  return p.coverage ? Math.round(p.pricePence / p.coverage) : null
}

/** What this product would cost for the line, using the product's own pack size. */
export function lineCostPence(line: DerivedLine, p: Product): number | null {
  if (line.needUnit === 'count') return line.quantity === null ? null : line.quantity * p.pricePence
  if (line.need === null || !p.coverage) return null
  return unitsFor(line.need, p.coverage) * p.pricePence
}

export function isStale(p: Product, now: Date, staleDays: number): boolean {
  return now.getTime() - Date.parse(p.fetchedAt) > staleDays * 86_400_000
}
