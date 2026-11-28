import { anchorForSelection } from './view-anchor'
import type { CommentAnchor } from './anchor'

export interface SelectionSnapshot {
  anchor: CommentAnchor
  preview: string
  range: Range
}

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
export const COMMENT_SHORTCUT_LABEL = MAC ? '⌘⌥M' : 'Ctrl+Alt+M'

export function currentSelection(root: HTMLElement): SelectionSnapshot | null {
  const sel = document.getSelection()
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null
  const range = sel.getRangeAt(0)
  if (!root.contains(range.commonAncestorContainer)) return null
  const a = anchorForSelection(root, range)
  return a ? { ...a, range: range.cloneRange() } : null
}
