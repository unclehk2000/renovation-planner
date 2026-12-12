import { beforeEach, expect, test } from 'bun:test'
import { type AnyNode, type AnyNodeId, useScene, ZoneNode } from '@pascal-app/core'
import {
  buildingId,
  current,
  levelId,
  seedScene,
  seedSiteMetadata,
  siteMetadata,
} from '../__fixtures__/scene'
import { createRenovationState } from './defaults'
import {
  deleteFlooringSpec,
  readRenovation,
  readRoomRenovation,
  stateHolderId,
  updateRenovation,
  updateRoomRenovation,
} from './store'

beforeEach(() => {
  seedScene()
})

test('a scene without renovation data reads as the default state', () => {
  expect(readRenovation(...current())).toEqual({ state: createRenovationState(), invalid: false })
})

test('an update writes to the site metadata as one undo step', () => {
  updateRenovation((s) => {
    s.settings.searchLocation = 'Birmingham, England, United Kingdom'
  })
  const stored = siteMetadata().renovation as { settings: { searchLocation: string } }
  expect(stored.settings.searchLocation).toBe('Birmingham, England, United Kingdom')
  expect(useScene.temporal.getState().pastStates).toHaveLength(1)
  useScene.temporal.getState().undo()
  expect(siteMetadata().renovation).toBeUndefined()
})

test('an update that changes nothing records nothing', () => {
  updateRenovation(() => {})
  expect(useScene.temporal.getState().pastStates).toHaveLength(0)
  expect(siteMetadata().renovation).toBeUndefined()
})

test('never overwrites invalid stored state', () => {
  seedSiteMetadata({ renovation: { version: 2 } })
  expect(readRenovation(...current()).invalid).toBe(true)
  expect(() =>
    updateRenovation((s) => {
      s.ownedTools.push('spacers')
    }),
  ).toThrow('Renovation data in this scene is not valid')
  expect(siteMetadata().renovation).toEqual({ version: 2 })
})

test('falls back to the first root when the scene has no site', () => {
  seedScene([], { withoutSite: true })
  expect(stateHolderId(...current())).toBe(buildingId)
})

test('keeps other metadata keys on the holder', () => {
  seedSiteMetadata({ note: 'x' })
  updateRenovation((s) => {
    s.ownedTools.push('spacers')
  })
  expect(siteMetadata().note).toBe('x')
  expect((siteMetadata().renovation as { ownedTools: string[] }).ownedTools).toEqual(['spacers'])
})

test('rejects a change that breaks the schema without writing it', () => {
  expect(() =>
    updateRenovation((s) => {
      s.settings.contingencyPct = 80
    }),
  ).toThrow()
  expect(siteMetadata().renovation).toBeUndefined()
})

const zoneId = 'zone_store_test'

function seedWithZone(metadata: Record<string, unknown> = {}) {
  seedScene([
    ZoneNode.parse({
      id: zoneId,
      parentId: levelId,
      name: 'Lounge',
      polygon: [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3],
      ],
      metadata,
    }) as AnyNode,
  ])
}

function zoneMetadata(): Record<string, unknown> {
  return (useScene.getState().nodes[zoneId as AnyNodeId]?.metadata ?? {}) as Record<string, unknown>
}

test('a room edit writes to the zone as one undo step', () => {
  seedWithZone({ note: 'x' })
  updateRoomRenovation(zoneId, (room) => {
    room.flooringSpecId = 's1'
  })
  expect(zoneMetadata()).toEqual({ note: 'x', renovation: { flooringSpecId: 's1' } })
  expect(readRoomRenovation(useScene.getState().nodes[zoneId as AnyNodeId])).toEqual({
    room: { flooringSpecId: 's1' },
    invalid: false,
  })
  expect(useScene.temporal.getState().pastStates).toHaveLength(1)
  useScene.temporal.getState().undo()
  expect(zoneMetadata()).toEqual({ note: 'x' })
})

test('clearing every room setting removes the key from the zone', () => {
  seedWithZone({ renovation: { flooringSpecId: 's1' } })
  updateRoomRenovation(zoneId, (room) => {
    delete room.flooringSpecId
  })
  expect('renovation' in zoneMetadata()).toBe(false)
})

test('never overwrites a room with invalid stored data', () => {
  seedWithZone({ renovation: { areaOverrideM2: -4 } })
  expect(readRoomRenovation(useScene.getState().nodes[zoneId as AnyNodeId]).invalid).toBe(true)
  expect(() =>
    updateRoomRenovation(zoneId, (room) => {
      room.flooringSpecId = 's1'
    }),
  ).toThrow('Renovation data in this room is not valid')
  expect(zoneMetadata()).toEqual({ renovation: { areaOverrideM2: -4 } })
})

test('deleting a spec clears it from its rooms in one undo step', () => {
  seedWithZone({ renovation: { flooringSpecId: 's1', areaOverrideM2: 10 } })
  updateRenovation((s) => {
    s.flooringSpecs.push({
      id: 's1',
      name: 'Oak',
      floorType: 'engineered',
      pattern: 'straight',
      packCoverageM2: 2.22,
      underlayBuiltIn: false,
      subfloor: 'timber',
      skirtingStays: true,
    })
  })
  const before = useScene.temporal.getState().pastStates.length
  deleteFlooringSpec('s1')
  expect(readRenovation(...current()).state.flooringSpecs).toEqual([])
  expect(zoneMetadata()).toEqual({ renovation: { areaOverrideM2: 10 } })
  expect(useScene.temporal.getState().pastStates).toHaveLength(before + 1)
  useScene.temporal.getState().undo()
  expect(zoneMetadata()).toEqual({ renovation: { flooringSpecId: 's1', areaOverrideM2: 10 } })
})
