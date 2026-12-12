import { ActionButton } from '@pascal-app/editor'
import { useCallback, useEffect, useState } from 'react'
import { useDerived } from '../derived'
import { type DerivedLine, defaultQuery } from '../flooring'
import { fetchUsage, PriceClientError, searchPrices } from '../pricing/client'
import { coverageKindFor, isStale, lineCostPence, normaliseResult } from '../pricing/normalise'
import type { SearchUsage } from '../server/serpapi'
import type { LineChoice, Product, RenovationState } from '../state/schema'
import { formatDate, formatPence, quantityText, S } from '../strings'
import { ManualProduct } from './manual-product'
import { SearchResults } from './search-results'
import { ErrorLine, InvalidNotice, styles, TextField, useSafeUpdate } from './ui'

type Update = ReturnType<typeof useSafeUpdate>['update']

const MAX_PINNED = 3

function choiceFor(s: RenovationState, key: string): LineChoice {
  s.choices[key] ??= { alternativeIds: [] }
  return s.choices[key]
}

function upsertProduct(s: RenovationState, product: Product) {
  s.products = [...s.products.filter((p) => p.id !== product.id), product]
}

/** Keeps only products that some line still has chosen or pinned. */
function pruneProducts(s: RenovationState) {
  const used = new Set(
    Object.values(s.choices).flatMap((c) => [c.chosenProductId, ...c.alternativeIds]),
  )
  s.products = s.products.filter((p) => used.has(p.id))
}

function errorMessage(error: unknown): string {
  return error instanceof PriceClientError ? S.priceErrors[error.code] : S.priceErrors.upstream
}

function useUsage() {
  const [usage, setUsage] = useState<SearchUsage | null>(null)
  const refresh = useCallback(() => {
    fetchUsage()
      .then(setUsage)
      .catch(() => setUsage(null))
  }, [])
  useEffect(refresh, [refresh])
  return { usage, refresh }
}

