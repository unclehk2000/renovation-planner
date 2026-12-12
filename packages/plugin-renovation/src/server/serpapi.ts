import type { SerpShoppingResult } from '../pricing/normalise'

export interface PriceRequest {
  q: string
  location: string
  minPrice?: number
  maxPrice?: number
}

export type PriceErrorCode =
  | 'no-key'
  | 'bad-request'
  | 'invalid-key'
  | 'quota'
  | 'network'
  | 'upstream'
  | 'forbidden'

export interface SearchUsage {
  used: number
  left: number
  warn: boolean
}

interface Deps {
  key: string | undefined
  fetchFn: typeof fetch
}

const SEARCH_URL = 'https://serpapi.com/search.json'
const ACCOUNT_URL = 'https://serpapi.com/account.json'
const WARN_AT_LEFT = 50
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])
const RESULT_FIELDS = [
  'title',
  'source',
  'price',
  'extracted_price',
  'product_link',
  'thumbnail',
  'delivery',
  'rating',
  'reviews',
  'product_id',
] as const

function reply(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

const fail = (error: PriceErrorCode, status: number) => reply({ error }, status)

export function isLocalRequest(request: Request): boolean {
  return LOCAL_HOSTS.has(new URL(request.url).hostname)
}

function parsePriceRequest(value: unknown): PriceRequest | null {
  if (!value || typeof value !== 'object') return null
  const { q, location, minPrice, maxPrice } = value as Record<string, unknown>
  if (typeof q !== 'string' || !q.trim() || q.length > 200) return null
  if (typeof location !== 'string' || location.length > 100) return null
  const price = (n: unknown) =>
    n === undefined || (typeof n === 'number' && Number.isFinite(n) && n >= 0)
  if (!price(minPrice) || !price(maxPrice)) return null
  return {
    q: q.trim(),
    location,
    minPrice: minPrice as number | undefined,
    maxPrice: maxPrice as number | undefined,
  }
}

/** Calls SerpApi and maps its failures to our codes. Never echoes the key or upstream text. */
async function callSerpApi(
  url: URL,
  fetchFn: typeof fetch,
): Promise<Record<string, unknown> | Response> {
  let res: Response
  try {
    res = await fetchFn(url.toString())
  } catch {
    return fail('network', 502)
  }
  if (res.status === 401) return fail('invalid-key', 502)
  if (res.status === 429) return fail('quota', 429)
  if (!res.ok) return fail('upstream', 502)
  try {
    return (await res.json()) as Record<string, unknown>
  } catch {
    return fail('upstream', 502)
  }
}

export async function handlePriceRequest(request: Request, deps: Deps): Promise<Response> {
  if (!isLocalRequest(request)) return fail('forbidden', 403)
  if (!deps.key) return fail('no-key', 503)
  const req = parsePriceRequest(await request.json().catch(() => null))
  if (!req) return fail('bad-request', 400)

  const url = new URL(SEARCH_URL)
  const params: Record<string, string> = {
    engine: 'google_shopping',
    q: req.q,
    gl: 'uk',
    hl: 'en-gb',
    google_domain: 'google.co.uk',
    sort_by: '1',
  }
  if (req.location) params.location = req.location
  if (req.minPrice !== undefined) params.min_price = String(req.minPrice)
  if (req.maxPrice !== undefined) params.max_price = String(req.maxPrice)
  for (const [k, v] of Object.entries({ ...params, api_key: deps.key })) url.searchParams.set(k, v)

  const json = await callSerpApi(url, deps.fetchFn)
  if (json instanceof Response) return json
  const searchedAt = new Date().toISOString()
  if (typeof json.error === 'string') {
    if (/returned any results/i.test(json.error)) return reply({ results: [], searchedAt })
    if (/run out of searches/i.test(json.error)) return fail('quota', 429)
    if (/api key/i.test(json.error)) return fail('invalid-key', 502)
    return fail('upstream', 502)
  }
  const raw = Array.isArray(json.shopping_results)
    ? (json.shopping_results as Record<string, unknown>[])
    : []
  const results = raw.map(
    (r) =>
      Object.fromEntries(
        RESULT_FIELDS.filter((f) => r[f] !== undefined).map((f) => [f, r[f]]),
      ) as unknown as SerpShoppingResult,
  )
  return reply({ results, searchedAt })
}

export async function handleUsageRequest(request: Request, deps: Deps): Promise<Response> {
  if (!isLocalRequest(request)) return fail('forbidden', 403)
  if (!deps.key) return fail('no-key', 503)
  const url = new URL(ACCOUNT_URL)
  url.searchParams.set('api_key', deps.key)
  const json = await callSerpApi(url, deps.fetchFn)
  if (json instanceof Response) return json
  const used = Number(json.this_month_usage)
  const left = Number(json.plan_searches_left)
  if (!Number.isFinite(used) || !Number.isFinite(left)) return fail('upstream', 502)
  return reply({ used, left, warn: left <= WARN_AT_LEFT } satisfies SearchUsage)
}
