import { type CSSProperties, useCallback, useEffect, useState } from 'react'
import type { RenovationState } from '../state/schema'
import { updateRenovation } from '../state/store'
import { S } from '../strings'

/**
 * The app's Tailwind build does not scan this package, so layout uses inline styles on the
 * host's CSS variables; Pascal's own controls bring their own classes.
 */
export const styles = {
  stack: { display: 'flex', flexDirection: 'column', gap: 6 },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: 8,
    borderRadius: 8,
    border: '1px solid var(--border)',
  },
  title: { fontSize: 13, fontWeight: 500, color: 'var(--foreground)' },
  muted: { fontSize: 12, color: 'var(--muted-foreground)' },
  heading: { fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)', marginTop: 6 },
  error: { fontSize: 12, color: 'var(--destructive, #dc2626)' },
  field: {
    height: 28,
    width: '100%',
    borderRadius: 7,
    padding: '0 10px',
    fontSize: 13,
    background: 'var(--control)',
    color: 'var(--foreground)',
    boxShadow: 'var(--control-shadow)',
    border: 'none',
  },
  fieldset: { border: 'none', margin: 0, padding: 0, minWidth: 0 },
} satisfies Record<string, CSSProperties>

/** `updateRenovation` that reports a failed change as a message instead of throwing into React. */
export function useSafeUpdate() {
  const [error, setError] = useState<string | null>(null)
  /** Runs a scene write, turning a refusal into a message instead of an exception. */
  const run = useCallback((action: () => void) => {
    try {
      action()
      setError(null)
      return true
    } catch (e) {
      setError(S.updateFailed(e instanceof Error ? e.message : String(e)))
      return false
    }
  }, [])
  const update = useCallback(
    (change: (state: RenovationState) => void) => run(() => updateRenovation(change)),
    [run],
  )
  return { update, run, error }
}

export function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" style={styles.error}>
      {error}
    </p>
  ) : null
}

/** A text field that commits once, on blur or Enter, so typing is one undo step. */
export function TextField({
  label,
  value,
  onCommit,
  disabled,
  placeholder,
}: {
  label: string
  value: string
  onCommit: (value: string) => void
  disabled?: boolean
  placeholder?: string
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const commit = () => {
    if (draft !== value) onCommit(draft)
  }
  return (
    <input
      aria-label={label}
      disabled={disabled}
      onBlur={commit}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
        if (e.key === 'Escape') setDraft(value)
      }}
      placeholder={placeholder ?? label}
      style={styles.field}
      type="text"
      value={draft}
    />
  )
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <select
      aria-label={label}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as T)}
      style={styles.field}
      value={value}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

export function InvalidNotice({ invalid }: { invalid: boolean }) {
  return invalid ? (
    <p role="status" style={styles.error}>
      {S.invalidData}
    </p>
  ) : null
}
