import { handlePriceRequest } from '@renovation/pascal-plugin/server'

export const dynamic = 'force-dynamic'

export function POST(request: Request) {
  return handlePriceRequest(request, { key: process.env.SERPAPI_KEY, fetchFn: fetch })
}
