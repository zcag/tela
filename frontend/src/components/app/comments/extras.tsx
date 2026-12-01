import { useMemo, useState } from 'react'
import { SmilePlus, WandSparkles } from 'lucide-react'
import { ApiError } from '../../../lib/api'
import { REACTION_EMOJI, type Comment } from '../../../lib/comments/use-comments'
import { wordDiff } from '../../../lib/diff/block-diff'
import { relativeTimeFromSqlite } from '../../../lib/relativeTime'
import { Button } from '../../ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover'
import { cn } from '../../../lib/utils'

// A suggested change as GitHub shows one: the quoted passage with the words it
// would lose struck and the words it would gain marked, plus Apply.
export function SuggestionBlock({
  root,
  onApply,
}: {
  root: Comment
  onApply?: (id: number, force?: boolean) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Someone has the page open in the editor: say so, and offer to go ahead.
  const [busyElsewhere, setBusyElsewhere] = useState<string | null>(null)
  const parts = useMemo(() => wordDiff(root.anchor_exact ?? '', root.suggestion ?? ''), [root.anchor_exact, root.suggestion])
  const applied = root.suggestion_applied_at != null

  async function apply(force = false) {
    if (!onApply) return
    setBusy(true)
    setError(null)
    setBusyElsewhere(null)
    try {
      await onApply(root.id, force)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'page_being_edited') setBusyElsewhere(err.message)
      else setError(err instanceof ApiError ? err.message : 'Could not apply the change.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-[var(--space-2)] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-[var(--space-2)]">
      <span className="flex items-center gap-[var(--space-1)] text-[length:var(--text-xs)] font-medium text-[var(--text-muted)]">
        <WandSparkles width={12} height={12} /> Suggested change
      </span>
      <p className="m-0 whitespace-pre-wrap break-words text-[length:var(--text-sm)] leading-[var(--leading-normal)] text-[var(--text-primary)]">
        {parts.map((w, i) =>
          w.kind === 'same' ? (
            <span key={i}>{w.text}</span>
          ) : w.kind === 'removed' ? (
            <del key={i} className="tela-diff-del">
              {w.text}
            </del>
          ) : (
            <ins key={i} className="tela-diff-ins">
              {w.text}
            </ins>
          ),
        )}
      </p>
      {applied ? (
        <span className="text-[length:var(--text-xs)] text-[var(--accent-positive-fg)]">
          Applied by {root.suggestion_applied_by_username ?? 'someone'} · {relativeTimeFromSqlite(root.suggestion_applied_at!)}
        </span>
      ) : !onApply && root.id > 0 && !root.resolved ? (
        <span className="text-[length:var(--text-xs)] text-[var(--text-muted)]">Apply it from the read view.</span>
      ) : onApply && root.id > 0 ? (
        busyElsewhere ? (
          <div role="alert" className="flex flex-col gap-[var(--space-2)] text-[length:var(--text-xs)] text-[var(--accent-warning-fg)]">
            <span>{busyElsewhere}.</span>
            <span className="flex items-center gap-[var(--space-2)]">
              <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void apply(true)}>
                {busy ? 'Applying…' : 'Apply anyway'}
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setBusyElsewhere(null)}>
                Later
              </Button>
            </span>
          </div>
        ) : (
        <div className="flex items-center gap-[var(--space-2)]">
          <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => void apply()}>
            {busy ? 'Applying…' : 'Apply change'}
          </Button>
          {error ? <span role="alert" className="text-[length:var(--text-xs)] text-[var(--danger)]">{error}</span> : null}
        </div>
        )
      ) : null}
    </div>
  )
}

// Reaction chips under a comment. A chip lists who reacted on hover; your own
// are tinted, so a second click reads as undo.
export function Reactions({
  comment,
  me,
  onReact,
}: {
  comment: Comment
  me: string
  onReact?: (id: number, emoji: string) => void
}) {
  const reactions = comment.reactions ?? []
  if (!onReact || reactions.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-[var(--space-1)]">
      {reactions.map((r) => {
        const mine = r.users.includes(me)
        return (
          <button
            key={r.emoji}
            type="button"
            title={r.users.join(', ')}
            aria-pressed={mine}
            onClick={() => onReact(comment.id, r.emoji)}
            className={cn(
              'inline-flex items-center gap-[var(--space-1)] h-[var(--space-6)] px-[var(--space-2)] rounded-full border cursor-pointer',
              'text-[length:var(--text-xs)]',
              mine
                ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)]',
            )}
          >
            <span>{r.emoji}</span>
            <span>{r.users.length}</span>
          </button>
        )
      })}
    </div>
  )
}

// The add-reaction button, in the comment's header beside its menu; shown when
// you are on the card (always on touch).
export function ReactionPicker({ comment, onReact }: { comment: Comment; onReact?: (id: number, emoji: string) => void }) {
  const [open, setOpen] = useState(false)
  if (!onReact || comment.id < 0) return null
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Add reaction"
          className="tela-react-trigger opacity-0 shrink-0 inline-flex items-center justify-center h-[var(--space-6)] w-[var(--space-6)] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
        >
          <SmilePlus width={14} height={14} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex gap-[var(--space-1)] p-[var(--space-1)] w-auto">
        {REACTION_EMOJI.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => {
              onReact(comment.id, e)
              setOpen(false)
            }}
            className="h-[var(--space-7)] w-[var(--space-7)] rounded-[var(--radius-sm)] text-[length:var(--text-base)] hover:bg-[var(--surface-2)] cursor-pointer"
          >
            {e}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}
