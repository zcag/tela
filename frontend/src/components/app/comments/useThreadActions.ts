import { useMemo } from 'react'
import {
  useApplySuggestion,
  useDeleteComment,
  useToggleReaction,
  useUpdateComment,
  useCreateComment,
} from '../../../lib/comments/use-comments'
import type { ThreadActions } from './ThreadCard'

// Applying rewrites the saved page and reloads open editors, the one being
// typed in included, so the editor passes canApply=false.
export function useThreadActions(
  pageId: number,
  me: { id: number; username: string },
  canApply: boolean,
): ThreadActions & { createComment: ReturnType<typeof useCreateComment> } {
  const createComment = useCreateComment(pageId, me)
  const updateComment = useUpdateComment(pageId)
  const deleteComment = useDeleteComment(pageId)
  const toggleReaction = useToggleReaction(pageId, me)
  const applySuggestion = useApplySuggestion(pageId)
  return useMemo(
    () => ({
      createComment,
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
      onApply: canApply
        ? async (id: number, force?: boolean) => {
            await applySuggestion.mutateAsync({ id, force })
          }
        : undefined,
    }),
    [createComment, updateComment, deleteComment, toggleReaction, applySuggestion, canApply],
  )
}
