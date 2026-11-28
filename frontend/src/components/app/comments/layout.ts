// Margin layout: each thread wants to sit level with its passage; cards may not
// overlap. The active card gets exactly its wanted spot and the rest give way
// around it (down below it, up above it), the way a document margin behaves
// when you select a thread further down.

export interface MarginItem {
  id: string
  want: number
  height: number
}

export function layoutMargin(items: MarginItem[], activeId: string | null, gap: number): Map<string, number> {
  const sorted = [...items].sort((a, b) => a.want - b.want || a.id.localeCompare(b.id))
  const top = new Map<string, number>()
  let pivot = activeId ? sorted.findIndex((i) => i.id === activeId) : -1
  if (pivot < 0) pivot = 0
  if (sorted.length === 0) return top

  const anchor = sorted[pivot]
  top.set(anchor.id, activeId ? anchor.want : Math.max(0, anchor.want))
  let floor = top.get(anchor.id)! + anchor.height + gap
  for (let i = pivot + 1; i < sorted.length; i++) {
    const t = Math.max(sorted[i].want, floor)
    top.set(sorted[i].id, t)
    floor = t + sorted[i].height + gap
  }
  let ceiling = top.get(anchor.id)! - gap
  for (let i = pivot - 1; i >= 0; i--) {
    const t = Math.min(sorted[i].want, ceiling - sorted[i].height)
    top.set(sorted[i].id, t)
    ceiling = t - gap
  }
  // With nothing selected, cards pushed above the rail's top shift back down
  // so none is cut off. With a card selected, it keeps its spot level with its
  // passage and the earlier ones may slide up out of view, as in a document
  // margin: drifting the selected card away from its text is the worse failure.
  const minTop = Math.min(...top.values())
  if (minTop < 0 && !activeId) for (const [k, v] of top) top.set(k, v - minTop)
  return top
}
