import { diffArrays, diffLines, diffWordsWithSpace, type Change } from 'diff'

// Readable revision diffs. Two projections of the same pair of bodies:
//   - blocks: markdown split into blocks (paragraph, heading, list, table,
//     fence), diffed as units, with a changed block's words diffed inside it.
//     This is the "what did the edit say" view: a one-word fix in a long
//     paragraph shows one struck word and one inserted word, not a red and a
//     green copy of the paragraph.
//   - lines: the markdown source, line by line, with paired changed lines
//     word-highlighted. The exact view.
// Both collapse long unchanged runs to a "N unchanged" fold around context.

export type WordPart = { text: string; kind: 'same' | 'added' | 'removed' }

export type BlockEntry =
  | { kind: 'same'; text: string }
  | { kind: 'added'; text: string }
  | { kind: 'removed'; text: string }
  | { kind: 'changed'; old: string; new: string; words: WordPart[] }

export type LineEntry =
  | { kind: 'same'; text: string; oldNo: number; newNo: number }
  | { kind: 'added'; text: string; newNo: number; words?: WordPart[] }
  | { kind: 'removed'; text: string; oldNo: number; words?: WordPart[] }

export type Folded<T> = { kind: 'fold'; items: T[] }

export interface DiffStats {
  wordsAdded: number
  wordsRemoved: number
  blocksChanged: number
}

const FENCE_RE = /^\s*(```|~~~)/

// Blank-line-separated blocks, fence-aware: a blank line inside ``` stays in
// the code block instead of splitting it.
export function splitBlocks(md: string): string[] {
  const out: string[] = []
  let cur: string[] = []
  let fence: string | null = null
  const flush = () => {
    if (cur.length) out.push(cur.join('\n'))
    cur = []
  }
  for (const line of md.replace(/\r\n/g, '\n').split('\n')) {
    const m = FENCE_RE.exec(line)
    if (m) {
      if (fence == null) fence = m[1]
      else if (m[1] === fence) fence = null
    }
    if (fence == null && !m && line.trim() === '') {
      flush()
      continue
    }
    cur.push(line)
  }
  flush()
  return out
}

function toWordParts(changes: Change[]): WordPart[] {
  return changes.map((c) => ({
    text: c.value,
    kind: c.added ? 'added' : c.removed ? 'removed' : 'same',
  }))
}

export function wordDiff(a: string, b: string): WordPart[] {
  return toWordParts(diffWordsWithSpace(a, b))
}

// Share of the longer side's words that survive: below the threshold, two
// blocks are a deletion plus an unrelated insertion, and word-diffing them
// produces confetti, so they stay separate.
function similarity(parts: WordPart[]): number {
  let same = 0
  let oldLen = 0
  let newLen = 0
  for (const p of parts) {
    const n = p.text.trim() ? p.text.trim().split(/\s+/).length : 0
    if (p.kind === 'same') {
      same += n
      oldLen += n
      newLen += n
    } else if (p.kind === 'removed') oldLen += n
    else newLen += n
  }
  const longest = Math.max(oldLen, newLen)
  return longest === 0 ? 1 : same / longest
}

const PAIR_THRESHOLD = 0.4

// A run of removed blocks followed by added ones: pair them in order while they
// resemble each other, so an edited paragraph reads as one changed block.
function pairRun(removed: string[], added: string[]): BlockEntry[] {
  const out: BlockEntry[] = []
  let i = 0
  let j = 0
  while (i < removed.length && j < added.length) {
    const words = wordDiff(removed[i], added[j])
    if (similarity(words) >= PAIR_THRESHOLD) {
      out.push({ kind: 'changed', old: removed[i], new: added[j], words })
      i++
      j++
    } else if (removed.length - i >= added.length - j) {
      out.push({ kind: 'removed', text: removed[i++] })
    } else {
      out.push({ kind: 'added', text: added[j++] })
    }
  }
  while (i < removed.length) out.push({ kind: 'removed', text: removed[i++] })
  while (j < added.length) out.push({ kind: 'added', text: added[j++] })
  return out
}

export function diffBlocks(oldBody: string, newBody: string): BlockEntry[] {
  const parts = diffArrays(splitBlocks(oldBody), splitBlocks(newBody))
  const out: BlockEntry[] = []
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k]
    if (p.removed) {
      const next = parts[k + 1]
      const added = next?.added ? next.value : []
      if (next?.added) k++
      out.push(...pairRun(p.value, added))
    } else if (p.added) {
      for (const text of p.value) out.push({ kind: 'added', text })
    } else {
      for (const text of p.value) out.push({ kind: 'same', text })
    }
  }
  return out
}

