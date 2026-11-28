import { useMemo } from 'react'
import { useSpaceMembers } from '../../../lib/queries/members'

export interface Mentionable {
  username: string
  label: string
}

// The people a comment can @mention: the space's members, the same set the
// backend resolves `@username` against when it sends the notification.
export function useMentionables(spaceId: number | undefined): Mentionable[] {
  const members = useSpaceMembers(spaceId)
  return useMemo(
    () => (members.data ?? []).map((m) => ({ username: m.username, label: m.username })),
    [members.data],
  )
}
