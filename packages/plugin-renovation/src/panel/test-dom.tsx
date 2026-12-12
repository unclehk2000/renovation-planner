import { afterEach, beforeEach } from 'bun:test'
import { Window } from 'happy-dom'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'

/** Installs a happy-dom window per test and returns a render helper. */
export function useTestDom() {
  let dom: Window
  let root: Root
  let saved: Record<string, unknown>

  beforeEach(() => {
    dom = new Window({ width: 1280, height: 800, url: 'http://localhost:3002/' })
    Object.assign(dom.HTMLElement.prototype, {
      setPointerCapture() {},
      releasePointerCapture() {},
      hasPointerCapture: () => false,
    })
    const replaced = {
      window: dom,
      document: dom.document,
      navigator: dom.navigator,
      Element: dom.Element,
      HTMLElement: dom.HTMLElement,
      HTMLInputElement: dom.HTMLInputElement,
      MutationObserver: dom.MutationObserver,
      ResizeObserver: dom.ResizeObserver,
      getComputedStyle: dom.getComputedStyle.bind(dom),
      requestAnimationFrame: (cb: FrameRequestCallback) =>
        setTimeout(() => cb(performance.now()), 0),
      cancelAnimationFrame: (id: number) => clearTimeout(id),
      IS_REACT_ACT_ENVIRONMENT: true,
    }
    saved = Object.fromEntries(
      Object.keys(replaced).map((key) => [key, Reflect.get(globalThis, key)]),
    )
    Object.assign(globalThis, replaced)
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    Object.assign(globalThis, saved)
    await dom.happyDOM.close()
  })

  return {
    render: (node: ReactNode) => act(async () => root.render(node)),
  }
}

export const text = () => document.body.textContent ?? ''

export function byLabel<T extends HTMLElement = HTMLElement>(label: string): T {
  const found = [...document.querySelectorAll('[aria-label]')].find(
    (el) => el.getAttribute('aria-label') === label,
  )
  if (!found) throw new Error(`No element labelled "${label}"`)
  return found as T
}

export function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll('button')].find(
    (b) => b.getAttribute('aria-label') === name || b.textContent?.trim() === name,
  )
  if (!found) throw new Error(`No button "${name}"`)
  return found
}

export const click = (el: HTMLElement) => act(async () => el.click())

const testWindow = () => window as unknown as Window

/**
 * Sets a text input or select the way a user would. react-dom is loaded before the test window
 * exists, so it watches inputs through focus and key events: focus, set, input, then a keyup.
 */
export async function setValue(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const w = testWindow()
  await act(async () => {
    el.dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }) as never)
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value)
    el.dispatchEvent(new w.Event('input', { bubbles: true }) as never)
    el.dispatchEvent(new w.Event('change', { bubbles: true }) as never)
    el.dispatchEvent(new w.KeyboardEvent('keyup', { bubbles: true }) as never)
  })
}

export async function blur(el: HTMLElement) {
  await act(async () => {
    el.dispatchEvent(new (testWindow().FocusEvent)('focusout', { bubbles: true }) as never)
  })
}

export async function pressEnter(el: HTMLElement) {
  await act(async () => {
    el.dispatchEvent(
      new (testWindow().KeyboardEvent)('keydown', { key: 'Enter', bubbles: true }) as never,
    )
  })
}

/** Types a value into a Pascal SliderControl: click its value, type, press Enter. */
export async function typeInSlider(label: string, value: string) {
  await click(byLabel(`Edit ${label}`))
  const input = byLabel<HTMLInputElement>(label)
  await setValue(input, value)
  await pressEnter(input)
}
