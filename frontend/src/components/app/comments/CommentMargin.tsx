import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes } from 'react'
import type { CommentThread } from '../../../lib/comments/use-comments'
import { resolveViewAnchors } from '../../../lib/comments/view-anchor'
import { paintActivePassage } from '../../../lib/comments/active-highlight'
import { Toggle } from '../../ui/toggle'
import { cn } from '../../../lib/utils'
import { CommentInput } from './CommentInput'
import { layoutMargin } from './layout'
import { ThreadCard, type ThreadActions } from './ThreadCard'

export interface CommentDraft {
  range: Range
  preview: string
}

interface CommentMarginProps extends ThreadActions {
  contentEl: HTMLElement | null
  threads: CommentThread[]
  showResolved: boolean
  onShowResolvedChange: (v: boolean) => void
  activeId: number | null
  onActivate: (id: number | null) => void
  draft: CommentDraft | null
  onDraftSubmit: (body: string) => Promise<void>
  onDraftCancel: () => void
  meId: number
  isSpaceOwner: boolean
  spaceId: number
}

const GAP = 8
const HEADER = 'header'
const DRAFT = 'draft'

// The comment margin beside the reading column: every thread sits level with
// the passage it is about, the selected one exactly so, and a new comment is
// written in place next to the text it quotes.
export function CommentMargin({
  contentEl,
  threads,
  showResolved,
  onShowResolvedChange,
  activeId,
  onActivate,
  draft,
  onDraftSubmit,
  onDraftCancel,
  meId,
  isSpaceOwner,
  spaceId,
  ...actions
}: CommentMarginProps) {
  const railRef = useRef<HTMLDivElement>(null)
  const [heights, setHeights] = useState<Record<string, number>>({})
  const [tick, setTick] = useState(0)
  const [hoverId, setHoverId] = useState<number | null>(null)

  const visible = useMemo(
    () => threads.filter((t) => showResolved || !t.root.resolved),
    [threads, showResolved],
  )
  const openCount = threads.filter((t) => !t.root.resolved).length
  const resolvedCount = threads.length - openCount

  // Re-measure whenever the reading column reflows (images load, window
  // resizes, the body re-renders).
  useEffect(() => {
    if (!contentEl) return
    const ro = new ResizeObserver(() => setTick((n) => n + 1))
    ro.observe(contentEl)
    return () => ro.disconnect()
  }, [contentEl])

  const ranges = useMemo(() => {
    void tick
    return contentEl ? new Map(resolveViewAnchors(contentEl, visible, true).map((x) => [x.id, x.range])) : new Map<number, Range>()
  }, [contentEl, visible, tick])

  const [wants, setWants] = useState<Record<string, number>>({})
  useLayoutEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const origin = rail.getBoundingClientRect().top
    const next: Record<string, number> = { [HEADER]: 0 }
    let last = 0
    for (const t of visible) {
      const r = ranges.get(t.root.id)
      if (r) {
        const top = r.getBoundingClientRect().top - origin
        next[String(t.root.id)] = top
        last = Math.max(last, top)
      }
    }
    // Threads whose passage is gone queue up after the last placed one.
    for (const t of visible) if (!ranges.has(t.root.id)) next[String(t.root.id)] = last + 1
    if (draft) next[DRAFT] = draft.range.getBoundingClientRect().top - origin
    setWants(next)
  }, [ranges, visible, draft, tick])

  const placed = useMemo(() => {
    const items = Object.entries(wants).map(([id, want]) => ({ id, want, height: heights[id] ?? 80 }))
    const focus = draft ? DRAFT : activeId != null ? String(activeId) : null
    return layoutMargin(items, focus, GAP)
  }, [wants, heights, activeId, draft])

  const onHeight = useCallback(
    (id: string, h: number) => setHeights((prev) => (prev[id] === h ? prev : { ...prev, [id]: h })),
    [],
  )

  // The passage of the hovered, selected or being-written thread stands out.
  const focusRange = draft?.range ?? ranges.get(hoverId ?? activeId ?? -1) ?? null
  useEffect(() => paintActivePassage(focusRange), [focusRange])

  const bottom = Math.max(0, ...[...placed].map(([id, t]) => t + (heights[id] ?? 80)))
  const pos = (id: string) => ({ top: placed.get(id) ?? 0 })

  return (
    <aside
      ref={railRef}
      aria-label="Comments"
      className="relative w-full font-[family-name:var(--font-sans)]"
      style={{ minHeight: bottom }}
    >
      <Measured
        id={HEADER}
        onHeight={onHeight}
        style={pos(HEADER)}
        className="absolute inset-x-0 flex items-center justify-between gap-[var(--space-2)] text-[length:var(--text-xs)] text-[var(--text-muted)]"
      >
        <span>
          {openCount === 0 ? 'No open comments' : `${openCount} open ${openCount === 1 ? 'thread' : 'threads'}`}
          {' · '}select text to comment
        </span>
        {resolvedCount > 0 ? (
          <Toggle size="sm" pressed={showResolved} onPressedChange={onShowResolvedChange}>
            Resolved ({resolvedCount})
          </Toggle>
        ) : null}
      </Measured>

      {visible.map((t) => {
        const id = String(t.root.id)
        return (
          <Measured
            key={id}
            id={id}
            onHeight={onHeight}
            className="absolute inset-x-0 transition-[top] duration-[var(--duration-fast)] ease-[var(--ease-out)]"
            style={pos(id)}
            onMouseEnter={() => setHoverId(t.root.id)}
            onMouseLeave={() => setHoverId(null)}
          >
            <ThreadCard
              thread={t}
              meId={meId}
              isSpaceOwner={isSpaceOwner}
              spaceId={spaceId}
              active={activeId === t.root.id && !draft}
              onActivate={() => onActivate(t.root.id)}
              showQuote={!ranges.has(t.root.id)}
              isOrphan={!ranges.has(t.root.id)}
              {...actions}
            />
          </Measured>
        )
      })}

      {draft ? (
        <Measured id={DRAFT} onHeight={onHeight} className="absolute inset-x-0 z-10" style={pos(DRAFT)}>
          <div
            className={cn(
              'flex flex-col gap-[var(--space-2)] p-[var(--space-3)] rounded-[var(--radius-md)]',
              'border border-[var(--comment-anchor-color)] bg-[var(--surface-1)] shadow-[var(--shadow-lg)]',
            )}
          >
            <p className="m-0 pl-[var(--space-2)] border-l-2 border-[var(--comment-anchor-color)] text-[length:var(--text-xs)] text-[var(--text-muted)] line-clamp-2">
              {draft.preview}
            </p>
            <CommentInput
              autoFocus
              spaceId={spaceId}
              onSubmit={onDraftSubmit}
              onCancel={onDraftCancel}
            />
          </div>
        </Measured>
      ) : null}
    </aside>
  )
}

// A positioned box that reports its height, so the layout can stack cards
// without overlap as they grow (a reply box opening, a long thread).
function Measured({
  id,
  onHeight,
  ...props
}: { id: string; onHeight: (id: string, h: number) => void } & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => onHeight(id, el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [id, onHeight])
  return <div ref={ref} {...props} />
}
