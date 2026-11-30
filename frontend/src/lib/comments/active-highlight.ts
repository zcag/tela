// Named CSS Custom Highlights (paint only, no DOM changes) for passages that
// need to stand out over the ordinary comment highlight. Each use has its own
// name so one clearing never wipes another's paint.
type HighlightCtor = new (...ranges: Range[]) => unknown
type Registry = { set: (n: string, h: unknown) => void; delete: (n: string) => void }

export function paintHighlight(name: string, range: Range | null): (() => void) | undefined {
  const reg = (CSS as unknown as { highlights?: Registry }).highlights
  const Ctor = (globalThis as unknown as { Highlight?: HighlightCtor }).Highlight
  if (!reg || !Ctor) return
  if (!range) {
    reg.delete(name)
    return
  }
  reg.set(name, new Ctor(range))
  return () => reg.delete(name)
}

// The passage of the thread you are looking at (hovered, selected, or being
// written). Returns the cleanup so it drops straight into a useEffect.
export function paintActivePassage(range: Range | null): (() => void) | undefined {
  return paintHighlight('tela-comment-active', range)
}
