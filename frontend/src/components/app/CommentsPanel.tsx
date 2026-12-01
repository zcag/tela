import { useEffect, useMemo, useState } from 'react'
import type { CommentAnchor } from '../../lib/comments/anchor'
import {
  scrollAndFlashBodyAnchor,
  scrollAndFlashPanelThread,
  scrollAndFlashViewAnchor,
} from '../../lib/comments/coordination'
import {
  useComments,
  useCreateComment,
  useApplySuggestion,
  useDeleteComment,
  useToggleReaction,
  useUpdateComment,
} from '../../lib/comments/use-comments'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../ui/sheet'
import { Toggle } from '../ui/toggle'
import { CommentInput } from './comments/CommentInput'
import { DraftComposer, type DraftMode, type DraftSubmit } from './comments/DraftComposer'
import { ThreadCard } from './comments/ThreadCard'
import { COMMENT_SHORTCUT_LABEL } from '../../lib/comments/selection'

interface CommentsPanelProps {
  pageId: number
  spaceId: number
  open: boolean
  onOpenChange: (open: boolean) => void
  // Live editor/reader selection state. The composer shows only with one.
  hasSelection: boolean
  // Snapshot the current selection into a CommentAnchor at submit time.
  captureAnchor: () => CommentAnchor | null
  anchorPreview: string | null
  me: { id: number; username: string }
  isSpaceOwner: boolean
  // Thread root ids whose anchor no longer resolves against the page text.
  orphanIds: Set<number>
  showResolved: boolean
  onShowResolvedChange: (next: boolean) => void
  canCompose?: boolean
  // Bumped when the selection bubble asks for the composer: remounts it focused.
  composeFocusSignal?: number
  // Which kind of thread the bubble asked for.
  composeMode?: DraftMode
  // Thread to open expanded (a highlight that was clicked).
  activeId?: number | null
  onActiveChange?: (id: number | null) => void
  // Which body the thread rows scroll to: the editor's decorations or the
  // reader's painted highlights.
  surface?: 'editor' | 'reader'
}

