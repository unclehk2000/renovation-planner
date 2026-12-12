import { ActionButton, ActionGroup } from '@pascal-app/editor'
import { useState } from 'react'
import type { DerivedLine } from '../flooring'
import { lineCostPence, unitPricePence } from '../pricing/normalise'
import type { Product } from '../state/schema'
import { formatPence, S, unitPriceSuffix } from '../strings'
import { styles } from './ui'

const coverageUnit = (unit: Product['unit']) => (unit === 'length' ? 'm' : 'm²')

/** Cheapest per m², per m or per item first; results whose pack size is unknown go last. */
export function sortByUnitPrice(results: Product[]): Product[] {
  return [...results].sort((a, b) => {
    const ua = unitPricePence(a)
    const ub = unitPricePence(b)
    if (ua === null) return ub === null ? 0 : 1
    if (ub === null) return -1
    return ua - ub
  })
}

function parseCoverage(text: string): number | null {
  const value = Number.parseFloat(text.replace(',', '.'))
  return Number.isFinite(value) && value > 0 ? value : null
}

function ResultRow({
  line,
  product,
  chosen,
  pinned,
  canPin,
  onChoose,
  onPin,
}: {
  line: DerivedLine
  product: Product
  chosen: boolean
  pinned: boolean
  canPin: boolean
  onChoose: (product: Product) => void
  onPin: (product: Product) => void
}) {
  const needsCoverage = product.unit !== 'item' && product.coverage === null
  const [coverageText, setCoverageText] = useState('')
  const entered = parseCoverage(coverageText)
  const effective = needsCoverage && entered ? { ...product, coverage: entered } : product
  const unitPrice = unitPricePence(effective)
  const cost = lineCostPence(line, effective)
  const ready = !needsCoverage || entered !== null

  return (
    <div data-result-row style={styles.card}>
      <div style={styles.row}>
        <span style={styles.title}>{product.retailer}</span>
        <span style={styles.title}>{formatPence(product.pricePence)}</span>
      </div>
      <a href={product.url} rel="noreferrer noopener" style={styles.muted} target="_blank">
        {product.title}
      </a>
      <div style={styles.row}>
        <span style={styles.muted}>
          {product.coverage !== null
            ? `${product.coverage} ${coverageUnit(product.unit)} per ${product.unit}`
            : product.unit === 'item'
              ? 'per item'
              : S.enterCoverage}
        </span>
        <span style={styles.muted}>
          {unitPrice !== null ? `${formatPence(unitPrice)}${unitPriceSuffix(product.unit)}` : ''}
          {cost !== null ? ` · ${formatPence(cost)} ${S.forThisLine}` : ''}
        </span>
      </div>
      {needsCoverage && (
        <input
          aria-label={S.coverageFor(product.title)}
          inputMode="decimal"
          onChange={(e) => setCoverageText(e.target.value)}
          placeholder={`${S.enterCoverage} (${coverageUnit(product.unit)} per ${product.unit})`}
          style={styles.field}
          type="text"
          value={coverageText}
        />
      )}
      <ActionGroup>
        <ActionButton
          disabled={!ready || chosen}
          label={chosen ? S.chosen : S.choose}
          onClick={() => onChoose(effective)}
          type="button"
        />
        <ActionButton
          disabled={!ready || pinned || chosen || !canPin}
          label={pinned ? S.pinned : S.pin}
          onClick={() => onPin(effective)}
          title={canPin ? undefined : S.pinLimit}
          type="button"
        />
      </ActionGroup>
    </div>
  )
}

export function SearchResults({
  line,
  results,
  chosenId,
  pinnedIds,
  onChoose,
  onPin,
}: {
  line: DerivedLine
  results: Product[]
  chosenId: string | undefined
  pinnedIds: string[]
  onChoose: (product: Product) => void
  onPin: (product: Product) => void
}) {
  if (results.length === 0) return <p style={styles.muted}>{S.noResults}</p>
  return (
    <div style={styles.stack}>
      {sortByUnitPrice(results).map((product) => (
        <ResultRow
          canPin={pinnedIds.length < 3}
          chosen={product.id === chosenId}
          key={product.id}
          line={line}
          onChoose={onChoose}
          onPin={onPin}
          pinned={pinnedIds.includes(product.id)}
          product={product}
        />
      ))}
    </div>
  )
}
