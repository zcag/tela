import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type Ref,
  type RefObject,
} from 'react'
import type { CommentThread } from '../../../lib/comments/use-comments'
import { resolveViewAnchors } from '../../../lib/comments/view-anchor'
import { paintActivePassage } from '../../../lib/comments/active-highlight'
import { ChevronDown, ChevronUp, MessageSquarePlus } from 'lucide-react'
import { Toggle } from '../../ui/toggle'
import { DraftComposer, type DraftMode, type DraftSubmit } from './DraftComposer'
import { layoutMargin } from './layout'
import { cn } from '../../../lib/utils'
import { ThreadCard, type ThreadActions } from './ThreadCard'

// A thread being written: on a passage (range + its text), or, with range
// null, about the whole page.
export interface CommentDraft {
  range: Range | null
  preview: string
  mode?: DraftMode
}

interface CommentMarginProps extends ThreadActions {
  contentEl: HTMLElement | null
  threads: CommentThread[]
  showResolved: boolean
  onShowResolvedChange: (v: boolean) => void
  activeId: number | null
  onActivate: (id: number | null) => void
  draft: CommentDraft | null
  onDraftSubmit: (d: DraftSubmit) => Promise<void>
  onDraftCancel: () => void
  onStartPageComment: () => void
  loadState?: 'loading' | 'error' | 'ready'
  meId: number
  meUsername: string
  isSpaceOwner: boolean
  spaceId: number
  pageId: number
}

const GAP = 8
const TEXT_SETTLE_MS = 250
const HEADER = 'header'
const DRAFT = 'draft'