// The comments list as a side sheet: the surface on narrow screens and touch,
// where there is no room for a margin beside the text, and in the editor.
export function CommentsPanel({
  pageId,
  spaceId,
  open,
  onOpenChange,
  hasSelection,
  captureAnchor,
  anchorPreview,
  me,
  isSpaceOwner,
  orphanIds,
  showResolved,
  onShowResolvedChange,
  canCompose = true,
  composeFocusSignal = 0,
  composeMode = 'comment',
  activeId: activeIdProp,
  onActiveChange,
  surface = 'editor',
}: CommentsPanelProps) {
  const commentsQuery = useComments({ pageId })
  const createComment = useCreateComment(pageId, me)
  const updateComment = useUpdateComment(pageId)
  const deleteComment = useDeleteComment(pageId)
  const toggleReaction = useToggleReaction(pageId, me)
  const applySuggestion = useApplySuggestion(pageId)
  const [localActive, setLocalActive] = useState<number | null>(null)
  const activeId = activeIdProp !== undefined ? activeIdProp : localActive
  // Cancel hides the composer for this selection; a new selection or another
  // Comment click brings it back.
  const composerKey = `${composeFocusSignal}:${composeMode}:${anchorPreview ?? ''}`
  const [dismissed, setDismissed] = useState<string | null>(null)
  const setActive = onActiveChange ?? setLocalActive

  // A thread opened from its highlight is brought into view in the list.
  useEffect(() => {
    if (!open || activeIdProp == null) return
    const t = window.setTimeout(() => scrollAndFlashPanelThread(activeIdProp), 150)
    return () => window.clearTimeout(t)
  }, [open, activeIdProp])

  const threads = useMemo(() => commentsQuery.data ?? [], [commentsQuery.data])
  const openCount = threads.filter((t) => !t.root.resolved).length
  const resolvedCount = threads.length - openCount
  const display = useMemo(
    () => [...threads.filter((t) => showResolved || !t.root.resolved)].reverse(),
    [threads, showResolved],
  )

  const actions = {
    onReply: async (rootId: number, body: string) => {
      await createComment.mutateAsync({ body, parent_id: rootId })
    },
    onEdit: async (id: number, body: string) => {
      await updateComment.mutateAsync({ id, body })
    },
    onDelete: async (id: number) => {
      await deleteComment.mutateAsync({ id })
    },
    onToggleResolved: async (id: number, resolved: boolean) => {
      await updateComment.mutateAsync({ id, resolved })
    },
    onReact: (id: number, emoji: string) => toggleReaction.mutate({ id, emoji }),
    // Applying rewrites the saved page and reloads open editors, the one you
    // are typing in included; from the editor, Apply is offered in read view.
    onApply:
      surface === 'reader'
        ? async (id: number, force?: boolean) => {
            await applySuggestion.mutateAsync({ id, force })
          }
        : undefined,
  }

  async function createRoot({ body, suggestion }: DraftSubmit) {
    const anchor = captureAnchor()
    if (!anchor) throw new Error('Select a passage in the page first.')
    await createComment.mutateAsync({
      body,
      suggestion,
      anchor_prefix: anchor.prefix,
      anchor_exact: anchor.exact,
      anchor_suffix: anchor.suffix,
    })
  }

  return (
    // Non-modal: the sheet sits beside the page so a new passage can be
    // selected without dismissing it.
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        side="right"
        className="flex flex-col"
        withOverlay={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <SheetHeader>
          <SheetTitle>Comments</SheetTitle>
          <SheetDescription>
            {openCount === 0 ? 'No open threads.' : `${openCount} open ${openCount === 1 ? 'thread' : 'threads'}.`}
          </SheetDescription>
          {resolvedCount > 0 ? (
            <div className="mt-[var(--space-2)]">
              <Toggle size="sm" pressed={showResolved} onPressedChange={onShowResolvedChange}>
                Show resolved ({resolvedCount})
              </Toggle>
            </div>
          ) : null}
        </SheetHeader>

        <SheetBody className="flex flex-col gap-[var(--space-3)]">
          {canCompose && hasSelection && anchorPreview && dismissed !== composerKey ? (
            <DraftComposer
              key={composerKey}
              quote={anchorPreview}
              initialMode={composeMode}
              spaceId={spaceId}
              onSubmit={createRoot}
              onCancel={() => setDismissed(composerKey)}
            />
          ) : canCompose ? (
            <div className="flex flex-col gap-[var(--space-2)]">
              <p className="m-0 text-[length:var(--text-xs)] text-[var(--text-muted)] font-[family-name:var(--font-sans)]">
                Select text on the page and press Comment ({COMMENT_SHORTCUT_LABEL}), or start a thread about the whole page:
              </p>
              <CommentInput
                compact
                spaceId={spaceId}
                draftKey={`page:${pageId}`}
                placeholder="Comment on this page"
                onSubmit={async (body) => {
                  await createComment.mutateAsync({ body, page_level: true })
                }}
              />
            </div>
          ) : null}

          {commentsQuery.isLoading ? (
            <p className="m-0 text-[length:var(--text-sm)] text-[var(--text-muted)]">Loading…</p>
          ) : commentsQuery.isError ? (
            <p role="alert" className="m-0 text-[length:var(--text-sm)] text-[var(--danger)]">
              Couldn't load comments.
            </p>
          ) : (
            display.map((t) => (
              <ThreadCard
                key={t.root.id}
                thread={t}
                meId={me.id}
                meUsername={me.username}
                isSpaceOwner={isSpaceOwner}
                spaceId={spaceId}
                active={activeId === t.root.id}
                showQuote
                isOrphan={orphanIds.has(t.root.id)}
                onActivate={() => {
                  setActive(t.root.id)
                  if (surface === 'editor') scrollAndFlashBodyAnchor(t.root.id)
                  else scrollAndFlashViewAnchor(t.root.id)
                }}
                {...actions}
              />
            ))
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
