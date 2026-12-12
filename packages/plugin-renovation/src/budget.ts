import type { DerivedLine } from './flooring'
import { lineCostPence } from './pricing/normalise'
import type { Product, RenovationState, Stage } from './state/schema'

export interface BudgetLineCost {
  key: string
  label: string
  stage: Stage
  quantity: number | null
  costPence: number | null
  cheapestPence: number | null
  savingPence: number
  owned: boolean
}

export interface BudgetSummary {
  lines: BudgetLineCost[]
  byStage: Partial<Record<Stage, number>>
  byRoom: Record<string, number>
  wholeJobPence: number
  subtotalPence: number
  contingencyPence: number
  totalPence: number
  missingPrices: number
}

export interface RetailerGroup {
  retailer: string
  items: { label: string; quantity: number; url: string; costPence: number }[]
  totalPence: number
}

/** Splits `pence` by `shares` with the largest-remainder method, so the parts add up exactly. */
function allocate(pence: number, shares: Record<string, number>): Record<string, number> {
  const entries = Object.entries(shares)
  const raw = entries.map(([id, share]) => [id, pence * share] as const)
  const parts = Object.fromEntries(raw.map(([id, v]) => [id, Math.floor(v)]))
  let left = pence - Object.values(parts).reduce((a, b) => a + b, 0)
  const byRemainder = [...raw].sort((a, b) => (b[1] % 1) - (a[1] % 1))
  for (const [id] of byRemainder) {
    if (left <= 0) break
    parts[id]! += 1
    left -= 1
  }
  return parts
}

export function budgetSummary(lines: DerivedLine[], state: RenovationState): BudgetSummary {
  const products = new Map(state.products.map((p) => [p.id, p]))
  const owned = new Set(state.ownedTools)
  const summary: BudgetSummary = {
    lines: [],
    byStage: {},
    byRoom: {},
    wholeJobPence: 0,
    subtotalPence: 0,
    contingencyPence: 0,
    totalPence: 0,
    missingPrices: 0,
  }

  for (const line of lines) {
    const isOwned = line.kind === 'tool' && owned.has(line.key.slice('tool:'.length))
    const choice = state.choices[line.key]
    const chosen = choice?.chosenProductId ? products.get(choice.chosenProductId) : undefined
    const pinned = (choice?.alternativeIds ?? [])
      .map((id) => products.get(id))
      .filter((p): p is Product => !!p)

    let costPence: number | null = null
    if (isOwned) costPence = 0
    else if (chosen) costPence = lineCostPence(line, chosen)
    else if (line.kind === 'removal') costPence = 0

    const options = [chosen, ...pinned]
      .filter((p): p is Product => !!p)
      .map((p) => lineCostPence(line, p))
      .filter((c): c is number => c !== null)
    const cheapestPence = isOwned ? 0 : options.length ? Math.min(...options) : null
    const savingPence =
      costPence !== null && cheapestPence !== null ? Math.max(0, costPence - cheapestPence) : 0

    summary.lines.push({
      key: line.key,
      label: line.label,
      stage: line.stage,
      quantity: line.quantity,
      costPence,
      cheapestPence,
      savingPence,
      owned: isOwned,
    })

    if (costPence === null) {
      summary.missingPrices += 1
      continue
    }
    summary.subtotalPence += costPence
    summary.byStage[line.stage] = (summary.byStage[line.stage] ?? 0) + costPence
    if (!Object.keys(line.roomShares).length) {
      summary.wholeJobPence += costPence
      continue
    }
    for (const [zoneId, part] of Object.entries(allocate(costPence, line.roomShares))) {
      summary.byRoom[zoneId] = (summary.byRoom[zoneId] ?? 0) + part
    }
  }

  summary.contingencyPence = Math.round(
    (summary.subtotalPence * state.settings.contingencyPct) / 100,
  )
  summary.totalPence = summary.subtotalPence + summary.contingencyPence
  return summary
}

const money = (pence: number | null) => (pence === null ? '' : (pence / 100).toFixed(2))
const cell = (text: string) => (/[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text)

export function budgetCsv(summary: BudgetSummary, roomNames: Record<string, string>): string {
  const rows = ['Stage,Item,Quantity,Cost (£),Cheapest (£),Saving (£)']
  for (const l of summary.lines) {
    rows.push(
      [
        l.stage,
        cell(l.label),
        l.quantity ?? '',
        money(l.costPence),
        money(l.cheapestPence),
        l.savingPence ? money(l.savingPence) : '',
      ].join(','),
    )
  }
  for (const [zoneId, pence] of Object.entries(summary.byRoom)) {
    rows.push(`Room,${cell(roomNames[zoneId] ?? zoneId)},,${money(pence)},,`)
  }
  if (summary.wholeJobPence) rows.push(`Whole job,,,${money(summary.wholeJobPence)},,`)
  rows.push(`Subtotal,,,${money(summary.subtotalPence)},,`)
  rows.push(`Contingency,,,${money(summary.contingencyPence)},,`)
  rows.push(`Total,,,${money(summary.totalPence)},,`)
  return rows.join('\n')
}

export function shoppingListByRetailer(
  summary: BudgetSummary,
  state: RenovationState,
): RetailerGroup[] {
  const products = new Map(state.products.map((p) => [p.id, p]))
  const groups = new Map<string, RetailerGroup>()
  for (const line of summary.lines) {
    const product = products.get(state.choices[line.key]?.chosenProductId ?? '')
    if (!product || line.owned || !line.costPence || line.quantity === null) continue
    const group = groups.get(product.retailer) ?? {
      retailer: product.retailer,
      items: [],
      totalPence: 0,
    }
    group.items.push({
      label: line.label,
      quantity: line.quantity,
      url: product.url,
      costPence: line.costPence,
    })
    group.totalPence += line.costPence
    groups.set(product.retailer, group)
  }
  return [...groups.values()].sort((a, b) => a.retailer.localeCompare(b.retailer))
}
