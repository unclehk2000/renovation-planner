import { type AnyNode, useScene } from '@pascal-app/core'
import { ActionButton, ActionGroup, SliderControl } from '@pascal-app/editor'
import { type CSSProperties, useMemo } from 'react'
import {
  type BudgetSummary,
  budgetCsv,
  budgetSummary,
  type RetailerGroup,
  shoppingListByRetailer,
} from '../budget'
import { useDerived } from '../derived'
import { ErrorLine, InvalidNotice, styles, useSafeUpdate } from '../panel/ui'
import type { Stage } from '../state/schema'
import { stateHolderId } from '../state/store'
import { formatPence, S } from '../strings'

const table: CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13 }
const th: CSSProperties = {
  textAlign: 'left',
  fontWeight: 500,
  color: 'var(--muted-foreground)',
  padding: '6px 8px',
  borderBottom: '1px solid var(--border)',
}
const td: CSSProperties = { padding: '6px 8px', borderBottom: '1px solid var(--border)' }
const num: CSSProperties = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }
const strong: CSSProperties = { ...num, fontWeight: 600 }

/** The name a download is called by: the site's name, else the first building's, else "Renovation". */
function sceneName(
  nodes: Readonly<Record<string, AnyNode>>,
  rootNodeIds: readonly string[],
): string {
  const holder = nodes[stateHolderId(nodes, rootNodeIds) ?? '']
  const building = Object.values(nodes).find((node) => node.type === 'building')
  return holder?.name?.trim() || building?.name?.trim() || S.defaultSceneName
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Prints the shopping list from a throwaway frame, so only the list reaches the printer. */
function printShoppingList(title: string, groups: RetailerGroup[]) {
  const rows = groups
    .map(
      (group) => `
      <h2>${escapeHtml(group.retailer)}</h2>
      <table>
        <tr><th>${S.colItem}</th><th>${S.colQuantity}</th><th>Link</th><th>${S.colCost}</th></tr>
        ${group.items
          .map(
            (item) =>
              `<tr><td>${escapeHtml(item.label)}</td><td>${item.quantity}</td><td>${escapeHtml(item.url)}</td><td>${formatPence(item.costPence)}</td></tr>`,
          )
          .join('')}
        <tr><td colspan="3"><strong>${S.colRetailerTotal}</strong></td><td><strong>${formatPence(group.totalPence)}</strong></td></tr>
      </table>`,
    )
    .join('')
  const frame = document.createElement('iframe')
  frame.style.position = 'fixed'
  frame.style.width = '0'
  frame.style.height = '0'
  frame.style.border = '0'
  document.body.append(frame)
  const doc = frame.contentDocument
  const win = frame.contentWindow
  if (!doc || !win) {
    frame.remove()
    return
  }
  doc.open()
  doc.write(`<!doctype html><html><head><title>${escapeHtml(title)}</title>
    <style>body{font:12pt system-ui,sans-serif;margin:16mm}table{width:100%;border-collapse:collapse;margin-bottom:12pt}
    th,td{text-align:left;padding:4pt;border-bottom:1px solid #ccc;word-break:break-all}h2{font-size:13pt;margin:12pt 0 4pt}</style>
    </head><body><h1>${escapeHtml(title)}</h1>${rows}</body></html>`)
  doc.close()
  win.focus()
  win.print()
  setTimeout(() => frame.remove(), 1000)
}

function StageTable({
  summary,
  owned,
  onOwned,
}: {
  summary: BudgetSummary
  owned: Set<string>
  onOwned: (toolId: string, owned: boolean) => void
}) {
  const stages = [...new Set(summary.lines.map((line) => line.stage))] as Stage[]
  const showSaving = summary.lines.some((line) => line.savingPence > 0)
  return (
    <table style={table}>
      <thead>
        <tr>
          <th style={th}>{S.colItem}</th>
          <th style={{ ...th, textAlign: 'right' }}>{S.colQuantity}</th>
          <th style={{ ...th, textAlign: 'right' }}>{S.colCost}</th>
          {showSaving && <th style={{ ...th, textAlign: 'right' }}>{S.colSaving}</th>}
          <th style={th}>{S.colOwned}</th>
        </tr>
      </thead>
      {stages.map((stage) => (
        <tbody key={stage}>
          <tr>
            <td colSpan={showSaving ? 5 : 4} style={{ ...td, fontWeight: 600 }}>
              {S.stages[stage]}
            </td>
          </tr>
          {summary.lines
            .filter((line) => line.stage === stage)
            .map((line) => {
              const toolId = line.key.startsWith('tool:') ? line.key.slice('tool:'.length) : null
              return (
                <tr key={line.key}>
                  <td style={td}>{line.label}</td>
                  <td style={num}>{line.quantity ?? '–'}</td>
                  <td style={num}>
                    {line.owned
                      ? S.owned
                      : line.costPence === null
                        ? S.notPricedCell
                        : formatPence(line.costPence)}
                  </td>
                  {showSaving && (
                    <td style={num} title={line.savingPence > 0 ? S.savingHint : undefined}>
                      {line.savingPence > 0 ? formatPence(line.savingPence) : ''}
                    </td>
                  )}
                  <td style={td}>
                    {toolId && (
                      <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        <input
                          aria-label={S.iOwn(line.label)}
                          checked={owned.has(toolId)}
                          onChange={(e) => onOwned(toolId, e.target.checked)}
                          type="checkbox"
                        />
                        {S.iOwnThis}
                      </label>
                    )}
                  </td>
                </tr>
              )
            })}
          <tr>
            <td style={{ ...td, fontWeight: 600 }}>{S.stageTotal(S.stages[stage])}</td>
            <td style={td} />
            <td style={strong}>{formatPence(summary.byStage[stage] ?? 0)}</td>
            {showSaving && <td style={td} />}
            <td style={td} />
          </tr>
        </tbody>
      ))}
    </table>
  )
}

export default function BudgetView() {
  const { lines, rooms, state, invalid } = useDerived()
  const { update, error } = useSafeUpdate()
  const name = useScene((s) => sceneName(s.nodes, s.rootNodeIds))
  const summary = useMemo(() => budgetSummary(lines, state), [lines, state])
  const roomNames = useMemo(
    () => Object.fromEntries(rooms.map((room) => [room.zoneId, room.name])),
    [rooms],
  )
  const owned = useMemo(() => new Set(state.ownedTools), [state.ownedTools])

  const setOwned = (toolId: string, isOwned: boolean) =>
    update((s) => {
      s.ownedTools = isOwned
        ? [...new Set([...s.ownedTools, toolId])]
        : s.ownedTools.filter((id) => id !== toolId)
    })

  return (
    <div style={{ height: '100%', overflow: 'auto', padding: 24, color: 'var(--foreground)' }}>
      <div style={{ ...styles.stack, maxWidth: 820, margin: '0 auto', gap: 16 }}>
        <div style={styles.row}>
          <h2 style={{ fontSize: 18, fontWeight: 600 }}>{S.budgetHeading}</h2>
          <ActionGroup>
            <ActionButton
              label={S.downloadCsv}
              onClick={() => download(S.csvName(name), budgetCsv(summary, roomNames))}
              type="button"
            />
            <ActionButton
              label={S.printList}
              onClick={() =>
                printShoppingList(S.shoppingListTitle(name), shoppingListByRetailer(summary, state))
              }
              type="button"
            />
          </ActionGroup>
        </div>
        <InvalidNotice invalid={invalid} />
        <ErrorLine error={error} />
        {summary.missingPrices > 0 && (
          <p style={{ ...styles.muted, color: 'var(--warning, #d97706)' }}>
            {S.notPriced(summary.missingPrices)}
          </p>
        )}
        {summary.lines.length === 0 ? (
          <p style={styles.muted}>{S.budgetEmpty}</p>
        ) : (
          <>
            <section style={styles.stack}>
              <h3 style={styles.heading}>{S.byStageHeading}</h3>
              <StageTable onOwned={setOwned} owned={owned} summary={summary} />
            </section>
            <section style={styles.stack}>
              <h3 style={styles.heading}>{S.byRoomHeading}</h3>
              <table style={table}>
                <tbody>
                  {Object.entries(summary.byRoom).map(([zoneId, pence]) => (
                    <tr key={zoneId}>
                      <td style={td}>{roomNames[zoneId] ?? zoneId}</td>
                      <td style={num}>{formatPence(pence)}</td>
                    </tr>
                  ))}
                  {summary.wholeJobPence > 0 && (
                    <tr>
                      <td style={td}>{S.wholeJob}</td>
                      <td style={num}>{formatPence(summary.wholeJobPence)}</td>
                    </tr>
                  )}
                  <tr>
                    <td style={td}>{S.subtotal}</td>
                    <td style={num}>{formatPence(summary.subtotalPence)}</td>
                  </tr>
                  <tr>
                    <td style={td}>
                      {invalid ? (
                        `${S.contingency} (${state.settings.contingencyPct}%)`
                      ) : (
                        <SliderControl
                          label={S.contingency}
                          max={50}
                          min={0}
                          onChange={() => {}}
                          onCommit={(value) =>
                            update((s) => {
                              s.settings.contingencyPct = value
                            })
                          }
                          precision={0}
                          step={1}
                          unit="%"
                          value={state.settings.contingencyPct}
                        />
                      )}
                    </td>
                    <td style={num}>{formatPence(summary.contingencyPence)}</td>
                  </tr>
                  <tr>
                    <td style={{ ...td, fontWeight: 600 }}>{S.total}</td>
                    <td style={strong}>{formatPence(summary.totalPence)}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
