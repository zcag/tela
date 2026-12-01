import { forwardRef, useState } from 'react'
import { Bot, Check, MoreHorizontal, RotateCcw } from 'lucide-react'
import type { Comment, CommentThread } from '../../../lib/comments/use-comments'
import { ApiError } from '../../../lib/api'
import { relativeTimeFromSqlite } from '../../../lib/relativeTime'
import { Avatar, type AvatarTone } from '../../ui/avatar'
import { Button } from '../../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../ui/dropdown-menu'
import { cn } from '../../../lib/utils'
import { toast } from '../../ui/toast'
import { CommentInput } from './CommentInput'
import { CommentText } from './mentions'
import { ReactionPicker, Reactions, SuggestionBlock } from './extras'

export interface ThreadActions {
  onReply: (rootId: number, body: string) => Promise<void>
  onEdit: (id: number, body: string) => Promise<void>
  onDelete: (id: number) => Promise<void>
  onToggleResolved: (id: number, resolved: boolean) => Promise<void>
  onReact?: (id: number, emoji: string) => void
  onApply?: (id: number, force?: boolean) => Promise<void>
}

interface ThreadCardProps extends ThreadActions {
  thread: CommentThread
  meId: number
  meUsername: string
  isSpaceOwner: boolean
  spaceId?: number
  // The selected thread: shows every reply and the reply box. Idle threads
  // fold to the root plus a reply count, so the margin stays scannable.
  active: boolean
  onActivate?: () => void
  // Show the quoted passage above the thread (lists, where the thread is not
  // sitting beside its text).
  showQuote?: boolean
  isOrphan?: boolean
  className?: string
  style?: React.CSSProperties
}

const TONES: AvatarTone[] = ['collab-1', 'collab-2', 'collab-3', 'collab-4', 'collab-5', 'collab-6', 'collab-7', 'collab-8']

function toneFor(c: Comment): AvatarTone {
  return TONES[c.author_id % TONES.length]
}

function displayName(c: Comment) {
  return c.author_display_name || c.author_username
}

const isOptimistic = (id: number) => id < 0

// The page URL with ?comment=<id>: opening it opens this thread.
function copyThreadLink(id: number) {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('comment', String(id))
  void navigator.clipboard
    .writeText(url.toString())
    .then(() => toast({ title: 'Link to this thread copied', variant: 'success' }))
    .catch(() => toast({ title: "Couldn't copy the link", variant: 'destructive' }))
}

export const ThreadCard = forwardRef<HTMLDivElement, ThreadCardProps>(function ThreadCard(
  {
    thread,
    meId,
    meUsername,
    isSpaceOwner,
    spaceId,
    active,
    onActivate,
    showQuote = false,
    isOrphan = false,
    className,
    style,
    onReply,
    onEdit,
    onDelete,
    onToggleResolved,
    onReact,
    onApply,
  },
  ref,
) {
  const { root, replies } = thread
  const [busy, setBusy] = useState(false)
  const pending = isOptimistic(root.id)

  async function toggleResolved() {
    setBusy(true)
    try {
      await onToggleResolved(root.id, !root.resolved)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      ref={ref}
      style={style}
      data-comment-thread-id={String(root.id)}
      data-active={active ? '' : undefined}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button, textarea, a, [role="menu"]')) return
        onActivate?.()
      }}
      className={cn(
        'tela-thread-card flex flex-col gap-[var(--space-2)] p-[var(--space-3)]',
        'rounded-[var(--radius-md)] border bg-[var(--surface-1)] font-[family-name:var(--font-sans)]',
        active
          ? 'border-[var(--comment-anchor-color)] shadow-[var(--shadow-md)]'
          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] cursor-pointer',
        root.resolved && !active && 'opacity-70',
        pending && 'animate-pulse',
        className,
      )}
    >
      {!root.anchor_exact && !root.parent_id ? (
        <span className="text-[length:var(--text-xs)] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          About this page
        </span>
      ) : null}
      {showQuote && root.anchor_exact ? (
        <p className="m-0 pl-[var(--space-2)] border-l-2 border-[var(--comment-anchor-color)] text-[length:var(--text-xs)] text-[var(--text-muted)] line-clamp-2">
          {root.anchor_exact}
          {isOrphan ? <span className="ml-[var(--space-2)] italic">(passage no longer on the page)</span> : null}
        </p>
      ) : null}

      <CommentRow
        comment={root}
        meId={meId}
        isSpaceOwner={isSpaceOwner}
        spaceId={spaceId}
        onEdit={onEdit}
        onDelete={onDelete}
        me={meUsername}
        onReact={onReact}
        clamp={!active}
        between={root.suggestion != null ? <SuggestionBlock root={root} onApply={onApply} /> : null}
        trailing={
          pending ? null : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void toggleResolved()}
              title={root.resolved ? 'Reopen thread' : 'Resolve thread'}
              aria-label={root.resolved ? 'Reopen thread' : 'Resolve thread'}
              className={cn(
                'shrink-0 inline-flex items-center justify-center h-[var(--space-6)] w-[var(--space-6)] rounded-[var(--radius-sm)] cursor-pointer',
                'text-[var(--text-muted)] hover:text-[var(--accent-positive-fg)] hover:bg-[var(--accent-positive-soft)]',
              )}
            >
              {root.resolved ? <RotateCcw width={14} height={14} /> : <Check width={16} height={16} />}
            </button>
          )
        }
      />

      {root.resolved ? (
        <p className="m-0 text-[length:var(--text-xs)] text-[var(--text-muted)]">
          Resolved by {root.resolved_by_username ?? 'someone'}
          {root.resolved_at ? ` · ${relativeTimeFromSqlite(root.resolved_at)}` : ''}
        </p>
      ) : null}

      {replies.length > 0 && !active ? (
        <p className="m-0 text-[length:var(--text-xs)] text-[var(--accent)]">
          {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
          <span className="text-[var(--text-muted)]"> · last {relativeTimeFromSqlite(replies[replies.length - 1].created_at)}</span>
        </p>
      ) : null}

      {active
        ? replies.map((r) => (
            <div key={r.id} className="pt-[var(--space-2)] border-t border-[var(--border-subtle)]">
              <CommentRow comment={r} meId={meId} isSpaceOwner={isSpaceOwner} spaceId={spaceId} onEdit={onEdit} onDelete={onDelete} me={meUsername} onReact={onReact} />
            </div>
          ))
        : null}

      {active && !pending ? (
        <CommentInput
          compact
          spaceId={spaceId}
          placeholder={root.resolved ? 'Reply to reopen the discussion' : 'Reply, or @mention someone'}
          submitLabel="Reply"
          draftKey={`reply:${root.id}`}
          onSubmit={(body) => onReply(root.id, body)}
        />
      ) : null}
    </div>
  )
})

