import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { MessageSquarePlus } from 'lucide-react'
import {
  COMMENT_SHORTCUT_LABEL,
  currentSelection,
  type SelectionSnapshot,
} from '../../../lib/comments/selection'
import { cn } from '../../../lib/utils'

// "Select text, then comment": a small Comment button floats over any text
// selected in the reading column (above it with a mouse, below it on touch,
// where the OS selection menu owns the space above), and the Google Docs
// shortcut does the same from the keyboard.
export function SelectionBubble({
  root,
  onComment,
}: {
  root: HTMLElement | null
  onComment: (s: SelectionSnapshot) => void
}) {
  const [snap, setSnap] = useState<SelectionSnapshot | null>(null)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

  useEffect(() => {
    if (!root) return
    let raf = 0
    const sample = () => {
      raf = 0
      const s = currentSelection(root)
      setSnap(s)
      setRect(s ? s.range.getBoundingClientRect() : null)
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(sample)
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.code === 'KeyM') {
        const s = currentSelection(root)
        if (!s) return
        e.preventDefault()
        onComment(s)
      }
    }
    document.addEventListener('selectionchange', schedule)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('selectionchange', schedule)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('keydown', onKey)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [root, onComment])

  if (!snap || !rect || (rect.width === 0 && rect.height === 0)) return null
  const below = coarse || rect.top < 56
  const style: React.CSSProperties = {
    left: Math.min(Math.max(8, rect.left + rect.width / 2), window.innerWidth - 8),
    top: below ? rect.bottom + 8 : rect.top - 8,
    transform: below ? 'translateX(-50%)' : 'translate(-50%, -100%)',
  }
  return createPortal(
    <button
      type="button"
      style={style}
      // Keep the selection: a mousedown on the button would otherwise collapse it.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        onComment(snap)
        setSnap(null)
      }}
      className={cn(
        'tela-selection-bubble fixed z-50 inline-flex items-center gap-[var(--space-2)]',
        'px-[var(--space-3)] py-[var(--space-1)] rounded-[var(--radius-md)] cursor-pointer',
        'bg-[var(--text-primary)] text-[var(--surface-1)] shadow-[var(--shadow-lg)]',
        'text-[length:var(--text-sm)] font-medium font-[family-name:var(--font-sans)]',
        coarse && 'py-[var(--space-2)]',
      )}
    >
      <MessageSquarePlus width={15} height={15} />
      Comment
      {coarse ? null : (
        <kbd className="font-[family-name:var(--font-sans)] text-[length:var(--text-xs)] opacity-60">
          {COMMENT_SHORTCUT_LABEL}
        </kbd>
      )}
    </button>,
    document.body,
  )
}
