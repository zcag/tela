import { useMemo, useState, type ReactNode } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import {
  blockStats,
  diffBlocks,
  diffSourceLines,
  foldUnchanged,
  type BlockEntry,
  type Folded,
  type LineEntry,
  type WordPart,
} from '../../lib/diff/block-diff'
import { MarkdownView } from '../view/MarkdownView'
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle'
import { cn } from '../../lib/utils'

export type DiffMode = 'rendered' | 'unified' | 'split'

export interface DiffViewerProps {
  oldBody: string
  newBody: string
  oldLabel?: string
  newLabel?: string
  defaultMode?: DiffMode
  pageId?: number
}

let lastMode: DiffMode | null = null

const BLOCK_CONTEXT = 1
const LINE_CONTEXT = 3

export function DiffViewer({
  oldBody,
  newBody,
  oldLabel = 'Old',
  newLabel = 'New',
  defaultMode = 'rendered',
  pageId,
}: DiffViewerProps) {
  // The view you picked carries over as you click through revisions.
  const [mode, setModeState] = useState<DiffMode>(() => lastMode ?? defaultMode)
  const setMode = (m: DiffMode) => {
    lastMode = m
    setModeState(m)
  }
  const blocks = useMemo(() => diffBlocks(oldBody, newBody), [oldBody, newBody])
  const stats = useMemo(() => blockStats(blocks), [blocks])
  const lines = useMemo(
    () => (mode === 'rendered' ? null : diffSourceLines(oldBody, newBody)),
    [mode, oldBody, newBody],
  )

  if (stats.blocksChanged === 0) {
    return (
      <p className="m-0 py-[var(--space-4)] text-[length:var(--text-sm)] text-[var(--text-muted)] font-[family-name:var(--font-sans)]">
        No text changes between {oldLabel} and {newLabel}.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-[var(--space-3)] min-w-0">
      <div className="flex items-center justify-between gap-[var(--space-3)] flex-wrap font-[family-name:var(--font-sans)]">
        <ToggleGroup
          type="single"
          value={mode}
          onValueChange={(next) => {
            if (next === 'rendered' || next === 'unified' || next === 'split') setMode(next)
          }}
          aria-label="Diff layout"
        >
          <ToggleGroupItem value="rendered" size="sm">
            Rendered
          </ToggleGroupItem>
          <ToggleGroupItem value="unified" size="sm">
            Markdown
          </ToggleGroupItem>
          <ToggleGroupItem value="split" size="sm" className="max-md:hidden">
            Side by side
          </ToggleGroupItem>
        </ToggleGroup>
        <DiffStatsLine
          added={stats.wordsAdded}
          removed={stats.wordsRemoved}
          blocks={stats.blocksChanged}
        />
      </div>
      <div
        className={cn(
          'border border-[var(--border-subtle)] rounded-[var(--radius-md)]',
          'bg-[var(--surface-1)] overflow-hidden',
        )}
      >
        {mode === 'rendered' ? (
          <RenderedDiff entries={blocks} pageId={pageId} />
        ) : mode === 'unified' ? (
          <UnifiedDiff entries={lines ?? []} />
        ) : (
          <SplitDiff entries={lines ?? []} oldLabel={oldLabel} newLabel={newLabel} />
        )}
      </div>
    </div>
  )
}

function DiffStatsLine({ added, removed, blocks }: { added: number; removed: number; blocks: number }) {
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  return (
    <p className="m-0 flex items-center gap-[var(--space-3)] text-[length:var(--text-xs)] text-[var(--text-muted)]">
      {added > 0 ? <span className="text-[var(--diff-add-fg)] font-medium">+{plural(added, 'word')}</span> : null}
      {removed > 0 ? <span className="text-[var(--diff-del-fg)] font-medium">-{plural(removed, 'word')}</span> : null}
      <span>in {plural(blocks, 'block')}</span>
    </p>
  )
}

function useFolds() {
  const [open, setOpen] = useState<Set<number>>(() => new Set())
  return {
    isOpen: (i: number) => open.has(i),
    expand: (i: number) => setOpen((prev) => new Set(prev).add(i)),
  }
}

function FoldButton({ count, noun, onClick }: { count: number; noun: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'w-full flex items-center justify-center gap-[var(--space-2)]',
        'py-[var(--space-1)] border-y border-[var(--border-subtle)]',
        'bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
        'text-[length:var(--text-xs)] font-[family-name:var(--font-sans)] cursor-pointer',
      )}
    >
      <ChevronsUpDown width={12} height={12} />
      {count} unchanged {noun}
      {count === 1 ? '' : 's'}
    </button>
  )
}