interface CommentRowProps {
  comment: Comment
  meId: number
  isSpaceOwner: boolean
  spaceId?: number
  onEdit: (id: number, body: string) => Promise<void>
  onDelete: (id: number) => Promise<void>
  trailing?: React.ReactNode
  between?: React.ReactNode
  me: string
  onReact?: (id: number, emoji: string) => void
  // Idle cards clamp long comments to a few lines.
  clamp?: boolean
}

function CommentRow({ comment, meId, isSpaceOwner, spaceId, onEdit, onDelete, trailing, between, me, onReact, clamp }: CommentRowProps) {
  const isRoot = comment.parent_id == null
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  async function doDelete() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await onDelete(comment.id)
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Could not delete. Try again.')
      setDeleting(false)
    }
  }
  const [editing, setEditing] = useState(false)
  const pending = isOptimistic(comment.id)
  const canEdit = comment.author_id === meId && !pending
  const canDelete = (comment.author_id === meId || isSpaceOwner) && !pending
  const isAgent = comment.via === 'agent'

  return (
    <div className="flex flex-col gap-[var(--space-1)] min-w-0">
      <div className="flex items-center gap-[var(--space-2)] min-w-0">
        <Avatar size="md" tone={isAgent ? 'neutral' : toneFor(comment)} aria-hidden>
          {isAgent ? <Bot width={14} height={14} /> : displayName(comment).slice(0, 1)}
        </Avatar>
        <span className="flex flex-col min-w-0 leading-[var(--leading-tight)]">
          <span className="truncate text-[length:var(--text-sm)] font-medium text-[var(--text-primary)]">
            {displayName(comment)}
          </span>
          <span className="truncate text-[length:var(--text-xs)] text-[var(--text-muted)]">
            {isAgent ? (
              <span className="text-[var(--accent)]" title="Written by an agent over MCP or the API">
                agent ·{' '}
              </span>
            ) : null}
            {pending ? 'sending…' : relativeTimeFromSqlite(comment.created_at)}
          </span>
        </span>
        <span className="ml-auto flex items-center">
          <ReactionPicker comment={comment} onReact={onReact} />
          {canEdit || canDelete || (isRoot && !pending) ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Comment actions"
                  className="shrink-0 inline-flex items-center justify-center h-[var(--space-6)] w-[var(--space-6)] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <MoreHorizontal width={14} height={14} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {isRoot && !pending ? (
                  <DropdownMenuItem onSelect={() => copyThreadLink(comment.id)}>Copy link to thread</DropdownMenuItem>
                ) : null}
                {canEdit ? <DropdownMenuItem onSelect={() => setEditing(true)}>Edit</DropdownMenuItem> : null}
                {canDelete ? (
                  <DropdownMenuItem onSelect={() => setConfirmDelete(true)}>Delete</DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {trailing}
        </span>
      </div>
      {editing ? (
        <CommentInput
          autoFocus
          initial={comment.body}
          spaceId={spaceId}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            await onEdit(comment.id, body)
            setEditing(false)
          }}
        />
      ) : comment.body ? (
        <p className={cn('m-0 whitespace-pre-wrap break-words text-[length:var(--text-sm)] leading-[var(--leading-normal)] text-[var(--text-primary)]', clamp && 'line-clamp-2')}>
          <CommentText body={comment.body} />
        </p>
      ) : null}
      {between}
      <Reactions comment={comment} me={me} onReact={onReact} />
      {confirmDelete ? (
        <div role="alertdialog" aria-label="Confirm delete" className="flex flex-wrap items-center gap-[var(--space-2)] rounded-[var(--radius-sm)] bg-[var(--accent-negative-soft)] px-[var(--space-2)] py-[var(--space-1)] text-[length:var(--text-xs)]">
          <span className="mr-auto text-[var(--accent-negative-fg)]">
            {deleteError ?? (isRoot ? 'Delete this thread and its replies?' : 'Delete this reply?')}
          </span>
          <Button type="button" size="sm" variant="ghost" disabled={deleting} onClick={() => { setConfirmDelete(false); setDeleteError(null) }}>
            Keep
          </Button>
          <Button type="button" size="sm" variant="danger" disabled={deleting} onClick={() => void doDelete()}>
            {deleting ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
