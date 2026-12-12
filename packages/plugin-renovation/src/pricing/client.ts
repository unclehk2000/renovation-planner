import type { PriceErrorCode, PriceRequest, SearchUsage } from '../server/serpapi'
import type { SerpShoppingResult } from './normalise'

export class PriceClientError extends Error {
  readonly code: PriceErrorCode

  constructor(code: PriceErrorCode) {
    super(code)
    this.name = 'PriceClientError'
    this.code = code
  }
}

async function call<T>(fetchFn: typeof fetch, url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetchFn(url, init)
  } catch {
    throw new PriceClientError('network')
  }
  const body = (await res.json().catch(() => ({}))) as { error?: PriceErrorCode }
  if (!res.ok) throw new PriceClientError(body.error ?? 'upstream')
  return body as T
}

export function searchPrices(
  req: PriceRequest,
  fetchFn: typeof fetch = fetch,
): Promise<{ results: SerpShoppingResult[]; searchedAt: string }> {
  return call(fetchFn, '/api/prices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  })
}

export function fetchUsage(fetchFn: typeof fetch = fetch): Promise<SearchUsage> {
  return call(fetchFn, '/api/prices/usage')
}