function renderFolded<T>(
  items: (T | Folded<T>)[],
  folds: ReturnType<typeof useFolds>,
  noun: string,
  render: (item: T, key: string) => ReactNode,
): ReactNode[] {
  const out: ReactNode[] = []
  items.forEach((item, i) => {
    const f = item as Folded<T>
    if (f.kind === 'fold' && Array.isArray(f.items)) {
      if (folds.isOpen(i)) f.items.forEach((inner, j) => out.push(render(inner, `${i}.${j}`)))
      else
        out.push(
          <FoldButton key={i} count={f.items.length} noun={noun} onClick={() => folds.expand(i)} />,
        )
    } else out.push(render(item as T, String(i)))
  })
  return out
}

function Words({ parts, show }: { parts: WordPart[]; show: 'both' | 'old' | 'new' }) {
  return (
    <>
      {parts.map((w, i) => {
        if (w.kind === 'same') return <span key={i}>{w.text}</span>
        if (w.kind === 'removed' && show !== 'new')
          return (
            <del key={i} className="tela-diff-del">
              {w.text}
            </del>
          )
        if (w.kind === 'added' && show !== 'old')
          return (
            <ins key={i} className="tela-diff-ins">
              {w.text}
            </ins>
          )
        return null
      })}
    </>
  )
}

const blockBar: Record<BlockEntry['kind'], string> = {
  same: 'border-l-transparent',
  added: 'border-l-[var(--diff-add-fg)] bg-[color-mix(in_srgb,var(--diff-add-bg)_55%,transparent)]',
  removed: 'border-l-[var(--diff-del-fg)] bg-[color-mix(in_srgb,var(--diff-del-bg)_55%,transparent)]',
  changed: 'border-l-[var(--accent)]',
}