function ShoppingLine({
  line,
  state,
  update,
  onSearched,
}: {
  line: DerivedLine
  state: RenovationState
  update: Update
  onSearched: () => void
}) {
  const choice = state.choices[line.key]
  const fallbackQuery = defaultQuery(line, state)
  const [query, setQuery] = useState(choice?.query ?? fallbackQuery)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [manual, setManual] = useState(false)
  const location = state.settings.searchLocation.trim()
  const byId = new Map(state.products.map((p) => [p.id, p]))
  const chosen = choice?.chosenProductId ? byId.get(choice.chosenProductId) : undefined
  const pinned = (choice?.alternativeIds ?? []).flatMap((id) => byId.get(id) ?? [])
  const cost = chosen ? lineCostPence(line, chosen) : null
  const stale = chosen ? isStale(chosen, new Date(), state.settings.staleDays) : false

  /** One request; the results are stored with the scene, and `afterSearch` runs in the same update. */
  const runSearch = async (afterSearch?: (s: RenovationState, results: Product[]) => void) => {
    const q = query.trim()
    if (busy || !q || !location) return
    setBusy(true)
    setMessage(null)
    try {
      const { results, searchedAt } = await searchPrices({ q, location })
      const products = results.flatMap(
        (r) => normaliseResult(r, coverageKindFor[line.kind], line.unit, searchedAt) ?? [],
      )
      update((s) => {
        const c = choiceFor(s, line.key)
        if (q === fallbackQuery) delete c.query
        else c.query = q
        c.lastSearch = { query: q, searchedAt, results: products }
        afterSearch?.(s, products)
      })
      onSearched()
    } catch (error) {
      setMessage(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const choose = (product: Product) =>
    update((s) => {
      upsertProduct(s, product)
      const c = choiceFor(s, line.key)
      c.chosenProductId = product.id
      c.alternativeIds = c.alternativeIds.filter((id) => id !== product.id)
      pruneProducts(s)
    })

  const pin = (product: Product) =>
    update((s) => {
      const c = choiceFor(s, line.key)
      if (c.alternativeIds.includes(product.id) || c.alternativeIds.length >= MAX_PINNED) return
      upsertProduct(s, product)
      c.alternativeIds.push(product.id)
    })

  const unpin = (id: string) =>
    update((s) => {
      const c = choiceFor(s, line.key)
      c.alternativeIds = c.alternativeIds.filter((other) => other !== id)
      pruneProducts(s)
    })

  const refresh = () =>
    runSearch((s, results) => {
      const fresh = chosen && results.find((p) => p.id === chosen.id)
      if (!fresh) {
        setMessage(S.refreshNotFound)
        return
      }
      upsertProduct(s, { ...fresh, coverage: fresh.coverage ?? chosen.coverage })
    })

  const summary =
    line.quantity === null
      ? null
      : `${quantityText(line.quantity, line.unit, line.kind)}${cost !== null ? ` · ${formatPence(cost)}` : ''}`

  return (
    <div style={styles.card}>
      <span style={styles.title}>{line.label}</span>
      <span style={styles.muted}>{line.working}</span>
      {summary && <span style={styles.title}>{summary}</span>}
      {line.kind === 'removal' ? (
        <span style={styles.muted}>{S.labourOnly}</span>
      ) : (
        <>
          {chosen ? (
            <span style={styles.muted}>
              {chosen.retailer} · {chosen.title}
            </span>
          ) : (
            <span style={styles.muted}>{S.noProduct}</span>
          )}
          {chosen && stale && (
            <div style={styles.row}>
              <span style={styles.muted}>{S.priceFrom(formatDate(chosen.fetchedAt))}</span>
              <ActionButton
                disabled={busy || !location}
                label={S.refresh}
                onClick={refresh}
                type="button"
              />
            </div>
          )}
          {pinned.length > 0 && (
            <div style={styles.stack}>
              <span style={styles.heading}>{S.alternatives}</span>
              {pinned.map((p) => (
                <div key={p.id} style={styles.row}>
                  <span style={styles.muted}>
                    {p.retailer} · {formatPence(p.pricePence)}
                  </span>
                  <ActionButton label={S.choose} onClick={() => choose(p)} type="button" />
                  <ActionButton label={S.unpin} onClick={() => unpin(p.id)} type="button" />
                </div>
              ))}
            </div>
          )}
          <input
            aria-label={S.query(line.label)}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void runSearch()
            }}
            style={styles.field}
            type="text"
            value={query}
          />
          <ActionButton
            aria-label={S.searchPrices(line.label)}
            disabled={busy || !location || !query.trim()}
            label={busy ? S.searching : S.search}
            onClick={() => void runSearch()}
            type="button"
          />
          <ErrorLine error={message} />
          {choice?.lastSearch && (
            <>
              <span style={styles.muted}>
                {S.resultsFrom(formatDate(choice.lastSearch.searchedAt))}
              </span>
              <SearchResults
                chosenId={choice.chosenProductId}
                line={line}
                onChoose={choose}
                onPin={pin}
                pinnedIds={choice.alternativeIds}
                results={choice.lastSearch.results}
              />
            </>
          )}
          <ActionButton label={S.manualToggle} onClick={() => setManual(!manual)} type="button" />
          {manual && (
            <ManualProduct
              line={line}
              onAdd={(product) => {
                choose(product)
                setManual(false)
              }}
            />
          )}
        </>
      )}
    </div>
  )
}

/** Every shopping line with its search, chosen product, pinned alternatives and manual entry. */
export function ShoppingSection() {
  const { lines, state, invalid } = useDerived()
  const { update, error } = useSafeUpdate()
  const { usage, refresh } = useUsage()

  if (invalid) return <InvalidNotice invalid />
  const location = state.settings.searchLocation
  return (
    <div style={styles.stack}>
      {usage && (
        <p style={{ ...styles.muted, color: usage.warn ? 'var(--warning, #d97706)' : undefined }}>
          {S.searchesLeft(usage.left)}
        </p>
      )}
      <TextField
        label={S.searchLocation}
        onCommit={(value) =>
          update((s) => {
            s.settings.searchLocation = value.trim()
          })
        }
        placeholder={S.searchLocationPlaceholder}
        value={location}
      />
      {!location.trim() && <p style={styles.muted}>{S.locationNeeded}</p>}
      <ErrorLine error={error} />
      {lines.length === 0 && <p style={styles.muted}>{S.noLines}</p>}
      {lines.map((line) => (
        <ShoppingLine
          key={line.key}
          line={line}
          onSearched={refresh}
          state={state}
          update={update}
        />
      ))}
    </div>
  )
}
