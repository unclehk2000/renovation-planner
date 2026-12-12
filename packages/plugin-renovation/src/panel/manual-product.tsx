import { ActionButton } from '@pascal-app/editor'
import { useState } from 'react'
import type { DerivedLine } from '../flooring'
import type { Product } from '../state/schema'
import { S } from '../strings'
import { styles } from './ui'

const positive = (text: string) => {
  const value = Number.parseFloat(text.replace(/[£,\s]/g, ''))
  return Number.isFinite(value) && value > 0 ? value : null
}

/** Builds a manual product from the form, or null when a field is missing or malformed. */
export function manualProduct(
  line: DerivedLine,
  form: { title: string; retailer: string; url: string; price: string; coverage: string },
  now: Date,
): Product | null {
  const price = positive(form.price)
  const coverage = line.unit === 'item' ? null : positive(form.coverage)
  if (!form.title.trim() || !form.retailer.trim() || !/^https?:\/\/\S+$/.test(form.url.trim()))
    return null
  if (price === null || (line.unit !== 'item' && coverage === null)) return null
  return {
    id: `manual_${crypto.randomUUID().slice(0, 8)}`,
    title: form.title.trim(),
    retailer: form.retailer.trim(),
    url: form.url.trim(),
    pricePence: Math.round(price * 100),
    unit: line.unit,
    coverage,
    source: 'manual',
    fetchedAt: now.toISOString(),
  }
}

const EMPTY = { title: '', retailer: '', url: '', price: '', coverage: '' }

export function ManualProduct({
  line,
  onAdd,
}: {
  line: DerivedLine
  onAdd: (product: Product) => void
}) {
  const [form, setForm] = useState(EMPTY)
  const [invalid, setInvalid] = useState(false)
  const field = (key: keyof typeof EMPTY, label: string) => (
    <input
      aria-label={`${label}, ${line.label}`}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      placeholder={label}
      style={styles.field}
      type="text"
      value={form[key]}
    />
  )

  return (
    <div style={styles.card}>
      {field('title', S.manualTitle)}
      {field('retailer', S.manualRetailer)}
      {field('url', S.manualUrl)}
      {field('price', S.manualPrice)}
      {line.unit !== 'item' && field('coverage', S.manualCoverage(line.unit))}
      {invalid && <p style={styles.error}>{S.manualInvalid}</p>}
      <ActionButton
        label={S.manualAdd}
        onClick={() => {
          const product = manualProduct(line, form, new Date())
          setInvalid(product === null)
          if (!product) return
          onAdd(product)
          setForm(EMPTY)
        }}
        type="button"
      />
    </div>
  )
}
