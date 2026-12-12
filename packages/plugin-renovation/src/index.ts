import type { Plugin } from '@pascal-app/core'
import type { EditorHostPanel, EditorHostView } from '@pascal-app/editor'
import { S } from './strings'

export const renovationPlugin: Plugin = { id: 'renovation:planner', apiVersion: 1, nodes: [] }

export const renovationHostPanel: EditorHostPanel = {
  id: 'renovation:planner:panel',
  label: S.pluginLabel,
  icon: { kind: 'iconify', name: 'lucide:hammer' },
  component: () => import('./panel/renovation-panel'),
  pluginId: renovationPlugin.id,
  description: S.pluginDescription,
  defaultInstalled: true,
}

export const budgetHostView: EditorHostView = {
  id: 'renovation:planner:budget',
  label: S.budgetLabel,
  icon: { kind: 'iconify', name: 'lucide:receipt' },
  component: () => import('./view/budget-view'),
  pluginId: renovationPlugin.id,
}

export { createRenovationState } from './state/defaults'
export * from './state/schema'
export { readRenovation, stateHolderId, updateRenovation, useRenovation } from './state/store'
