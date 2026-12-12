# Renovation planner plugin (`@renovation/pascal-plugin`)

A Pascal Editor plugin that turns the rooms drawn in Pascal into flooring quantities, searches UK prices through SerpApi Google Shopping, and shows a costed budget.

## Setup

1. Install dependencies from the repository root: `bun install`.
2. Create a SerpApi account and copy its API key.
3. Put the key in a `.env` file in the repository root (the file is git-ignored):

   ```
   SERPAPI_KEY=your-key-here
   ```

4. Start the editor with `bun dev` and open http://localhost:3002. Restart `bun dev` after changing `.env`.

The key is read only on the server, by `src/server/serpapi.ts` behind `/api/prices` and `/api/prices/usage`. It never goes into scenes, exports, logs or responses, and the price routes answer only requests made to `localhost`.

## Where things are

- **Renovation panel:** in the sidebar rail under Plugins. It has three sections:
  - **Rooms:** every room's measured floor area and perimeter. "≈" means Pascal had no floor plate, so the area is the room outline minus the walls. Each room has a flooring spec picker and area and perimeter overrides (0 uses the measured value). The flooring spec editor sits under the rooms.
  - **Shopping:** the search location, then each line to buy with its working, a search box, results sorted by price per m² (or per m, or per item), Choose, Pin (up to 3 alternatives) and manual entry. The first line shows the searches left this month.
  - **Defaults:** waste % per laying pattern, underlay roll size, trim length, and after how many days a price counts as stale.
- **Budget view:** in the view picker beside 3D and 2D (the "…" menu). It shows totals by stage and by room, the contingency (editable), "I own this" for tools, Download CSV and Print shopping list.

Searches run only when you click Search or Refresh. Each click is one SerpApi search. Nothing refreshes on its own.

## Data

Everything the plugin stores is in the scene under `metadata.renovation`: settings, flooring specs, products and price choices on the site node, and each room's own flooring spec and overrides on its zone, so a room keeps its settings when Pascal copies it or duplicates its floor. It all saves, loads and undoes with the scene. Every change is one undo step. Quantities and costs are worked out from the scene each time and are never stored. A scene without renovation data reads as the default state. If the stored data can't be read, the panel says so, editing is turned off and the data is left untouched.

## Development

```
cd packages/plugin-renovation
bun test
```

From the repository root, `bun run check-types` and `bun run check` must also pass.
