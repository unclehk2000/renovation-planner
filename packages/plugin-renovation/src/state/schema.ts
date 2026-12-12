import { z } from 'zod'

const percent = z.number().min(0).max(50)
const positive = z.number().positive()

export const Stage = z.enum(['flooring', 'paint', 'furniture', 'kitchen', 'stairs'])
export type Stage = z.infer<typeof Stage>
export const FloorType = z.enum(['solid', 'engineered', 'laminate', 'lvt'])
export type FloorType = z.infer<typeof FloorType>
export const LayPattern = z.enum(['straight', 'diagonal', 'herringbone'])
export type LayPattern = z.infer<typeof LayPattern>
export const Subfloor = z.enum(['timber', 'concrete'])
export type Subfloor = z.infer<typeof Subfloor>
export const ProductUnit = z.enum(['pack', 'roll', 'length', 'item'])
export type ProductUnit = z.infer<typeof ProductUnit>
export const LineKind = z.enum([
  'boards',
  'underlay',
  'dpm',
  'scotia',
  'doorbar',
  'removal',
  'tool',
])
export type LineKind = z.infer<typeof LineKind>
export const CoverageKind = z.enum(['area', 'length', 'item'])
export type CoverageKind = z.infer<typeof CoverageKind>

export const RenovationSettings = z.object({
  wastePct: z.object({ straight: percent, diagonal: percent, herringbone: percent }),
  contingencyPct: percent,
  underlayRollM2: positive,
  trimLengthM: positive,
  staleDays: z.number().int().min(1),
  searchLocation: z.string().max(100),
})
export type RenovationSettings = z.infer<typeof RenovationSettings>

export const FlooringSpec = z.object({
  id: z.string().min(1),
  name: z.string(),
  floorType: FloorType,
  pattern: LayPattern,
  packCoverageM2: positive.nullable(),
  underlayBuiltIn: z.boolean(),
  subfloor: Subfloor,
  skirtingStays: z.boolean(),
  wastePct: percent.optional(),
})
export type FlooringSpec = z.infer<typeof FlooringSpec>

export const RoomRenovation = z.object({
  flooringSpecId: z.string().optional(),
  areaOverrideM2: positive.optional(),
  perimeterOverrideM: positive.optional(),
})
export type RoomRenovation = z.infer<typeof RoomRenovation>

export const Product = z.object({
  id: z.string().min(1),
  title: z.string(),
  retailer: z.string(),
  url: z.url({ protocol: /^https?$/ }),
  pricePence: z.number().int().min(0),
  unit: ProductUnit,
  coverage: positive.nullable(),
  source: z.enum(['serpapi', 'manual']),
  fetchedAt: z.string(),
  thumbnail: z.string().optional(),
})
export type Product = z.infer<typeof Product>

export const LineChoice = z.object({
  chosenProductId: z.string().optional(),
  alternativeIds: z.array(z.string()).max(3),
  query: z.string().optional(),
  lastSearch: z
    .object({ query: z.string(), searchedAt: z.string(), results: z.array(Product) })
    .optional(),
})
export type LineChoice = z.infer<typeof LineChoice>

export const RenovationState = z.object({
  version: z.literal(1),
  settings: RenovationSettings,
  flooringSpecs: z.array(FlooringSpec),
  rooms: z.record(z.string(), RoomRenovation),
  products: z.array(Product),
  choices: z.record(z.string(), LineChoice),
  ownedTools: z.array(z.string()),
})
export type RenovationState = z.infer<typeof RenovationState>
