import { type AnyNode, DoorNode, LevelNode, WallNode, ZoneNode } from '@pascal-app/core'

export const levelId = 'level_rooms_test'
type Point = [number, number]

function wall(id: string, start: Point, end: Point): AnyNode {
  return WallNode.parse({ id, parentId: levelId, start, end, thickness: 0.1, height: 2.4 }) as AnyNode
}

function wallsAround(prefix: string, ring: Point[]): AnyNode[] {
  return ring.map((start, i) => wall(`wall_${prefix}_${i}`, start, ring[(i + 1) % ring.length]!))
}

function zone(id: string, name: string, polygon: Point[], extra: Record<string, unknown> = {}): AnyNode {
  return ZoneNode.parse({ id, parentId: levelId, name, polygon, autoFromWalls: false, ...extra }) as AnyNode
}

function door(id: string, wallId: string, alongWall: number, width = 0.8): AnyNode {
  return DoorNode.parse({
    id,
    parentId: wallId,
    wallId,
    position: [alongWall, 1, 0],
    width,
    height: 2.0,
  }) as AnyNode
}

function record(nodes: AnyNode[]): Record<string, AnyNode> {
  const level = LevelNode.parse({ id: levelId, level: 0, height: 2.5 }) as AnyNode
  return Object.fromEntries([level, ...nodes].map((node) => [node.id, node]))
}

const singleRing: Point[] = [
  [0, 0],
  [4.1, 0],
  [4.1, 3.1],
  [0, 3.1],
]

/** One room: 4.10 × 3.10 m wall centre lines, 0.10 m walls (4.00 × 3.00 m inside), a door on the first wall. */
export function singleRoomNodes(zoneExtra: Record<string, unknown> = {}): Record<string, AnyNode> {
  return record([
    ...wallsAround('single', singleRing),
    zone('zone_single', 'Lounge', singleRing, zoneExtra),
    door('door_1', 'wall_single_0', 2.05),
  ])
}

/** Two 4.00 × 3.00 m rooms side by side, sharing `wall_mid` and the door on it. */
export function twoRoomNodes(): Record<string, AnyNode> {
  const outer: Point[] = [
    [0, 0],
    [4.1, 0],
    [8.2, 0],
    [8.2, 3.1],
    [4.1, 3.1],
    [0, 3.1],
  ]
  return record([
    ...wallsAround('two', outer),
    wall('wall_mid', [4.1, 0], [4.1, 3.1]),
    zone('zone_left', 'Lounge', singleRing),
    zone('zone_right', 'Dining', [
      [4.1, 0],
      [8.2, 0],
      [8.2, 3.1],
      [4.1, 3.1],
    ]),
    door('door_mid', 'wall_mid', 1.55),
  ])
}

/** An L-shaped room: 6.0 × 3.0 m plus 3.0 × 3.0 m inside (27 m², 24 m perimeter). */
export function lShapedNodes(): Record<string, AnyNode> {
  const ring: Point[] = [
    [0, 0],
    [6.1, 0],
    [6.1, 3.1],
    [3.1, 3.1],
    [3.1, 6.1],
    [0, 6.1],
  ]
  return record([...wallsAround('l', ring), zone('zone_l', 'Kitchen diner', ring)])
}
