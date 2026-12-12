import { SliderControl } from '@pascal-app/editor'
import { useDerived } from '../derived'
import type { RoomQuantities } from '../quantities'
import type { RenovationState, RoomRenovation } from '../state/schema'
import { deleteFlooringSpec, updateRoomRenovation } from '../state/store'
import { formatM, formatM2, S } from '../strings'
import { SpecEditor } from './spec-editor'
import { ErrorLine, InvalidNotice, SelectField, styles, useSafeUpdate } from './ui'

type Run = ReturnType<typeof useSafeUpdate>['run']

const NONE = ''

function measure(value: number | null, format: (v: number) => string, approximate: boolean) {
  if (value === null) return S.areaNeeded
  return `${approximate ? '≈ ' : ''}${format(value)}`
}

function RoomRow({
  room,
  state,
  run,
  sceneInvalid,
}: {
  room: RoomQuantities
  state: RenovationState
  run: Run
  sceneInvalid: boolean
}) {
  const disabled = sceneInvalid || room.renovationInvalid
  const editRoom = (change: (r: RoomRenovation) => void) =>
    run(() => updateRoomRenovation(room.zoneId, change))
  const stored = room.renovation
  const specExists = state.flooringSpecs.some((spec) => spec.id === stored.flooringSpecId)
  const area = stored.areaOverrideM2 ?? room.floorAreaM2
  const perimeter = stored.perimeterOverrideM ?? room.perimeterM
  const approximate = room.approximate && stored.areaOverrideM2 === undefined

  return (
    <div style={styles.card}>
      <div style={styles.row}>
        <span style={styles.title}>{room.name}</span>
        <span style={styles.muted} title={approximate ? S.approximateHint : undefined}>
          {measure(area, formatM2, approximate)} · {measure(perimeter, formatM, approximate)}
        </span>
      </div>
      {room.renovationInvalid && <p style={styles.muted}>{S.roomInvalid}</p>}
      <SelectField
        disabled={disabled}
        label={S.roomFlooring(room.name)}
        onChange={(specId) =>
          editRoom((r) => {
            r.flooringSpecId = specId === NONE ? undefined : specId
          })
        }
        options={[
          { value: NONE, label: S.noFlooring },
          ...state.flooringSpecs.map((spec) => ({ value: spec.id, label: spec.name })),
        ]}
        value={specExists ? stored.flooringSpecId! : NONE}
      />
      {!disabled && (
        <>
          <SliderControl
            ariaLabel={`${S.areaOverride}, ${room.name}`}
            label={S.areaOverride}
            max={1000}
            min={0}
            onChange={() => {}}
            onCommit={(value) =>
              editRoom((r) => {
                r.areaOverrideM2 = value > 0 ? value : undefined
              })
            }
            precision={2}
            step={0.01}
            unit="m²"
            value={stored.areaOverrideM2 ?? 0}
          />
          <SliderControl
            ariaLabel={`${S.perimeterOverride}, ${room.name}`}
            label={S.perimeterOverride}
            max={1000}
            min={0}
            onChange={() => {}}
            onCommit={(value) =>
              editRoom((r) => {
                r.perimeterOverrideM = value > 0 ? value : undefined
              })
            }
            precision={2}
            step={0.01}
            unit="m"
            value={stored.perimeterOverrideM ?? 0}
          />
        </>
      )}
    </div>
  )
}

/** Rooms with their measured size, flooring spec and overrides, plus the spec editor. */
export function RoomsSection() {
  const { rooms, state, invalid } = useDerived()
  const { update, run, error } = useSafeUpdate()

  return (
    <div style={styles.stack}>
      <InvalidNotice invalid={invalid} />
      <ErrorLine error={error} />
      {rooms.length === 0 && <p style={styles.muted}>{S.noRooms}</p>}
      {rooms.map((room) => (
        <RoomRow key={room.zoneId} room={room} run={run} sceneInvalid={invalid} state={state} />
      ))}
      {rooms.length > 0 && !invalid && <p style={styles.muted}>{S.overrideHint}</p>}
      <SpecEditor
        disabled={invalid}
        onDelete={(specId) => run(() => deleteFlooringSpec(specId))}
        state={state}
        update={update}
      />
    </div>
  )
}
