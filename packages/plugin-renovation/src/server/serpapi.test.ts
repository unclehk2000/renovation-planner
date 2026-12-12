import { expect, mock, test } from 'bun:test'
import { fetchUsage, PriceClientError, searchPrices } from '../pricing/client'
import { handlePriceRequest, handleUsageRequest, isLocalRequest } from './serpapi'

const LOCAL = 'http://localhost:3002'
const body = { q: 'engineered oak flooring', location: 'Birmingham, England, United Kingdom' }

function post(url: string, payload: unknown): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

function fetchReturning(response: Response | 'throw') {
  return mock(async (_input: string | URL | Request) => {
    if (response === 'throw') throw new TypeError('fetch failed')
    return response.clone()
  }) as unknown as typeof fetch & ReturnType<typeof mock>
}

test('builds the UK Google Shopping request', async () => {
  const fetchFn = fetchReturning(
    Response.json({
      shopping_results: [
        { title: 'Oak', source: 'B&Q', price: '£40.00', product_link: 'https://x.co.uk' },
      ],
    }),
  )
  const res = await handlePriceRequest(post(`${LOCAL}/api/prices`, body), { key: 'k', fetchFn })
  const url = new URL(String(fetchFn.mock.calls[0]![0]))
  expect(url.origin + url.pathname).toBe('https://serpapi.com/search.json')
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    engine: 'google_shopping',
    q: 'engineered oak flooring',
    gl: 'uk',
    hl: 'en-gb',
    google_domain: 'google.co.uk',
    location: 'Birmingham, England, United Kingdom',
    sort_by: '1',
    api_key: 'k',
  })
  expect(res.status).toBe(200)
  expect(res.headers.get('Cache-Control')).toBe('no-store')
  const json = (await res.json()) as { results: unknown[]; searchedAt: string }
  expect(json.results).toHaveLength(1)
  expect(Number.isNaN(Date.parse(json.searchedAt))).toBe(false)
})

test.each([
  [undefined, null, 503, 'no-key'],
  ['k', 401, 502, 'invalid-key'],
  ['k', 429, 429, 'quota'],
  ['k', 500, 502, 'upstream'],
  ['k', 'throw', 502, 'network'],
] as const)(
  'maps failures (key %s, upstream %s) to %i %s',
  async (key, upstream, status, error) => {
    const fetchFn = fetchReturning(
      upstream === 'throw'
        ? 'throw'
        : upstream === null
          ? Response.json({})
          : Response.json({ error: 'x' }, { status: upstream }),
    )
    const res = await handlePriceRequest(post(`${LOCAL}/api/prices`, body), { key, fetchFn })
    expect(res.status).toBe(status)
    expect(await res.json()).toEqual({ error })
  },
)

test('treats "no results" as an empty list', async () => {
  const fetchFn = fetchReturning(
    Response.json({ error: "Google hasn't returned any results for this query." }),
  )
  const res = await handlePriceRequest(post(`${LOCAL}/api/prices`, body), { key: 'k', fetchFn })
  expect(res.status).toBe(200)
  expect(((await res.json()) as { results: unknown[] }).results).toEqual([])
})

test.each([
  { q: '', location: 'Birmingham' },
  { q: 'x'.repeat(201), location: 'Birmingham' },
  { q: 'oak', location: 'x'.repeat(101) },
  { q: 'oak', location: 'Birmingham', minPrice: -1 },
  'not json',
])('rejects bad body %#', async (payload) => {
  const fetchFn = fetchReturning(Response.json({}))
  const res = await handlePriceRequest(post(`${LOCAL}/api/prices`, payload), { key: 'k', fetchFn })
  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'bad-request' })
  expect(fetchFn.mock.calls).toHaveLength(0)
})

test('refuses requests that are not local', async () => {
  const fetchFn = fetchReturning(Response.json({}))
  const res = await handlePriceRequest(post('http://192.168.1.5:3002/api/prices', body), {
    key: 'k',
    fetchFn,
  })
  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'forbidden' })
  expect(isLocalRequest(new Request('http://127.0.0.1:3002/'))).toBe(true)
  expect(isLocalRequest(new Request('http://[::1]:3002/'))).toBe(true)
})

test('reports usage from the free Account API and warns at 50 left', async () => {
  const fetchFn = fetchReturning(Response.json({ this_month_usage: 200, plan_searches_left: 50 }))
  const res = await handleUsageRequest(new Request(`${LOCAL}/api/prices/usage`), {
    key: 'k',
    fetchFn,
  })
  const url = new URL(String(fetchFn.mock.calls[0]![0]))
  expect(url.origin + url.pathname).toBe('https://serpapi.com/account.json')
  expect(url.searchParams.get('api_key')).toBe('k')
  expect(await res.json()).toEqual({ used: 200, left: 50, warn: true })
})

test('never includes the key in a response body', async () => {
  const secret = 'sk_live_secret_value'
  for (const upstream of [
    Response.json({ error: `Invalid API key ${secret}` }, { status: 401 }),
    'throw' as const,
  ]) {
    const res = await handlePriceRequest(post(`${LOCAL}/api/prices`, body), {
      key: secret,
      fetchFn: fetchReturning(upstream),
    })
    expect(await res.text()).not.toContain(secret)
  }
})

test('the browser client returns results and throws the route’s error code', async () => {
  const ok = fetchReturning(Response.json({ results: [], searchedAt: '2026-12-12T10:00:00Z' }))
  expect(await searchPrices(body, ok)).toEqual({ results: [], searchedAt: '2026-12-12T10:00:00Z' })
  expect(String(ok.mock.calls[0]![0])).toBe('/api/prices')

  const quota = fetchReturning(Response.json({ error: 'quota' }, { status: 429 }))
  const error = await searchPrices(body, quota).catch((e: unknown) => e)
  expect(error).toBeInstanceOf(PriceClientError)
  expect((error as PriceClientError).code).toBe('quota')

  const offline = fetchReturning('throw')
  expect(((await fetchUsage(offline).catch((e: unknown) => e)) as PriceClientError).code).toBe(
    'network',
  )
})
