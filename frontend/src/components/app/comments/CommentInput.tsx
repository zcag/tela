import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '../../../lib/api'
import { Button } from '../../ui/button'
import { cn } from '../../../lib/utils'
import { useMentionables } from './useMentionables'

interface CommentInputProps {
  onSubmit: (body: string) => Promise<void>
  onCancel?: () => void
  placeholder?: string
  submitLabel?: string
  autoFocus?: boolean
  initial?: string
  spaceId?: number
  // Compact: a one-line "Reply…" field that grows into the full composer on
  // focus, so an idle thread costs one line instead of a form.
  compact?: boolean
  // Keep unsent text across reloads and closed threads (per browser).
  draftKey?: string
  // Submit without text (a suggested edit carries its own content).
  allowEmpty?: boolean
  // Lets a sibling field (the suggested text) send with Ctrl/Cmd+Enter too.
  submitRef?: React.RefObject<(() => void) | null>
}

const DRAFT_PREFIX = 'tela:comment-draft:'

function loadDraft(key?: string): string {
  if (!key) return ''
  try {
    return localStorage.getItem(DRAFT_PREFIX + key) ?? ''
  } catch {
    return ''
  }
}

function saveDraft(key: string | undefined, v: string) {
  if (!key) return
  try {
    if (v) localStorage.setItem(DRAFT_PREFIX + key, v)
    else localStorage.removeItem(DRAFT_PREFIX + key)
  } catch {
    // Storage unavailable (private window): drafts just don't persist.
  }
}

const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

// The @-token being typed right before the caret, if any.
function mentionQuery(value: string, caret: number): { start: number; q: string } | null {
  const m = /(^|[\s(])@([\w.-]*)$/.exec(value.slice(0, caret))
  return m ? { start: caret - m[2].length - 1, q: m[2].toLowerCase() } : null
}

export function CommentInput({
  onSubmit,
  onCancel,
  placeholder = 'Comment, or @mention someone',
  submitLabel = 'Comment',
  autoFocus,
  initial = '',
  spaceId,
  compact = false,
  draftKey,
  allowEmpty = false,
  submitRef,
}: CommentInputProps) {
  const [body, setBodyState] = useState(() => initial || loadDraft(draftKey))
  const setBody = (v: string) => {
    setBodyState(v)
    saveDraft(draftKey, v)
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [focused, setFocused] = useState(!!autoFocus)
  const [caret, setCaret] = useState(0)
  const [pick, setPick] = useState(0)
  // Esc closes the mention list for the @-token being typed, not the comment.
  const [pickerClosedAt, setPickerClosedAt] = useState<number | null>(null)
  const ref = useRef<HTMLTextAreaElement>(null)
  const people = useMentionables(spaceId)

  useEffect(() => {
    if (autoFocus) ref.current?.focus({ preventScroll: true })
  }, [autoFocus])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [body, focused])

  const raw = focused ? mentionQuery(body, caret) : null
  const query = raw && raw.start !== pickerClosedAt ? raw : null
  const suggestions = useMemo(
    () => (query ? people.filter((p) => p.username.toLowerCase().startsWith(query.q)).slice(0, 6) : []),
    [people, query],
  )

  function insertMention(username: string) {
    if (!query) return
    const next = `${body.slice(0, query.start)}@${username} ${body.slice(caret)}`
    const pos = query.start + username.length + 2
    setBody(next)
    setPick(0)
    requestAnimationFrame(() => {
      ref.current?.setSelectionRange(pos, pos)
      setCaret(pos)
    })
  }

  async function submit() {
    const trimmed = body.trim()
    if ((!trimmed && !allowEmpty) || busy) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit(trimmed)
      setBody('')
      if (compact) {
        setFocused(false)
        ref.current?.blur()
      }
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not post. Try again.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!submitRef) return
    submitRef.current = () => void submit()
    return () => {
      submitRef.current = null
    }
  })

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      void submit()
      return
    }
    if (suggestions.length) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setPickerClosedAt(query?.start ?? null)
        return
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setPick((i) => (i + (e.key === 'ArrowDown' ? 1 : suggestions.length - 1)) % suggestions.length)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        insertMention(suggestions[Math.min(pick, suggestions.length - 1)].username)
        return
      }
    }
    // Esc leaves the box and keeps what you wrote (and its saved draft);
    // the Cancel button is the one that throws it away.
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setFocused(false)
      ref.current?.blur()
      onCancel?.()
    }
  }

  const expanded = !compact || focused || body.length > 0
  return (
    <div className="relative flex flex-col gap-[var(--space-2)]" onClick={(e) => e.stopPropagation()}>
      <textarea
        ref={ref}
        rows={1}
        value={body}
        placeholder={placeholder}
        aria-label={placeholder}
        disabled={busy}
        onChange={(e) => {
          setBody(e.target.value)
          setCaret(e.target.selectionStart)
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onFocus={() => setFocused(true)}
        onBlur={() => window.setTimeout(() => setFocused(false), 120)}
        onKeyDown={onKeyDown}
        className={cn(
          'w-full resize-none overflow-hidden m-0',
          'rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-1)]',
          'px-[var(--space-3)] py-[var(--space-2)]',
          'text-[length:var(--text-sm)] leading-[var(--leading-normal)] text-[var(--text-primary)] font-[family-name:var(--font-sans)]',
          'placeholder:text-[var(--text-muted)] outline-none',
          'focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]',
          expanded && 'min-h-[calc(var(--space-8)*1.5)]',
        )}
      />
      {suggestions.length > 0 ? (
        <ul
          role="listbox"
          aria-label="Mention someone"
          className={cn(
            'absolute left-0 right-0 top-full z-20 mt-[var(--space-1)] m-0 p-[var(--space-1)] list-none',
            'rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-1)] shadow-[var(--shadow-md)]',
          )}
        >
          {suggestions.map((p, i) => (
            <li
              key={p.username}
              role="option"
              aria-selected={i === pick}
              onMouseDown={(e) => {
                e.preventDefault()
                insertMention(p.username)
              }}
              className={cn(
                'flex items-baseline gap-[var(--space-2)] px-[var(--space-2)] py-[var(--space-1)] rounded-[var(--radius-sm)] cursor-pointer',
                'text-[length:var(--text-sm)] font-[family-name:var(--font-sans)]',
                i === pick ? 'bg-[var(--surface-2)]' : '',
              )}
            >
              <span className="text-[var(--text-primary)]">@{p.username}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p role="alert" className="m-0 text-[length:var(--text-xs)] text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      {expanded ? (
        <div className="flex items-center justify-end gap-[var(--space-2)]">
          <span className="mr-auto text-[length:var(--text-xs)] text-[var(--text-muted)] font-[family-name:var(--font-sans)]">
            {MOD}+↵ to send
          </span>
          {onCancel || compact ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setBody('')
                setFocused(false)
                onCancel?.()
              }}
            >
              Cancel
            </Button>
          ) : null}
          <Button
            type="button"
            variant="primary"
            size="sm"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void submit()}
            disabled={busy || (body.trim().length === 0 && !allowEmpty)}
          >
            {busy ? 'Sending…' : submitLabel}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