function RenderedDiff({ entries, pageId }: { entries: BlockEntry[]; pageId?: number }) {
  const folds = useFolds()
  const items = useMemo(() => foldUnchanged(entries, BLOCK_CONTEXT), [entries])
  return (
    <div className="flex flex-col py-[var(--space-2)]" aria-label="Rendered diff">
      {renderFolded(items, folds, 'block', (e, key) => (
        <div
          key={key}
          data-diff-kind={e.kind}
          className={cn(
            'relative border-l-[length:var(--space-1)] px-[var(--space-5)] py-[var(--space-1)]',
            blockBar[e.kind],
            e.kind === 'same' && 'opacity-60',
          )}
        >
          {e.kind === 'changed' ? (
            <p
              className={cn(
                'm-0 py-[var(--space-2)] flex gap-[var(--space-2)] whitespace-pre-wrap break-words leading-[var(--leading-relaxed)] text-[var(--text-primary)] font-[family-name:var(--font-sans)]',
                e.marker?.startsWith('#') ? 'text-[length:var(--text-xl)] font-semibold' : 'text-[length:var(--text-base)]',
              )}
            >
              {e.marker && !e.marker.startsWith('#') ? (
                <span aria-hidden className="shrink-0 min-w-[var(--space-4)] text-[var(--text-muted)]">
                  {/^\d/.test(e.marker) ? e.marker : '•'}
                </span>
              ) : null}
              <span className="min-w-0">
                <Words parts={e.words} show="both" />
              </span>
            </p>
          ) : (
            <div className={cn(e.kind === 'removed' && 'tela-diff-removed-block')}>
              <MarkdownView body={e.text} pageId={pageId} wikilinkUnresolved="plain" />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

const lineTone: Record<LineEntry['kind'], string> = {
  same: '',
  added: 'bg-[var(--diff-add-bg)] text-[var(--diff-add-fg)]',
  removed: 'bg-[var(--diff-del-bg)] text-[var(--diff-del-fg)]',
}

function Gutter({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="shrink-0 select-none text-right min-w-[var(--space-7)] px-[var(--space-2)] text-[var(--diff-gutter-fg)] opacity-80"
    >
      {children}
    </span>
  )
}

function LineText({ e }: { e: LineEntry }) {
  return (
    <pre className="flex-1 min-w-0 m-0 px-[var(--space-2)] whitespace-pre-wrap break-words">
      <code>
        {e.kind !== 'same' && e.words ? (
          <Words parts={e.words} show={e.kind === 'added' ? 'new' : 'old'} />
        ) : (
          e.text || ' '
        )}
      </code>
    </pre>
  )
}

const MONO = 'text-[length:var(--text-sm)] font-[family-name:var(--font-mono)] leading-[var(--leading-relaxed)]'

function UnifiedDiff({ entries }: { entries: LineEntry[] }) {
  const folds = useFolds()
  const items = useMemo(() => foldUnchanged(entries, LINE_CONTEXT), [entries])
  return (
    <div className={cn('overflow-x-auto', MONO)} aria-label="Markdown diff">
      {renderFolded(items, folds, 'line', (e, key) => (
        <div key={key} className={cn('flex items-stretch min-w-0', lineTone[e.kind])}>
          <Gutter>{e.kind !== 'added' ? e.oldNo : ''}</Gutter>
          <Gutter>{e.kind !== 'removed' ? e.newNo : ''}</Gutter>
          <span aria-hidden className="shrink-0 w-[var(--space-4)] select-none text-center">
            {e.kind === 'added' ? '+' : e.kind === 'removed' ? '-' : ''}
          </span>
          <LineText e={e} />
        </div>
      ))}
    </div>
  )
}

type SplitRow = { kind: 'same' | 'change'; left: LineEntry | null; right: LineEntry | null }

function toSplitRows(entries: LineEntry[]): SplitRow[] {
  const rows: SplitRow[] = []
  let i = 0
  while (i < entries.length) {
    const e = entries[i]
    if (e.kind === 'same') {
      rows.push({ kind: 'same', left: e, right: e })
      i++
      continue
    }
    const removed: LineEntry[] = []
    const added: LineEntry[] = []
    while (i < entries.length && entries[i].kind !== 'same') {
      const x = entries[i++]
      if (x.kind === 'removed') removed.push(x)
      else added.push(x)
    }
    for (let k = 0; k < Math.max(removed.length, added.length); k++)
      rows.push({ kind: 'change', left: removed[k] ?? null, right: added[k] ?? null })
  }
  return rows
}

function SplitCell({ e, side }: { e: LineEntry | null; side: 'left' | 'right' }) {
  if (!e) return <div className="bg-[var(--surface-2)] min-w-0" />
  const no = e.kind === 'same' ? (side === 'left' ? e.oldNo : e.newNo) : e.kind === 'added' ? e.newNo : e.oldNo
  return (
    <div className={cn('flex items-stretch min-w-0', lineTone[e.kind])}>
      <Gutter>{no}</Gutter>
      <LineText e={e} />
    </div>
  )
}

function SplitDiff({ entries, oldLabel, newLabel }: { entries: LineEntry[]; oldLabel: string; newLabel: string }) {
  const folds = useFolds()
  const items = useMemo(() => foldUnchanged(toSplitRows(entries), LINE_CONTEXT), [entries])
  const header = 'sticky top-0 px-[var(--space-3)] py-[var(--space-2)] bg-[var(--surface-2)] text-[var(--text-muted)] text-[length:var(--text-xs)] font-[family-name:var(--font-sans)] border-b border-[var(--border-subtle)] truncate'
  return (
    <div className={MONO} aria-label="Side-by-side diff">
      <div className="grid grid-cols-2 divide-x divide-[var(--border-subtle)]">
        <div className={header}>{oldLabel}</div>
        <div className={header}>{newLabel}</div>
      </div>
      {renderFolded(items, folds, 'line', (r, key) => (
        <div key={key} className="grid grid-cols-2 divide-x divide-[var(--border-subtle)]">
          <SplitCell e={r.left} side="left" />
          <SplitCell e={r.right} side="right" />
        </div>
      ))}
    </div>
  )
}
