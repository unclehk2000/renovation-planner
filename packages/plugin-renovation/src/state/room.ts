import type { AnyNode } from '@pascal-app/core'
import { RoomRenovation } from './schema'

export interface RoomRenovationRead {
  room: RoomRenovation
  invalid: boolean
}

/** A room's own renovation settings, stored on its zone so they travel with the room when it is copied. */
export function readRoomRenovation(zone: AnyNode | undefined): RoomRenovationRead {
  const stored = (zone?.metadata as Record<string, unknown> | undefined)?.renovation
  if (stored === undefined) return { room: {}, invalid: false }
  const parsed = RoomRenovation.safeParse(stored)
  return parsed.success ? { room: parsed.data, invalid: false } : { room: {}, invalid: true }
}
