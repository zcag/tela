import { resolveAnchor } from './anchor'
import { buildTextMap, rangeFor } from './view-anchor'
import { paintHighlight } from './active-highlight'

// A link to a passage (?hl=<text>, from Copy link on a selection) opens the
// page scrolled to that text with it marked, until the reader clicks anywhere.
// Our own parameter rather than the browser's #:~:text= fragment: the SPA
// renders the body after load, by which time the browser has given up looking,
// and its fragment is invisible to the page. Returns the cleanup.
export function markLinkedPassage(root: HTMLElement, text: string): (() => void) | undefined {
  const { text: flat, segs } = buildTextMap(root)
  let res = resolveAnchor(flat, { prefix: '', exact: text, suffix: '' })
  // The passage repeats: the first occurrence beats landing nowhere.
  if (!res) {
    const i = flat.indexOf(text)
    if (i >= 0) res = { from: i, to: i + text.length }
  }
  const range = res && rangeFor(segs, res.from, res.to)
  if (!range) return
  range.startContainer.parentElement?.scrollIntoView({ block: 'center' })
  const clear = paintHighlight('tela-linked-passage', range) ?? (() => {})
  const onClick = () => {
    clear()
    document.removeEventListener('pointerdown', onClick, true)
  }
  document.addEventListener('pointerdown', onClick, true)
  return () => {
    clear()
    document.removeEventListener('pointerdown', onClick, true)
  }
}
