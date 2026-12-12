import type { RenovationState } from './schema'

export function createRenovationState(): RenovationState {
  return {
    version: 1,
    settings: {
      wastePct: { straight: 10, diagonal: 15, herringbone: 15 },
      contingencyPct: 10,
      underlayRollM2: 10,
      trimLengthM: 2.4,
      staleDays: 7,
      searchLocation: '',
    },
    flooringSpecs: [],
    rooms: {},
    products: [],
    choices: {},
    ownedTools: [],
  }
}
