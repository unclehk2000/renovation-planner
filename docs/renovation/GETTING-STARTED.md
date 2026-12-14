# Renovation planner: getting started

This is Pascal Editor with a renovation plugin added. You draw your rooms in 3D, and the plugin works out flooring quantities, finds UK prices and adds everything up in a budget.

Everything here runs on your own computer. You need your own SerpApi key for the price search; don't use someone else's.

## What you need

- Git
- Node.js 22.23.4 or newer in the 22 line, or 24.22.1 or newer
- Bun 1.4.4, from https://bun.sh (the repo pins this version in `package.json`)
- Chrome or Edge, up to date (the 3D view uses WebGPU)
- A free SerpApi account, https://serpapi.com, for price search (250 searches a month on the free plan). The app runs without it; only Search needs it.

## Run it

```
git clone https://github.com/unclehk2000/renovation-planner.git
cd renovation-planner
git checkout renovation-phase-1
bun install
```

Make a file called `.env` in the `renovation-planner` folder with your own key in it:

```
SERPAPI_KEY=your-key-here
```

Then start it:

```
bun dev
```

Open http://localhost:3002. If you change `.env`, stop `bun dev` (Ctrl+C) and start it again.

## Drawing rooms

- Make a project, then draw each room with the Rectangle tool. It snaps to 5 cm.
- Walls are 10 cm thick and sit on the middle of the line you draw. So draw each room 10 cm longer and 10 cm wider than its inside size: a room that measures 3.35 × 3.10 m inside is drawn 3.45 × 3.20 m.
- Double-click a room's name, a level's name or the project title to rename it.
- Add a level for an upstairs floor.

## Costing it

- **Renovation panel:** in the sidebar rail, under Plugins.
  - **Rooms:** each room's floor area and perimeter (measured inside the walls). Make a flooring spec (laminate, engineered wood and so on) and pick it for each room.
  - **Shopping:** set your town, then use Search on each line, Choose a product, and Pin up to 3 alternatives to compare. Each Search uses one of your monthly searches. You can also add a product by hand; it needs a web link.
  - **Defaults:** waste per laying pattern, underlay roll size and similar.
- **Budget:** in the "…" menu beside 3D and 2D. Totals by stage and by room, contingency, "I own this" for tools, Download CSV and Print shopping list.

Everything saves with the project.

## Changing it with your own agent

Open the `renovation-planner` folder in Claude Code (or another coding agent). It reads `CLAUDE.md` first, which maps out the project.

- The plugin is in `packages/plugin-renovation`. Its README explains how it stores its data.
- Tests: `cd packages/plugin-renovation && bun test`. Before you push, run `bun run check-types` and `bun run check` from the top folder.
- Work on a branch of your own, not `renovation-phase-1`.
- To keep your changes, fork `unclehk2000/renovation-planner` on GitHub and push to your fork. To get them into this copy, open a pull request to it.
- Never push to `pascalorg/editor`, the original project.
- Never commit `.env` or any key. Git already ignores `.env`.

## Known problems

- Prices come from Google Shopping UK only (google.co.uk), in pounds.
- If Google lists the same product twice, the browser console shows a duplicate key warning. It's harmless.
- An underlay price given per m² can be read as the price of a whole roll. Check underlay prices before you Choose.
- A pack of 10 lengths of beading can be read as one length. Check beading prices the same way.
