# Two-session build: who does what

Two Claude sessions build phase 1 in parallel, from the same plan and spec:

- **Cloud**: Claude in the owner's claude.ai chat. It works in Anthropic's cloud and pushes to this repo. It cannot open a WebGPU browser or read the owner's `.env`.
- **PC**: Claude Code on the owner's computer. It runs `bun dev`, sees the app and holds the SerpApi key.

The owner relays between the two when a decision is needed.

Plan: `docs/superpowers/plans/2026-12-12-renovation-phase1-pascal.md`
Spec: `docs/superpowers/specs/2026-12-12-renovation-planner-design.md`

## Branches

- `renovation-phase-1` is the integration branch. It only receives passing work, rebased first so it merges fast-forward.
- Working branches are one per task, `cloud/task-N-<name>` or `pc/task-N-<name>`.
- `main` tracks upstream Pascal. Use GitHub's "Sync fork" or `git pull upstream main`. Never put renovation work on `main`.

## Tasks

| Task | Owner | The other session's part |
| --- | --- | --- |
| 1. Fork, plugin package, registration, state | Cloud: code and unit tests | PC: Step 5 live check (`bun dev`, panel and Budget view visible) |
| 2. Per-room quantities | Cloud | PC: in-app check that a 4.10 × 3.10 m room shows 12.00 m² |
| 3. Flooring lines, tools, queries | Cloud | none |
| 4. Price normalising | Cloud | none |
| 5. SerpApi client, routes, browser client | Cloud | PC: the `curl` check returns `{"error":"no-key"}` |
| 6. Budget, CSV, shopping list | Cloud | none |
| 7. Panel: rooms, specs, defaults | PC | none |
| 8. Panel: shopping and search | PC | none |
| 9. Budget view, owned tools | PC | none |
| 10. Full verification, first real search | PC | none |

## Order

1. Cloud lands Task 1 on `renovation-phase-1`. PC starts once it is there.
2. Then both work in parallel:
   - Cloud does 2 → 3 → 4 → 5 → 6.
   - PC does 7 → 8 → 9, building against the interfaces written in the plan. If a Cloud function is not merged yet, PC imports it anyway and pulls when it lands. PC never writes its own version.
3. Task 10 starts when both are done.

## File ownership

Each session edits only its own files. To change the other's, write a note in `HANDOFF.md` and wait.

- **Cloud:**
  - In `packages/plugin-renovation/`: `src/state/**`, `src/quantities*`, `src/flooring*`, `src/tools.ts`, `src/pricing/**`, `src/server/**`, `src/budget*`, `src/__fixtures__/**`, `package.json`
  - Elsewhere: `apps/editor/app/api/prices/**`, `.env.example`
- **PC:**
  - In `packages/plugin-renovation/`: `src/panel/**`, `src/view/**`, `src/derived.ts`, `src/strings.ts`, `README.md`
  - Elsewhere: `apps/editor/lib/bootstrap.ts`, `apps/editor/next.config.ts`, `apps/editor/package.json`
- **Shared:** `src/index.ts`. Cloud writes it in Task 1; after that, only PC changes it.

## Rules

- Pull `renovation-phase-1` before starting each task. Rebase the working branch before merging.
- Merge only when all three pass: `bun test` in `packages/plugin-renovation`, `bun run check-types`, `bun run check`.
- Interfaces are frozen as the plan writes them. A signature change needs a `HANDOFF.md` note and the owner's OK.
- Never commit `.env` or any key.
- After every merge, or when blocked, append one line to `HANDOFF.md`.
