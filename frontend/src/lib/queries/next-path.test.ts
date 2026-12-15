import { describe, expect, it } from 'vitest'
import { sanitizeNextPath } from './auth'

describe('sanitizeNextPath', () => {
  it('keeps in-app paths', () => {
    for (const p of ['/spaces', '/spaces/3/pages/9?view=read#intro', '/oauth/authorize?x=1']) {
      expect(sanitizeNextPath(p)).toBe(p)
    }
  })

  it('rejects paths a browser would resolve to another host', () => {
    for (const p of ['//evil.com', '/\\evil.com', '/\\/evil.com', '/\t/evil.com', '/\n/evil.com', 'https://evil.com']) {
      expect(sanitizeNextPath(p)).toBeNull()
    }
  })

  it('rejects the login route itself', () => {
    expect(sanitizeNextPath('/login?next=/x')).toBeNull()
  })
})
