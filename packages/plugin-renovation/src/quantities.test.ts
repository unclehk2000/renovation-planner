import { expect, test } from 'bun:test'
import { lShapedNodes, singleRoomNodes, twoRoomNodes } from './__fixtures__/rooms'
import { roomQuantities } from './quantities'

test('measures the single room between wall faces', () => {
  const [q] = roomQuantities(singleRoomNodes())
  expect(q!.floorAreaM2).toBeCloseTo(12.0, 2)
  expect(q!.perimeterM).toBeCloseTo(14.0, 2)
  expect(q!.doorIds).toEqual(['door_1'])
  expect(q!.doorWidthM).toBeCloseTo(0.8, 2)
  expect(q!.approximate).toBe(true)
  expect(q!.name).toBe('Lounge')
})

test('measures an L-shaped room correctly at the inside corner', () => {
  const [q] = roomQuantities(lShapedNodes())
  expect(q!.floorAreaM2).toBeCloseTo(27.0, 2)
  expect(q!.perimeterM).toBeCloseTo(24.0, 2)
})

test('counts a shared door in both rooms', () => {
  const qs = roomQuantities(twoRoomNodes())
  expect(qs).toHaveLength(2)
  for (const q of qs) {
    expect(q.floorAreaM2).toBeCloseTo(12.0, 2)
    expect(q.doorIds).toEqual(['door_mid'])
  }
})

test('returns null area for an open enclosure', () => {
  const [q] = roomQuantities(singleRoomNodes({ autoFromWalls: true, enclosureStatus: 'open' }))
  expect(q!.floorAreaM2).toBeNull()
  expect(q!.perimeterM).toBeNull()
})

test('skips outdoor zones', () => {
  expect(roomQuantities(singleRoomNodes({ roomType: 'patio' }))).toEqual([])
})

test("reads each room's renovation settings from its zone", () => {
  const [q] = roomQuantities(
    singleRoomNodes({ metadata: { renovation: { flooringSpecId: 's1' } } }),
  )
  expect(q!.renovation).toEqual({ flooringSpecId: 's1' })
  expect(q!.renovationInvalid).toBe(false)
  const [plain] = roomQuantities(singleRoomNodes())
  expect(plain!.renovation).toEqual({})
})

test('flags a room whose stored renovation data is invalid', () => {
  const [q] = roomQuantities(
    singleRoomNodes({ metadata: { renovation: { areaOverrideM2: 'big' } } }),
  )
  expect(q!.renovation).toEqual({})
  expect(q!.renovationInvalid).toBe(true)
})
