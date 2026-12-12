import { type AnyNode, type AnyNodeId, useScene } from '@pascal-app/core'
import { useMemo } from 'react'
import { createRenovationState } from './defaults'
import { RenovationState } from './schema'

type Nodes = Readonly<Record<string, AnyNode>>

export interface RenovationRead {
  state: RenovationState
  invalid: boolean
}

/** The node whose metadata holds the renovation state: the site when there is one, else the first root. */
export function stateHolderId(nodes: Nodes, rootNodeIds: readonly string[]): string | null {
  const site = rootNodeIds.find((id) => nodes[id]?.type === 'site')
  return site ?? rootNodeIds[0] ?? null
}

function readHolder(holder: AnyNode | undefined): RenovationRead {
  const stored = (holder?.metadata as Record<string, unknown> | undefined)?.renovation
  if (stored === undefined) return { state: createRenovationState(), invalid: false }
  const parsed = RenovationState.safeParse(stored)
  return parsed.success
    ? { state: parsed.data, invalid: false }
    : { state: createRenovationState(), invalid: true }
}

export function readRenovation(nodes: Nodes, rootNodeIds: readonly string[]): RenovationRead {
  const holderId = stateHolderId(nodes, rootNodeIds)
  return readHolder(holderId ? nodes[holderId] : undefined)
}

/** Applies `change` to a copy of the state and commits it as one scene update (one undo step). */
export function updateRenovation(change: (state: RenovationState) => void): void {
  const { nodes, rootNodeIds } = useScene.getState()
  const holderId = stateHolderId(nodes, rootNodeIds)
  const holder = holderId ? nodes[holderId as AnyNodeId] : undefined
  if (!holderId || !holder) throw new Error('This scene has no node to store renovation data in')
  const { state, invalid } = readHolder(holder)
  if (invalid) throw new Error('Renovation data in this scene is not valid')
  const draft = structuredClone(state)
  change(draft)
  const next = RenovationState.parse(draft)
  if (JSON.stringify(next) === JSON.stringify(state)) return
  useScene.getState().updateNode(holderId as AnyNodeId, {
    metadata: { ...(holder.metadata as Record<string, unknown>), renovation: next },
  })
}

export function useRenovation(): RenovationRead {
  const holder = useScene((s) => {
    const id = stateHolderId(s.nodes, s.rootNodeIds)
    return id ? s.nodes[id as AnyNodeId] : undefined
  })
  return useMemo(() => readHolder(holder), [holder])
}
