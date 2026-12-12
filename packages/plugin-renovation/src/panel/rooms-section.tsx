import { SliderControl } from '@pascal-app/editor'
import { useDerived } from '../derived'
import type { RoomQuantities } from '../quantities'
import type { RenovationState, RoomRenovation } from '../state/schema'
import { formatM, formatM2, S } from '../strings'
import { SpecEditor } from './spec-editor'
import { ErrorLine, InvalidNotice, SelectField, styles, useSafeUpdate } from './ui'

type Update = ReturnType<typeof useSafeUpdate>['update']

const NONE = ''

/** Applies `change` to a room's entry, dropping the entry when nothing is left in it. */
function editRoom(update: Update, zoneId: string, change: (room: RoomRenovation) => void) {
  update((s) => {
    const room = { ...s.rooms[zoneId] }
    change(room)
    for (const key of Object.keys(room) as (keyof RoomRenovation)[]) {
      if (room[key] === undefined) delete room[key]
    }
    if (Object.keys(room).length === 0) delete s.rooms[zoneId]
    else s.rooms[zoneId] = room
  })
}

function measure(value: number | null, format: (v: number) => string, approximate: boolean) {
  if (value === null) return S.areaNeeded
  return `${approximate ? '≈ ' : ''}${format(value)}`
}

function RoomRow({
  room,
  state,
  update,
  disabled,
}: {
  room: RoomQuantities
  state: RenovationState
  update: Update
  disabled: boolean
}) {
  const stored = state.rooms[room.zoneId] ?? {}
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
      <SelectField
        disabled={disabled}
        label={S.roomFlooring(room.name)}
        onChange={(specId) =>
          editRoom(update, room.zoneId, (r) => {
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
              editRoom(update, room.zoneId, (r) => {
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
              editRoom(update, room.zoneId, (r) => {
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
  const { update, error } = useSafeUpdate()

  return (
    <div style={styles.stack}>
      <InvalidNotice invalid={invalid} />
      <ErrorLine error={error} />
      {rooms.length === 0 && <p style={styles.muted}>{S.noRooms}</p>}
      {rooms.map((room) => (
        <RoomRow disabled={invalid} key={room.zoneId} room={room} state={state} update={update} />
      ))}
      {rooms.length > 0 && !invalid && <p style={styles.muted}>{S.overrideHint}</p>}
      <SpecEditor disabled={invalid} state={state} update={update} />
    </div>
  )
}
