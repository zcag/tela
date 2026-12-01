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
// typed in included, so the editor passes canApply=false. Built from the
// mutation functions, not the mutation results, which are new objects on every
// render and would rebuild every card's handlers with it.
export function useThreadActions(
  pageId: number,
  me: { id: number; username: string },
  canApply: boolean,
): ThreadActions & { createComment: ReturnType<typeof useCreateComment>['mutateAsync'] } {
  const create = useCreateComment(pageId, me).mutateAsync
  const update = useUpdateComment(pageId).mutateAsync
  const remove = useDeleteComment(pageId).mutateAsync
  const react = useToggleReaction(pageId, me).mutate
  const apply = useApplySuggestion(pageId).mutateAsync
  return useMemo(
    () => ({
      createComment: create,
      onReply: async (rootId: number, body: string) => {
        await create({ body, parent_id: rootId })
      },
      onEdit: async (id: number, body: string) => {
        await update({ id, body })
      },
      onDelete: async (id: number) => {
        await remove({ id })
      },
      onToggleResolved: async (id: number, resolved: boolean) => {
        await update({ id, resolved })
      },
      onReact: (id: number, emoji: string) => react({ id, emoji }),
      onApply: canApply
        ? async (id: number, force?: boolean) => {
            await apply({ id, force })
          }
        : undefined,
    }),
    [create, update, remove, react, apply, canApply],
  )
}
