import { useRef, useState } from 'react'
import { MessageSquare, WandSparkles } from 'lucide-react'
import { cn } from '../../../lib/utils'
import { CommentInput } from './CommentInput'

export type DraftMode = 'comment' | 'suggest'

export interface DraftSubmit {
  body: string
  suggestion?: string
}

// The new-thread composer. On a quoted passage it has two modes: a comment, or
// a suggested edit (the passage, editable; the comment then becomes optional).
// Without a passage it starts a thread about the whole page.
export function DraftComposer({
  quote,
  spaceId,
  onSubmit,
  onCancel,
  draftKey,
  initialMode = 'comment',
}: {
  initialMode?: DraftMode
  quote: string | null
  spaceId?: number
  onSubmit: (d: DraftSubmit) => Promise<void>
  onCancel: () => void
  draftKey?: string
}) {
  const [mode, setMode] = useState<DraftMode>(quote == null ? 'comment' : initialMode)
  const [suggestion, setSuggestion] = useState(quote ?? '')
  // Emptying the passage suggests deleting it.
  const changed = suggestion !== quote
  const submitRef = useRef<(() => void) | null>(null)

  return (
    <div
      className={cn(
        'flex flex-col gap-[var(--space-2)] p-[var(--space-3)] rounded-[var(--radius-md)] font-[family-name:var(--font-sans)]',
        'border border-[var(--comment-anchor-color)] bg-[var(--surface-1)] shadow-[var(--shadow-lg)]',
      )}
    >
      {quote != null ? (
        <div className="flex items-center gap-[var(--space-1)]" role="tablist" aria-label="Kind of comment">
          {(['comment', 'suggest'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setMode(m)}
              className={cn(
                'inline-flex items-center gap-[var(--space-1)] px-[var(--space-2)] h-[var(--space-6)] rounded-[var(--radius-sm)] cursor-pointer',
                'text-[length:var(--text-xs)] font-medium',
                mode === m ? 'bg-[var(--surface-2)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {m === 'comment' ? <MessageSquare width={12} height={12} /> : <WandSparkles width={12} height={12} />}
              {m === 'comment' ? 'Comment' : 'Suggest edit'}
            </button>
          ))}
        </div>
      ) : (
        <span className="text-[length:var(--text-xs)] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          About this page
        </span>
      )}

      {quote != null && mode === 'comment' ? (
        <p className="m-0 pl-[var(--space-2)] border-l-2 border-[var(--comment-anchor-color)] text-[length:var(--text-xs)] text-[var(--text-muted)] line-clamp-2">
          {quote}
        </p>
      ) : null}

      {quote != null && mode === 'suggest' ? (
        <textarea
          value={suggestion}
          onChange={(e) => setSuggestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              submitRef.current?.()
            }
          }}
          aria-label="Suggested text"
          rows={3}
          autoFocus
          className={cn(
            'w-full m-0 resize-y rounded-[var(--radius-sm)] px-[var(--space-3)] py-[var(--space-2)] outline-none',
            'border border-[var(--border-subtle)] bg-[var(--surface-2)] focus:border-[var(--accent)]',
            'text-[length:var(--text-sm)] leading-[var(--leading-normal)] text-[var(--text-primary)] font-[family-name:var(--font-sans)]',
          )}
        />
      ) : null}

      <CommentInput
        key={mode}
        autoFocus={mode === 'comment'}
        spaceId={spaceId}
        draftKey={draftKey}
        allowEmpty={mode === 'suggest' && changed}
        submitRef={submitRef}
        placeholder={mode === 'suggest' ? 'Why? (optional)' : quote == null ? 'Start a discussion about this page' : undefined}
        submitLabel={mode === 'suggest' ? 'Suggest' : 'Comment'}
        onCancel={onCancel}
        onSubmit={async (body) => {
          if (mode === 'suggest') {
            if (!changed) throw new Error('Change the text to suggest an edit.')
            if (!suggestion.trim() && !body) throw new Error('Say why it should go.')
            await onSubmit({ body, suggestion })
          } else await onSubmit({ body })
        }}
      />
    </div>
  )
}
