import { beforeEach, expect, test } from 'bun:test'
import { useScene } from '@pascal-app/core'
import {
  buildingId,
  current,
  seedScene,
  seedSiteMetadata,
  siteMetadata,
} from '../__fixtures__/scene'
import { createRenovationState } from './defaults'
import { readRenovation, stateHolderId, updateRenovation } from './store'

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
