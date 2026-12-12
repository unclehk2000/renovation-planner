import { ActionButton, SliderControl, ToggleControl } from '@pascal-app/editor'
import type {
  FlooringSpec,
  FloorType,
  LayPattern,
  RenovationState,
  Subfloor,
} from '../state/schema'
import { S } from '../strings'
import { SelectField, styles, TextField } from './ui'

type Update = (change: (state: RenovationState) => void) => boolean

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }))

function newSpecId(): string {
  return `spec_${crypto.randomUUID().slice(0, 8)}`
}

export function newSpec(): FlooringSpec {
  return {
    id: newSpecId(),
    name: S.newSpecName,
    floorType: 'engineered',
    pattern: 'straight',
    packCoverageM2: null,
    underlayBuiltIn: false,
    subfloor: 'timber',
    skirtingStays: true,
  }
}

function SpecCard({
  spec,
  state,
  update,
}: {
  spec: FlooringSpec
  state: RenovationState
  update: Update
}) {
  const edit = (change: (target: FlooringSpec) => void) =>
    update((s) => {
      const target = s.flooringSpecs.find((candidate) => candidate.id === spec.id)
      if (target) change(target)
    })

  return (
    <fieldset aria-label={spec.name} style={{ ...styles.fieldset, ...styles.card }}>
      <TextField
        label={S.specName}
        onCommit={(name) =>
          edit((t) => {
            t.name = name
          })
        }
        value={spec.name}
      />
      <SelectField
        label={S.floorType}
        onChange={(floorType: FloorType) =>
          edit((t) => {
            t.floorType = floorType
          })
        }
        options={options(S.floorTypes)}
        value={spec.floorType}
      />
      <SelectField
        label={S.pattern}
        onChange={(pattern: LayPattern) =>
          edit((t) => {
            t.pattern = pattern
          })
        }
        options={options(S.patterns)}
        value={spec.pattern}
      />
      <SliderControl
        label={S.packCoverage}
        max={20}
        min={0}
        onChange={() => {}}
        onCommit={(value) =>
          edit((t) => {
            t.packCoverageM2 = value > 0 ? value : null
          })
        }
        precision={2}
        step={0.01}
        unit="m²"
        value={spec.packCoverageM2 ?? 0}
      />
      <SliderControl
        label={S.specWaste}
        max={50}
        min={0}
        onChange={() => {}}
        onCommit={(value) =>
          edit((t) => {
            t.wastePct = value
          })
        }
        precision={0}
        step={1}
        unit="%"
        value={spec.wastePct ?? state.settings.wastePct[spec.pattern]}
      />
      {spec.wastePct !== undefined && (
        <ActionButton
          label={S.useDefaultWaste}
          onClick={() =>
            edit((t) => {
              delete t.wastePct
            })
          }
          type="button"
        />
      )}
      <ToggleControl
        checked={spec.underlayBuiltIn}
        label={S.underlayBuiltIn}
        onChange={(checked) =>
          edit((t) => {
            t.underlayBuiltIn = checked
          })
        }
      />
      <SelectField
        label={S.subfloor}
        onChange={(subfloor: Subfloor) =>
          edit((t) => {
            t.subfloor = subfloor
          })
        }
        options={options(S.subfloors)}
        value={spec.subfloor}
      />
      <ToggleControl
        checked={spec.skirtingStays}
        label={S.skirtingStays}
        onChange={(checked) =>
          edit((t) => {
            t.skirtingStays = checked
          })
        }
      />
      <ActionButton
        aria-label={S.deleteSpec(spec.name)}
        label={S.deleteSpec(spec.name)}
        onClick={() =>
          update((s) => {
            s.flooringSpecs = s.flooringSpecs.filter((candidate) => candidate.id !== spec.id)
            for (const [zoneId, room] of Object.entries(s.rooms)) {
              if (room.flooringSpecId !== spec.id) continue
              delete room.flooringSpecId
              if (Object.keys(room).length === 0) delete s.rooms[zoneId]
            }
          })
        }
        type="button"
      />
    </fieldset>
  )
}

/** Creates, edits and deletes flooring specs. Each change is one scene update. */
export function SpecEditor({
  state,
  update,
  disabled,
}: {
  state: RenovationState
  update: Update
  disabled: boolean
}) {
  return (
    <div style={styles.stack}>
      <p style={styles.heading}>{S.specsHeading}</p>
      {!disabled &&
        state.flooringSpecs.map((spec) => (
          <SpecCard key={spec.id} spec={spec} state={state} update={update} />
        ))}
      <ActionButton
        disabled={disabled}
        label={S.addSpec}
        onClick={() =>
          update((s) => {
            s.flooringSpecs.push(newSpec())
          })
        }
        type="button"
      />
    </div>
  )
}
