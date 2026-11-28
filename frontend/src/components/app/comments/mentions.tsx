import type { ReactNode } from 'react'

const MENTION_RE = /(^|[^\w@.])@([A-Za-z0-9][A-Za-z0-9_.-]*[A-Za-z0-9_]|[A-Za-z0-9])/g
const URL_RE = /https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g

// A comment body as text with its @mentions and bare links made live. Plain
// text on purpose: comments are conversation, and the same body has to read
// well in an email, an agent's tool result and the margin.
export function CommentText({ body }: { body: string }) {
  const parts: ReactNode[] = []
  const tokens: { at: number; len: number; node: ReactNode }[] = []
  for (const m of body.matchAll(MENTION_RE)) {
    const at = (m.index ?? 0) + m[1].length
    tokens.push({
      at,
      len: m[2].length + 1,
      node: (
        <span key={`m${at}`} className="tela-comment-mention">
          @{m[2]}
        </span>
      ),
    })
  }
  for (const m of body.matchAll(URL_RE)) {
    const at = m.index ?? 0
    if (tokens.some((t) => at >= t.at && at < t.at + t.len)) continue
    tokens.push({
      at,
      len: m[0].length,
      node: (
        <a key={`u${at}`} href={m[0]} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline underline-offset-2 break-all">
          {m[0]}
        </a>
      ),
    })
  }
  tokens.sort((a, b) => a.at - b.at)
  let i = 0
  for (const t of tokens) {
    if (t.at < i) continue
    parts.push(body.slice(i, t.at), t.node)
    i = t.at + t.len
  }
  parts.push(body.slice(i))
  return <>{parts}</>
}
