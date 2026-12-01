import { useCallback, useState } from 'react'

const KEY = 'tela.comments.marginHidden'

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function useMarginHidden(): [boolean, (next: boolean | ((was: boolean) => boolean)) => void] {
  const [hidden, setHidden] = useState(read)
  const set = useCallback((next: boolean | ((was: boolean) => boolean)) => {
    setHidden((was) => {
      const v = typeof next === 'function' ? next(was) : next
      try {
        localStorage.setItem(KEY, v ? '1' : '0')
      } catch {
        // Private mode: the choice lasts for this page only.
      }
      return v
    })
  }, [])
  return [hidden, set]
}
