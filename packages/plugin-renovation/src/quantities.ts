import {
  type AnyNode,
  area,
  type DoorNode,
  deriveZoneQuantityReport,
  difference,
  distanceToBoundary,
  levelWallCover,
  type MultiPolygon,
  type Polygon,
  type Ring,
  type WallNode,
  type ZoneNode,
} from '@pascal-app/core'
import { readRoomRenovation } from './state/room'
import type { RoomRenovation } from './state/schema'

export interface RoomQuantities {
  zoneId: string
  name: string
  levelId: string
  /** Clear floor area after openings when Pascal has a floor plate, else the zone minus wall bodies. */
  floorAreaM2: number | null
  /** Perimeter of the clear outline: outer rings plus holes. */
  perimeterM: number | null
  doorIds: string[]
  doorWidthM: number
  /** True when the floor plate was unavailable and the clear outline was used instead. */
  approximate: boolean
  /** This room's own settings, stored on its zone. */
  renovation: RoomRenovation
  /** The zone holds renovation data that fails validation; it reads as empty and must not be overwritten. */
  renovationInvalid: boolean
}

/** A door counts for a room when its centre lies on the room's centre-line outline. */
const DOOR_ON_OUTLINE_M = 0.05

function ringPerimeter(ring: Ring): number {
  return ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length]!
    return sum + Math.hypot(nx - x, ny - y)
  }, 0)
}

function outlinePerimeter(multi: MultiPolygon): number {
  return multi.reduce(
    (sum, { outer, holes }) =>
      sum + ringPerimeter(outer) + holes.reduce((s, h) => s + ringPerimeter(h), 0),
    0,
  )
}

function doorCentre(door: DoorNode, wall: WallNode): [number, number] {
  const [sx, sy] = wall.start
  const [ex, ey] = wall.end
  const length = Math.hypot(ex - sx, ey - sy)
  const t = length > 0 ? door.position[0] / length : 0
  return [sx + t * (ex - sx), sy + t * (ey - sy)]
}

export function roomQuantities(nodes: Readonly<Record<string, AnyNode>>): RoomQuantities[] {
  const all = Object.values(nodes)
  const zones = all.filter((n): n is ZoneNode => n.type === 'zone')
  const walls = all.filter((n): n is WallNode => n.type === 'wall')
  const doors = all.filter((n): n is DoorNode => n.type === 'door')

  return zones
    .filter((zone) => !zone.roomType)
    .map((zone) => {
      const levelId = zone.parentId ?? ''
      const levelWalls = walls.filter((w) => w.parentId === levelId)
      const footprint: Polygon = { outer: zone.polygon, holes: zone.holes }
      const open =
        zone.polygon.length < 3 || (zone.autoFromWalls && zone.enclosureStatus === 'open')

      const clear = open ? [] : difference(footprint, levelWallCover(levelWalls))
      const clearArea = clear.length ? area(clear) : 0
      const report = open ? null : deriveZoneQuantityReport(zone, nodes)
      const surface = report?.floorSurface.status === 'available' ? report.floorSurface.value : null

      const { room, invalid } = readRoomRenovation(zone)
      const roomDoors = doors.filter((door) => {
        const wall = nodes[door.wallId ?? door.parentId ?? '']
        if (wall?.type !== 'wall' || wall.parentId !== levelId) return false
        return distanceToBoundary([footprint], doorCentre(door, wall)) <= DOOR_ON_OUTLINE_M
      })

      return {
        zoneId: zone.id,
        name: zone.name ?? zone.id,
        levelId,
        floorAreaM2: surface ?? (clearArea > 0 ? clearArea : null),
        perimeterM: clearArea > 0 ? outlinePerimeter(clear) : null,
        doorIds: roomDoors.map((door) => door.id),
        doorWidthM: roomDoors.reduce((sum, door) => sum + door.width, 0),
        approximate: surface === null,
        renovation: room,
        renovationInvalid: invalid,
      }
    })
}
