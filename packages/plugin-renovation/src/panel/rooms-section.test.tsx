import { beforeEach, expect, test } from 'bun:test'
import { useScene } from '@pascal-app/core'
import { act } from 'react'
import { singleRoomNodes } from '../__fixtures__/rooms'
import { current, seedScene, seedSiteMetadata } from '../__fixtures__/scene'
import { readRenovation } from '../state/store'
import { RoomsSection } from './rooms-section'
import { blur, button, byLabel, click, setValue, text, typeInSlider, useTestDom } from './test-dom'

const zoneId = 'zone_single'
const dom = useTestDom()

beforeEach(() => seedScene(Object.values(singleRoomNodes())))

test('assigning a spec updates the scene and the room line', async () => {
  await dom.render(<RoomsSection />)
  await click(button('Add flooring spec'))
  const name = byLabel<HTMLInputElement>('Spec name')
  await setValue(name, 'Engineered oak')
  await blur(name)
  await typeInSlider('Pack coverage', '2.22')
  const spec = readRenovation(...current()).state.flooringSpecs[0]!
  expect(spec).toMatchObject({ name: 'Engineered oak', pattern: 'straight', packCoverageM2: 2.22 })

  await setValue(byLabel<HTMLSelectElement>('Flooring for Lounge'), spec.id)
  expect(text()).toContain('12.00 m²')
  expect(readRenovation(...current()).state.rooms[zoneId]!.flooringSpecId).toBe(spec.id)

  await act(async () => useScene.temporal.getState().undo())
  expect(readRenovation(...current()).state.rooms[zoneId]).toBeUndefined()
})

test('shows the read-only message for invalid stored data', async () => {
  seedSiteMetadata({ renovation: { version: 2 } })
  await dom.render(<RoomsSection />)
  expect(text()).toContain("Renovation data in this scene can't be read")
  const controls = [
    ...document.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, select, button'),
  ]
  expect(controls.length).toBeGreaterThan(0)
  for (const control of controls) expect(control.disabled).toBe(true)
  expect(readRenovation(...current()).invalid).toBe(true)
})
