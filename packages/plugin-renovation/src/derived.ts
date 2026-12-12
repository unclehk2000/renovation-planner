import { type AnyNode, useScene } from '@pascal-app/core'
import { useMemo, useRef } from 'react'
import { type DerivedLine, flooringLines } from './flooring'
import { type RoomQuantities, roomQuantities } from './quantities'
import type { RenovationState } from './state/schema'
import { stateHolderId, useRenovation } from './state/store'

type Nodes = Readonly<Record<string, AnyNode>>

export interface Derived {
  rooms: RoomQuantities[]
  lines: DerivedLine[]
  state: RenovationState
  invalid: boolean
}

/** True when the scenes differ only in the node that holds the renovation state. */
function sameGeometry(a: Nodes, b: Nodes, holderId: string | null): boolean {
  if (a === b) return true
  const keys = Object.keys(b)
  if (keys.length !== Object.keys(a).length) return false
  return keys.every((key) => key === holderId || a[key] === b[key])
}

/**
 * Rooms, shopping lines and state, derived from the scene.
 * Room quantities run a wall union per room, so they are recomputed only when something other
 * than the renovation state holder changes: a renovation edit alone does not redo the geometry.
 */
export function useDerived(): Derived {
  const nodes = useScene((s) => s.nodes)
  const holderId = useScene((s) => stateHolderId(s.nodes, s.rootNodeIds))
  const { state, invalid } = useRenovation()
  const cache = useRef<{ nodes: Nodes; rooms: RoomQuantities[] } | null>(null)

  const rooms = useMemo(() => {
    const previous = cache.current
    if (previous && sameGeometry(previous.nodes, nodes, holderId)) return previous.rooms
    const next = roomQuantities(nodes)
    cache.current = { nodes, rooms: next }
    return next
  }, [nodes, holderId])
  const lines = useMemo(() => flooringLines(rooms, state), [rooms, state])

  return { rooms, lines, state, invalid }
}
