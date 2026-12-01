import { describe, expect, it } from 'vitest'
import {
  blockStats,
  diffBlocks,
  diffSourceLines,
  foldUnchanged,
  splitBlocks,
} from './block-diff'

describe('splitBlocks', () => {
  it('splits on blank lines but keeps a fence whole', () => {
    expect(splitBlocks('# T\n\npara one\nstill one\n\n```\na\n\nb\n```\n\nend\n')).toEqual([
      '# T',
      'para one\nstill one',
      '```\na\n\nb\n```',
      'end',
    ])
  })
})

describe('splitBlocks lists', () => {
  it('splits a list into items, nested lines staying with their item', () => {
    expect(splitBlocks('- a\n- b\n  - b1\n- c\n')).toEqual(['- a', '- b\n  - b1', '- c'])
  })
  it('turns one edited bullet into one changed item', () => {
    const d = diffBlocks('- one\n- check nobody is deploying\n- three\n', '- one\n- check nobody else is deploying\n- three\n')
    expect(d.map((e) => e.kind)).toEqual(['same', 'changed', 'same'])
  })
})

describe('diffBlocks', () => {
  it('turns a one-word edit into a changed block with a word diff', () => {
    const old = '# Title\n\nThe deploy runs on Fridays after lunch.\n\nKeep this.\n'
    const neu = '# Title\n\nThe deploy runs on Mondays after lunch.\n\nKeep this.\n'
    const d = diffBlocks(old, neu)
    expect(d.map((e) => e.kind)).toEqual(['same', 'changed', 'same'])
    const changed = d[1]
    if (changed.kind !== 'changed') throw new Error('expected changed')
    expect(changed.words.filter((w) => w.kind !== 'same').map((w) => w.text)).toEqual([
      'Fridays',
      'Mondays',
    ])
    expect(blockStats(d)).toEqual({ wordsAdded: 1, wordsRemoved: 1, blocksChanged: 1 })
  })

  it('keeps an unrelated replacement as a removal plus an addition', () => {
    const d = diffBlocks('alpha beta gamma delta\n', 'completely different words here\n')
    expect(d.map((e) => e.kind)).toEqual(['removed', 'added'])
  })

  it('reports inserted blocks as added', () => {
    const d = diffBlocks('a\n\nc\n', 'a\n\nb\n\nc\n')
    expect(d.map((e) => e.kind)).toEqual(['same', 'added', 'same'])
  })
})

describe('diffBlocks review fixes', () => {
  it('does not count renumbered ordered items as changed, and shows the new numbers', () => {
    const d = diffBlocks('1. a\n2. b\n3. c\n', '1. a\n2. new\n3. b\n4. c\n')
    expect(d.map((e) => e.kind)).toEqual(['same', 'added', 'same', 'same'])
    expect(d.map((e) => (e.kind === 'same' ? e.text : ''))).toEqual(['1. a', '', '3. b', '4. c'])
  })
  it('diffs a retitled heading as a heading', () => {
    const d = diffBlocks('## Deploy steps\n', '## Release steps\n')
    const e = d[0]
    if (e.kind !== 'changed') throw new Error('expected changed')
    expect(e.marker).toBe('##')
    expect(e.words.map((w) => w.text).join('')).not.toContain('#')
  })
  it('shows an edited table as old and new, not a word diff', () => {
    const d = diffBlocks('| a | b |\n|---|---|\n| 1 | 2 |\n', '| a | b |\n|---|---|\n| 1 | 3 |\n')
    expect(d.map((e) => e.kind)).toEqual(['removed', 'added'])
  })
})

describe('diffSourceLines', () => {
  it('numbers lines and word-highlights a paired edit', () => {
    const d = diffSourceLines('x\nhello world\ny\n', 'x\nhello there world\ny\n')
    expect(d.map((e) => e.kind)).toEqual(['same', 'removed', 'added', 'same'])
    const add = d[2]
    if (add.kind !== 'added') throw new Error('expected added')
    expect(add.newNo).toBe(2)
    expect(add.words?.some((w) => w.kind === 'added' && w.text.includes('there'))).toBe(true)
  })
})

describe('foldUnchanged', () => {
  const same = (n: number) => Array.from({ length: n }, () => ({ kind: 'same' }))
  it('folds the middle of a long unchanged run, keeping context next to changes', () => {
    const items = [...same(10), { kind: 'added' }, ...same(10)]
    const out = foldUnchanged(items, 2)
    expect(out.map((x) => x.kind)).toEqual(['fold', 'same', 'same', 'added', 'same', 'same', 'fold'])
  })
  it('leaves short runs alone', () => {
    const items = [{ kind: 'added' }, ...same(3), { kind: 'removed' }]
    expect(foldUnchanged(items, 1)).toHaveLength(5)
  })
})
