import { handleUsageRequest } from '@renovation/pascal-plugin/server'

export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  return handleUsageRequest(request, { key: process.env.SERPAPI_KEY, fetchFn: fetch })
}
