// The passage of the thread you are looking at (hovered, selected, or being
// written) painted on top of the ordinary comment highlight, via the CSS
// Custom Highlight API like the rest: paint only, no DOM changes. Returns the
// cleanup so it drops straight into a useEffect.
const NAME = 'tela-comment-active'

type HighlightCtor = new (...ranges: Range[]) => unknown
type Registry = { set: (n: string, h: unknown) => void; delete: (n: string) => void }

export function paintActivePassage(range: Range | null): (() => void) | undefined {
  const reg = (CSS as unknown as { highlights?: Registry }).highlights
  const Ctor = (globalThis as unknown as { Highlight?: HighlightCtor }).Highlight
  if (!reg || !Ctor) return
  if (!range) {
    reg.delete(NAME)
    return
  }
  reg.set(NAME, new Ctor(range))
  return () => reg.delete(NAME)
}
