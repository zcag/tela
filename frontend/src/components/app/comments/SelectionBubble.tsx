import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link2, MessageSquarePlus, Sparkles, WandSparkles } from 'lucide-react'
import {
  COMMENT_SHORTCUT_LABEL,
  currentSelection,
  type SelectionSnapshot,
} from '../../../lib/comments/selection'
import { cn } from '../../../lib/utils'

export interface SelectionActions {
  // Absent for readers who can't comment (viewers): they get Copy link and Ask.
  onComment?: (s: SelectionSnapshot) => void
  onSuggest?: (s: SelectionSnapshot) => void
  onCopyLink: (s: SelectionSnapshot) => void
  onAsk?: (s: SelectionSnapshot) => void
}

// Shorter than this is a stray click or a one-letter slip, not a passage.
const MIN_CHARS = 2

// Actions over text selected in the reading column, as Medium, Confluence and
// Notion do it: they appear once the selection is made (mouse released, or a
// touch selection has settled), never mid-drag; Esc, a click elsewhere or
// typing dismisses them. Above the selection with a mouse, below it on touch
// where the OS menu owns the space above. `show` false (the account opted out)
// keeps the keyboard shortcut and drops the popover.
export function SelectionBubble({
  root,
  show,
  ...actions
}: { root: HTMLElement | null; show: boolean } & SelectionActions) {
  const [snap, setSnap] = useState<SelectionSnapshot | null>(null)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const dragging = useRef(false)
  const snapRef = useRef<SelectionSnapshot | null>(null)
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
  const actionsRef = useRef(actions)
  useEffect(() => {
    actionsRef.current = actions
  })

  useEffect(() => {
    if (!root) return
    let settle = 0
    const hide = () => {
      snapRef.current = null
      setSnap(null)
      setRect(null)
    }
    const sample = () => {
      const s = currentSelection(root)
      if (!s || s.preview.trim().length < MIN_CHARS) return hide()
      snapRef.current = s
      setSnap(s)
      setRect(s.range.getBoundingClientRect())
    }
    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest('.tela-selection-bubble')) return
      dragging.current = true
      hide()
    }
    const onPointerUp = () => {
      dragging.current = false
      window.setTimeout(sample, 0)
    }
    // Keyboard selections (shift+arrows) and touch handles have no pointerup
    // at the end; wait for the selection to stop moving instead.
    const onSelectionChange = () => {
      if (dragging.current) return
      window.clearTimeout(settle)
      const sel = document.getSelection()
      if (!sel || sel.isCollapsed) return hide()
      settle = window.setTimeout(sample, coarse ? 350 : 200)
    }
    // Follow the selection while scrolling, from the range already captured
    // (re-reading the selection would re-flatten the page every frame).
    const onScroll = () => {
      const s = snapRef.current
      if (s) setRect(s.range.getBoundingClientRect())
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.code === 'KeyM') {
        const s = currentSelection(root)
        if (!s || !actionsRef.current.onComment) return
        e.preventDefault()
        hide()
        actionsRef.current.onComment(s)
        return
      }
      if (e.key === 'Escape') hide()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointerup', onPointerUp, true)
    document.addEventListener('selectionchange', onSelectionChange)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(settle)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointerup', onPointerUp, true)
      document.removeEventListener('selectionchange', onSelectionChange)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
      document.removeEventListener('keydown', onKey)
    }
  }, [root, coarse])

  if (!show || !snap || !rect || (rect.width === 0 && rect.height === 0)) return null
  // On touch it sits clear of the selection handles under the text.
  const below = coarse || rect.top < 64
  const gap = coarse ? 28 : 8
  const style: React.CSSProperties = {
    left: Math.min(Math.max(8, rect.left + rect.width / 2), window.innerWidth - 8),
    top: below ? rect.bottom + gap : rect.top - gap,
    transform: below ? 'translateX(-50%)' : 'translate(-50%, -100%)',
  }
  const run = (fn?: (s: SelectionSnapshot) => void) => () => {
    if (!fn) return
    fn(snap)
    setSnap(null)
  }
  const { onComment, onSuggest, onCopyLink, onAsk } = actions

  return createPortal(
    <div
      role="toolbar"
      aria-label="Selection actions"
      style={style}
      // Keep the selection: a mousedown here would otherwise collapse it.
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        'tela-selection-bubble fixed z-50 flex items-center gap-[1px] p-[var(--space-1)]',
        'rounded-[var(--radius-md)] bg-[var(--text-primary)] text-[var(--surface-1)] shadow-[var(--shadow-lg)]',
        'font-[family-name:var(--font-sans)] text-[length:var(--text-sm)]',
      )}
    >
      {onComment ? (
        <BubbleAction label="Comment" hint={coarse ? undefined : COMMENT_SHORTCUT_LABEL} onClick={run(onComment)} wide>
          <MessageSquarePlus width={15} height={15} />
        </BubbleAction>
      ) : null}
      {onSuggest ? (
        <BubbleAction label="Suggest edit" onClick={run(onSuggest)} wide>
          <WandSparkles width={15} height={15} />
        </BubbleAction>
      ) : null}
      {onComment || onSuggest ? <span aria-hidden className="mx-[var(--space-1)] h-[var(--space-5)] w-[1px] bg-[var(--surface-1)] opacity-25" /> : null}
      <BubbleAction label="Copy link to this passage" onClick={run(onCopyLink)}>
        <Link2 width={15} height={15} />
      </BubbleAction>
      {onAsk ? (
        <BubbleAction label="Ask about this" onClick={run(onAsk)}>
          <Sparkles width={15} height={15} />
        </BubbleAction>
      ) : null}
    </div>,
    document.body,
  )
}

function BubbleAction({
  label,
  hint,
  wide,
  onClick,
  children,
}: {
  label: string
  hint?: string
  wide?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={hint ? `${label} (${hint})` : label}
      aria-label={label}
      className={cn(
        'inline-flex items-center gap-[var(--space-2)] h-[var(--space-7)] rounded-[var(--radius-sm)] cursor-pointer',
        'hover:bg-[color-mix(in_srgb,var(--surface-1)_16%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
        wide ? 'px-[var(--space-2)] font-medium' : 'w-[var(--space-7)] justify-center',
      )}
    >
      {children}
      {wide ? <span>{label}</span> : null}
    </button>
  )
}
