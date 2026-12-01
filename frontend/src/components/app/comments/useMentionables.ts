import { useMemo } from 'react'
import { useSpaceMembers } from '../../../lib/queries/members'

export interface Mentionable {
  username: string
}

// The people a comment can @mention: the space's editors and owners, the same
// set the backend notifies (viewers can't read comments).
export function useMentionables(spaceId: number | undefined): Mentionable[] {
  const members = useSpaceMembers(spaceId)
  return useMemo(
    () => (members.data ?? []).filter((m) => m.role !== 'viewer').map((m) => ({ username: m.username })),
    [members.data],
  )
}