function countWords(s: string): number {
  const t = s.trim()
  return t ? t.split(/\s+/).length : 0
}

export function blockStats(entries: BlockEntry[]): DiffStats {
  const s: DiffStats = { wordsAdded: 0, wordsRemoved: 0, blocksChanged: 0 }
  for (const e of entries) {
    if (e.kind === 'same') continue
    s.blocksChanged++
    if (e.kind === 'added') s.wordsAdded += countWords(e.text)
    else if (e.kind === 'removed') s.wordsRemoved += countWords(e.text)
    else
      for (const w of e.words) {
        if (w.kind === 'added') s.wordsAdded += countWords(w.text)
        else if (w.kind === 'removed') s.wordsRemoved += countWords(w.text)
      }
  }
  return s
}

function splitLines(value: string): string[] {
  if (value === '') return []
  const lines = value.split('\n')
  if (lines[lines.length - 1] === '') lines.pop()
  return lines
}

export function diffSourceLines(oldBody: string, newBody: string): LineEntry[] {
  const parts = diffLines(oldBody, newBody)
  const out: LineEntry[] = []
  let o = 1
  let n = 1
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k]
    if (p.removed) {
      const removed = splitLines(p.value)
      const next = parts[k + 1]
      const added = next?.added ? splitLines(next.value) : []
      if (next?.added) k++
      const rows: LineEntry[] = []
      const adds: LineEntry[] = []
      removed.forEach((text, i) => {
        const words = i < added.length ? wordDiff(text, added[i]) : undefined
        const paired = words && similarity(words) >= PAIR_THRESHOLD
        rows.push({
          kind: 'removed',
          text,
          oldNo: o++,
          words: paired ? words.filter((w) => w.kind !== 'added') : undefined,
        })
        if (i < added.length && paired)
          adds[i] = {
            kind: 'added',
            text: added[i],
            newNo: 0,
            words: words.filter((w) => w.kind !== 'removed'),
          }
      })
      added.forEach((text, i) => {
        const row = adds[i] ?? { kind: 'added', text, newNo: 0 }
        rows.push({ ...row, newNo: n++ } as LineEntry)
      })
      out.push(...rows)
    } else if (p.added) {
      for (const text of splitLines(p.value)) out.push({ kind: 'added', text, newNo: n++ })
    } else {
      for (const text of splitLines(p.value))
        out.push({ kind: 'same', text, oldNo: o++, newNo: n++ })
    }
  }
  return out
}

// Fold every run of unchanged items longer than 2*context+1 down to its edges:
// `context` items stay visible on each side of a change, the middle becomes one
// expandable fold. The very start and end keep context only toward the change.
export function foldUnchanged<T extends { kind: string }>(
  items: T[],
  context: number,
): (T | Folded<T>)[] {
  const out: (T | Folded<T>)[] = []
  let i = 0
  while (i < items.length) {
    if (items[i].kind !== 'same') {
      out.push(items[i++])
      continue
    }
    let j = i
    while (j < items.length && items[j].kind === 'same') j++
    const run = items.slice(i, j)
    const lead = i === 0 ? 0 : context
    const tail = j === items.length ? 0 : context
    if (run.length > lead + tail + 1) {
      out.push(...run.slice(0, lead))
      out.push({ kind: 'fold', items: run.slice(lead, run.length - tail) })
      out.push(...run.slice(run.length - tail))
    } else {
      out.push(...run)
    }
    i = j
  }
  return out
}
