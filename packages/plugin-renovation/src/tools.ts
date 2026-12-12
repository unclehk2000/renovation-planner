import type { FloorType } from './state/schema'

export type ToolId =
  | 'tapping-block'
  | 'pull-bar'
  | 'spacers'
  | 'mitre-saw'
  | 'jigsaw'
  | 'tape-measure'
  | 'combination-square'
  | 'knee-pads'
  | 'utility-knife'
  | 'straightedge'

export const TOOL_NAMES: Record<ToolId, string> = {
  'tapping-block': 'Tapping block',
  'pull-bar': 'Pull bar',
  spacers: 'Expansion spacers',
  'mitre-saw': 'Mitre saw',
  jigsaw: 'Jigsaw',
  'tape-measure': 'Tape measure',
  'combination-square': 'Combination square',
  'knee-pads': 'Knee pads',
  'utility-knife': 'Utility knife',
  straightedge: 'Straightedge',
}

const BOARD_TOOLS: ToolId[] = [
  'tapping-block',
  'pull-bar',
  'spacers',
  'mitre-saw',
  'jigsaw',
  'tape-measure',
  'combination-square',
  'knee-pads',
]

export const FLOORING_TOOLS: Record<FloorType, ToolId[]> = {
  solid: BOARD_TOOLS,
  engineered: BOARD_TOOLS,
  laminate: BOARD_TOOLS,
  lvt: ['utility-knife', 'straightedge', 'tapping-block', 'spacers', 'tape-measure', 'knee-pads'],
}
