import type { PriceErrorCode } from './server/serpapi'
import type { FloorType, LayPattern, Stage, Subfloor } from './state/schema'

export const S = {
  pluginLabel: 'Renovation',
  pluginDescription:
    'Flooring quantities from your rooms, UK price search through Google Shopping, and a costed renovation budget.',
  budgetLabel: 'Budget',

  invalidData:
    "Renovation data in this scene can't be read. Editing is turned off so nothing is overwritten.",
  updateFailed: (reason: string) => `That change wasn't saved: ${reason}`,
  roomInvalid: "This room's renovation data can't be read, so it is left as it is.",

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

  shoppingSection: 'Shopping',
  noLines: 'Assign a flooring spec to a room to see what to buy.',
  searchesLeft: (left: number) => `${left} searches left this month`,
  searchLocation: 'Search location',
  searchLocationPlaceholder: 'e.g. Birmingham, England, United Kingdom',
  locationNeeded: 'Set a search location to search prices.',
  query: (label: string) => `Search for ${label}`,
  searchPrices: (label: string) => `Search prices for ${label}`,
  search: 'Search',
  searching: 'Searching…',
  noResults: 'No results. Try a shorter or different search.',
  resultsFrom: (date: string) => `Results from ${date}`,
  choose: 'Choose',
  chosen: 'Chosen',
  pin: 'Pin',
  pinned: 'Pinned',
  unpin: 'Unpin',
  pinLimit: 'Up to 3 alternatives can be pinned.',
  enterCoverage: 'Enter coverage',
  coverageFor: (title: string) => `Coverage for ${title}`,
  forThisLine: 'for this line',
  priceFrom: (date: string) => `Price from ${date}`,
  refresh: 'Refresh',
  refreshNotFound: 'The chosen product was not in the new results, so its price was kept.',
  noProduct: 'No product chosen',
  labourOnly: 'Labour: no product needed',
  alternatives: 'Pinned alternatives',
  manualToggle: 'Enter a product by hand',
  manualTitle: 'Product name',
  manualRetailer: 'Retailer',
  manualUrl: 'Product link',
  manualPrice: 'Price (£)',
  manualCoverage: (unit: string) => `Coverage per ${unit}`,
  manualAdd: 'Add and choose',
  manualInvalid: 'Enter a name, retailer, an http(s) link, a price above £0 and the coverage.',
  priceErrors: {
    'no-key':
      'No SerpApi key. Add SERPAPI_KEY to the .env file in the project folder, then restart bun dev.',
    'bad-request': 'The search could not be sent. Check the search words and the location.',
    'invalid-key':
      'SerpApi did not accept the key. Check SERPAPI_KEY in .env, then restart bun dev.',
    quota: "This month's searches are used up. You can still enter products by hand.",
    network: 'The price service could not be reached. Check the connection and try again.',
    upstream: 'The price service had a problem. Try again later.',
    forbidden: 'Price search only works when the editor runs on this computer (localhost).',
  } satisfies Record<PriceErrorCode, string>,

  budgetHeading: 'Renovation budget',
  budgetEmpty: 'Nothing to cost yet. Assign flooring specs to rooms in the Renovation panel.',
  notPriced: (n: number) => `${n} ${n === 1 ? 'item' : 'items'} not priced yet`,
  byStageHeading: 'By stage',
  byRoomHeading: 'By room',
  colItem: 'Item',
  colQuantity: 'Quantity',
  colCost: 'Cost',
  colSaving: 'Saving',
  colOwned: 'Owned',
  colRoom: 'Room',
  stageTotal: (stage: string) => `${stage} total`,
  iOwnThis: 'I own this',
  iOwn: (tool: string) => `I own the ${tool}`,
  owned: 'Owned',
  notPricedCell: 'Not priced',
  savingHint: 'Cheaper with a pinned alternative',
  wholeJob: 'Whole job',
  subtotal: 'Subtotal',
  contingency: 'Contingency',
  total: 'Total',
  downloadCsv: 'Download CSV',
  printList: 'Print shopping list',
  shoppingListTitle: (name: string) => `${name}: shopping list`,
  colRetailerTotal: 'Retailer total',
  csvName: (name: string) => `${name} budget.csv`,
  defaultSceneName: 'Renovation',
  stages: {
    flooring: 'Flooring',
    paint: 'Paint',
    furniture: 'Furniture',
    kitchen: 'Kitchen',
    stairs: 'Stairs',
  } satisfies Record<Stage, string>,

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

export const formatPence = (pence: number) =>
  `£${(pence / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const UNIT_WORDS: Record<string, string> = {
  pack: 'pack',
  roll: 'roll',
  length: 'length',
  item: 'item',
  doorbar: 'bar',
}

/** "6 packs", "1 roll", "2 bars". */
export function quantityText(quantity: number, unit: string, kind?: string): string {
  const word = (kind && UNIT_WORDS[kind]) ?? UNIT_WORDS[unit] ?? unit
  return `${quantity} ${word}${quantity === 1 ? '' : 's'}`
}

/** Suffix for a unit price: per m², per m or per item. */
export const unitPriceSuffix = (unit: string) =>
  unit === 'item' ? '/item' : unit === 'length' ? '/m' : '/m²'