// The comment margin beside the reading column: every thread sits level with
// the passage it is about, the selected one exactly so, and a new comment is
// written in place next to the text it quotes.
export const CommentMargin = memo(function CommentMargin({
  contentEl,
  threads,
  showResolved,
  onShowResolvedChange,
  activeId,
  onActivate,
  draft,
  onDraftSubmit,
  onDraftCancel,
  onStartPageComment,
  loadState = 'ready',
  meId,
  meUsername,
  isSpaceOwner,
  spaceId,
  pageId,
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
  // resizes) or its text is re-rendered: a re-render with the same height
  // (an applied suggestion) replaces the text nodes the ranges pointed into.
  // Text changes wait for a pause: in the editor they arrive per keystroke,
  // and each re-measure walks the whole document.
  useEffect(() => {
    if (!contentEl) return
    let raf = 0
    let idle = 0
    const bump = () => {
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0
        setTick((n) => n + 1)
      })
    }
    const settle = () => {
      window.clearTimeout(idle)
      idle = window.setTimeout(bump, TEXT_SETTLE_MS)
    }
    const ro = new ResizeObserver(bump)
    ro.observe(contentEl)
    const mo = new MutationObserver(settle)
    mo.observe(contentEl, { childList: true, subtree: true, characterData: true })
    return () => {
      ro.disconnect()
      mo.disconnect()
      if (raf) cancelAnimationFrame(raf)
      window.clearTimeout(idle)
    }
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
    // Page-level threads lead the margin (a new one first of them); threads
    // whose passage is gone queue up after the last placed one.
    for (const t of visible)
      if (!ranges.has(t.root.id)) next[String(t.root.id)] = t.root.anchor_exact ? last + 1 : 1
    if (draft) next[DRAFT] = draft.range ? draft.range.getBoundingClientRect().top - origin : 0.5
    // Nothing sits under the header row.
    const floor = (heights[HEADER] ?? 24) + GAP
    for (const k of Object.keys(next)) if (k !== HEADER) next[k] = Math.max(next[k], floor)
    setWants(next)
  }, [ranges, visible, draft, tick, heights])

  const placed = useMemo(() => {
    const items = Object.entries(wants).map(([id, want]) => ({ id, want, height: heights[id] ?? 80 }))
    // A page-level draft takes the top spot by order; making it the focus
    // would push the threads above it out of view.
    const focus = draft?.range ? DRAFT : !draft && activeId != null ? String(activeId) : null
    return layoutMargin(items, focus, GAP)
  }, [wants, heights, activeId, draft])

  const onHeight = useCallback(
    (id: string, h: number) => setHeights((prev) => (prev[id] === h ? prev : { ...prev, [id]: h })),
    [],
  )

  // The passage of the hovered, selected or being-written thread stands out.
  const focusRange = draft?.range ?? ranges.get(hoverId ?? activeId ?? -1) ?? null
  useEffect(() => paintActivePassage(focusRange), [focusRange])

  const order = useMemo(
    () =>
      visible
        .map((th) => ({ id: th.root.id, want: wants[String(th.root.id)] ?? Infinity }))
        .sort((a, b) => a.want - b.want)
        .map((o) => o.id),
    [visible, wants],
  )

  const reveal = useCallback(
    (id: number) => {
      onActivate(id)
      const passage = ranges.get(id)?.startContainer.parentElement
      if (passage) passage.scrollIntoView({ behavior: 'smooth', block: 'center' })
      else
        document
          .querySelector(`.tela-thread-card[data-comment-thread-id="${id}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    },
    [onActivate, ranges],
  )

  // Alt+Down / Alt+Up step through the threads in page order, bringing each
  // passage into view: reviewing a page's comments without the mouse.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.defaultPrevented || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, [contenteditable="true"]')) return
      if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return
      if (order.length === 0) return
      e.preventDefault()
      const i = order.indexOf(activeId ?? -1)
      const next = e.key === 'ArrowDown' ? (i + 1) % order.length : i <= 0 ? order.length - 1 : i - 1
      reveal(order[next])
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [order, activeId, reveal])

  const headerRef = useRef<HTMLDivElement>(null)
  const offscreen = useOffscreenThreads(railRef, headerRef, order, placed, heights)

  const bottom = Math.max(0, ...[...placed].map(([id, t]) => t + (heights[id] ?? 80)))
  const chip =
    'inline-flex items-center gap-[2px] h-[var(--space-6)] px-[var(--space-1)] rounded-[var(--radius-sm)] text-[var(--accent)] hover:bg-[var(--surface-2)] cursor-pointer tabular-nums'
  const pos = (id: string) => ({ top: placed.get(id) ?? 0 })

  return (
    <aside
      ref={railRef}
      aria-label="Comments"
      className="relative w-full font-[family-name:var(--font-sans)]"
      style={{ minHeight: `max(${bottom}px, 100%)` }}
    >
      <Measured
        ref={headerRef}
        id={HEADER}
        onHeight={onHeight}
        className={cn(
          'sticky top-0 z-20 flex flex-wrap items-center justify-between gap-x-[var(--space-2)] gap-y-[var(--space-1)]',
          'py-[var(--space-2)] bg-[var(--surface-1)] border-b',
          offscreen.stuck ? 'border-[var(--border-subtle)]' : 'border-transparent',
          'text-[length:var(--text-xs)] text-[var(--text-muted)]',
        )}
      >
        <span className="flex items-center gap-[var(--space-1)]">
          <span title="Select text to comment on it. Alt+Up/Down moves between threads.">
            {loadState === 'loading'
              ? 'Loading comments…'
              : loadState === 'error'
                ? "Couldn't load comments"
                : openCount === 0
                  ? 'No open comments'
                  : `${openCount} open`}
          </span>
          {offscreen.above.length > 0 ? (
            <button
              type="button"
              className={chip}
              title="Comments above (Alt+Up)"
              aria-label={`${offscreen.above.length} comments above`}
              onClick={() => reveal(offscreen.above[offscreen.above.length - 1])}
            >
              <ChevronUp width={13} height={13} />
              {offscreen.above.length}
            </button>
          ) : null}
          {offscreen.below.length > 0 ? (
            <button
              type="button"
              className={chip}
              title="Comments below (Alt+Down)"
              aria-label={`${offscreen.below.length} comments below`}
              onClick={() => reveal(offscreen.below[0])}
            >
              <ChevronDown width={13} height={13} />
              {offscreen.below.length}
            </button>
          ) : null}
        </span>
        <span className="flex items-center gap-[var(--space-1)]">
          {resolvedCount > 0 ? (
            <Toggle size="sm" pressed={showResolved} onPressedChange={onShowResolvedChange}>
              Resolved ({resolvedCount})
            </Toggle>
          ) : null}
          <button
            type="button"
            onClick={onStartPageComment}
            className="inline-flex items-center gap-[var(--space-1)] h-[var(--space-6)] px-[var(--space-2)] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <MessageSquarePlus width={13} height={13} /> Page comment
          </button>
        </span>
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
              meUsername={meUsername}
              isSpaceOwner={isSpaceOwner}
              spaceId={spaceId}
              active={activeId === t.root.id && !draft}
              onActivate={() => onActivate(t.root.id)}
              showQuote={!ranges.has(t.root.id) && !!t.root.anchor_exact}
              isOrphan={!ranges.has(t.root.id) && !!t.root.anchor_exact}
              {...actions}
            />
          </Measured>
        )
      })}

      {draft ? (
        <Measured id={DRAFT} onHeight={onHeight} className="absolute inset-x-0 z-10" style={pos(DRAFT)}>
          <DraftComposer
            key={`${draft.mode ?? 'comment'}:${draft.preview}`}
            initialMode={draft.mode}
            quote={draft.range ? draft.preview : null}
            spaceId={spaceId}
            draftKey={draft.range ? `passage:${pageId}:${draft.preview.slice(0, 120)}` : `page:${pageId}`}
            onSubmit={onDraftSubmit}
            onCancel={onDraftCancel}
          />
        </Measured>
      ) : null}
    </aside>
  )
})

// A positioned box that reports its height, so the layout can stack cards
// without overlap as they grow (a reply box opening, a long thread).
function Measured({
  id,
  onHeight,
  ref: outer,
  ...props
}: { id: string; onHeight: (id: string, h: number) => void; ref?: Ref<HTMLDivElement> } & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null)
  useImperativeHandle(outer, () => ref.current as HTMLDivElement)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => onHeight(id, el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [id, onHeight])
  return <div ref={ref} {...props} />
}

function useOffscreenThreads(
  railRef: RefObject<HTMLElement | null>,
  headerRef: RefObject<HTMLElement | null>,
  order: number[],
  placed: Map<string, number>,
  heights: Record<string, number>,
) {
  const [state, setState] = useState(NONE_OFFSCREEN)
  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const scroller = scrollParent(rail)
    const measure = () => {
      const top = rail.getBoundingClientRect().top
      const view = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight }
      const ceiling = headerRef.current?.getBoundingClientRect().bottom ?? view.top
      const above: number[] = []
      const below: number[] = []
      for (const id of order) {
        const t = placed.get(String(id))
        if (t == null) continue
        const cardTop = top + t
        if (cardTop + (heights[String(id)] ?? 80) <= ceiling) above.push(id)
        else if (cardTop >= view.bottom) below.push(id)
      }
      const stuck = top < view.top - 1
      setState((was) =>
        was.stuck === stuck && sameIds(was.above, above) && sameIds(was.below, below) ? was : { above, below, stuck },
      )
    }
    measure()
    const target: HTMLElement | Window = scroller ?? window
    target.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      target.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [railRef, headerRef, order, placed, heights])
  return state
}

const NONE_OFFSCREEN: { above: number[]; below: number[]; stuck: boolean } = { above: [], below: [], stuck: false }

function sameIds(a: number[], b: number[]) {
  return a.length === b.length && a.every((x, i) => x === b[i])
}

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY
    if (y === 'auto' || y === 'scroll') return p
  }
  return null
}
