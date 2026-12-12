import {
  type AnyNode,
  type AnyNodeId,
  BuildingNode,
  clearSceneHistory,
  LevelNode,
  SiteNode,
  useScene,
} from '@pascal-app/core'

export const siteId = 'site_renovation_test'
export const buildingId = 'building_renovation_test'
export const levelId = 'level_renovation_test'

/** Site → Building → Level, plus `extra` nodes parented to the level. */
export function seedScene(extra: AnyNode[] = [], options: { withoutSite?: boolean } = {}) {
  const building = BuildingNode.parse({
    id: buildingId,
    parentId: options.withoutSite ? null : siteId,
    children: [levelId],
  })
  const level = LevelNode.parse({
    id: levelId,
    parentId: buildingId,
    level: 0,
    height: 2.5,
    children: extra.filter((node) => node.parentId === levelId).map((node) => node.id),
  })
  const site = SiteNode.parse({ id: siteId, children: [buildingId] })
  const all: AnyNode[] = options.withoutSite ? [building, level, ...extra] : [site, building, level, ...extra]
  useScene.setState({
    nodes: Object.fromEntries(all.map((node) => [node.id, node])) as Record<AnyNodeId, AnyNode>,
    rootNodeIds: [(options.withoutSite ? buildingId : siteId) as AnyNodeId],
    dirtyNodes: new Set<AnyNodeId>(),
    collections: {},
    materials: {},
    installedPlugins: [],
    readOnly: false,
  })
  clearSceneHistory()
}

export function seedSiteMetadata(metadata: Record<string, unknown>) {
  useScene.setState((state) => ({
    nodes: { ...state.nodes, [siteId]: { ...state.nodes[siteId as AnyNodeId], metadata } as AnyNode },
  }))
  clearSceneHistory()
}

export function current() {
  const { nodes, rootNodeIds } = useScene.getState()
  return [nodes, rootNodeIds] as const
}

export function siteMetadata(): Record<string, unknown> {
  return (useScene.getState().nodes[siteId as AnyNodeId]?.metadata ?? {}) as Record<string, unknown>
}
