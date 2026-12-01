import { useCallback, useState } from 'react'

export function useMarginFocus<D>() {
  const [activeThread, setActiveThread] = useState<number | null>(null)
  const [draft, setDraft] = useState<D | 'page' | null>(null)
  const activate = useCallback((id: number | null) => {
    setDraft(null)
    setActiveThread(id)
  }, [])
  const cancelDraft = useCallback(() => setDraft(null), [])
  const startPageComment = useCallback(() => {
    setActiveThread(null)
    setDraft('page')
  }, [])
  return { activeThread, setActiveThread, draft, setDraft, activate, cancelDraft, startPageComment }
}
