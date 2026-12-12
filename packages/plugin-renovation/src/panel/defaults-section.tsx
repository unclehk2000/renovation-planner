import { SliderControl } from '@pascal-app/editor'
import type { LayPattern, RenovationSettings } from '../state/schema'
import { useRenovation } from '../state/store'
import { S } from '../strings'
import { ErrorLine, styles, useSafeUpdate } from './ui'

const PATTERNS: LayPattern[] = ['straight', 'diagonal', 'herringbone']

/** Waste per pattern, underlay roll size, trim length and price staleness. */
export function DefaultsSection() {
  const { state, invalid } = useRenovation()
  const { update, error } = useSafeUpdate()
  const set = (change: (settings: RenovationSettings) => void) => update((s) => change(s.settings))
  const { settings } = state

  if (invalid) return null
  return (
    <div style={styles.stack}>
      <ErrorLine error={error} />
      {PATTERNS.map((pattern) => (
        <SliderControl
          key={pattern}
          label={S.wastePattern(S.patterns[pattern].toLowerCase())}
          max={50}
          min={0}
          onChange={() => {}}
          onCommit={(value) =>
            set((s) => {
              s.wastePct[pattern] = value
            })
          }
          precision={0}
          step={1}
          unit="%"
          value={settings.wastePct[pattern]}
        />
      ))}
      <SliderControl
        label={S.underlayRoll}
        max={50}
        min={0.5}
        onChange={() => {}}
        onCommit={(value) =>
          set((s) => {
            s.underlayRollM2 = value
          })
        }
        precision={1}
        step={0.5}
        unit="m²"
        value={settings.underlayRollM2}
      />
      <SliderControl
        label={S.trimLength}
        max={6}
        min={0.5}
        onChange={() => {}}
        onCommit={(value) =>
          set((s) => {
            s.trimLengthM = value
          })
        }
        precision={2}
        step={0.1}
        unit="m"
        value={settings.trimLengthM}
      />
      <SliderControl
        label={S.staleDays}
        max={90}
        min={1}
        onChange={() => {}}
        onCommit={(value) =>
          set((s) => {
            s.staleDays = Math.round(value)
          })
        }
        precision={0}
        step={1}
        value={settings.staleDays}
      />
    </div>
  )
}
