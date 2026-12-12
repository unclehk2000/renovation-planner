import type { FloorType, LayPattern, Subfloor } from './state/schema'

export const S = {
  pluginLabel: 'Renovation',
  pluginDescription:
    'Flooring quantities from your rooms, UK price search through Google Shopping, and a costed renovation budget.',
  budgetLabel: 'Budget',

  invalidData:
    "Renovation data in this scene can't be read. Editing is turned off so nothing is overwritten.",
  updateFailed: (reason: string) => `That change wasn't saved: ${reason}`,

  roomsSection: 'Rooms',
  defaultsSection: 'Defaults',
  noRooms: 'No rooms yet. Draw rooms with the Build tools and they appear here.',
  areaNeeded: 'area needed',
  approximateHint: 'Measured from the room outline minus walls',
  roomFlooring: (room: string) => `Flooring for ${room}`,
  noFlooring: 'No new flooring',
  areaOverride: 'Area override',
  perimeterOverride: 'Perimeter override',
  overrideHint: 'Set 0 to use the measured value.',

  specsHeading: 'Flooring specs',
  addSpec: 'Add flooring spec',
  newSpecName: 'New flooring',
  specName: 'Spec name',
  floorType: 'Floor type',
  pattern: 'Pattern',
  packCoverage: 'Pack coverage',
  packCoverageHint: 'Set 0 when the pack size is not known yet.',
  underlayBuiltIn: 'Underlay built in',
  subfloor: 'Subfloor',
  skirtingStays: 'Skirting stays (add scotia)',
  specWaste: 'Waste',
  useDefaultWaste: 'Use default waste',
  deleteSpec: (name: string) => `Delete ${name}`,

  wastePattern: (pattern: string) => `Waste, ${pattern}`,
  underlayRoll: 'Underlay roll',
  trimLength: 'Trim length',
  staleDays: 'Prices stale after (days)',

  floorTypes: {
    solid: 'Solid wood',
    engineered: 'Engineered wood',
    laminate: 'Laminate',
    lvt: 'LVT',
  } satisfies Record<FloorType, string>,
  patterns: {
    straight: 'Straight',
    diagonal: 'Diagonal',
    herringbone: 'Herringbone',
  } satisfies Record<LayPattern, string>,
  subfloors: { timber: 'Timber', concrete: 'Concrete' } satisfies Record<Subfloor, string>,
} as const

export const formatM2 = (value: number) => `${value.toFixed(2)} m²`
export const formatM = (value: number) => `${value.toFixed(2)} m`
