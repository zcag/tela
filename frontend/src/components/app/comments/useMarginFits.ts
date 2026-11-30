import { useLayoutEffect, useState, type RefObject } from 'react'

// Reading column (46rem) + gap + margin (17rem) + gutters: fits a 1366px laptop
// with the sidebar open. Below this the
// margin would squeeze the text, so comments fall back to the side sheet.
const MIN_WIDTH_REM = 46 + 1.5 + 17 + 1.5
// Once shown, the margin stays until the width drops this much further, so a
// scrollbar appearing (it narrows the scroller) can't flip it on and off.
const HYSTERESIS_REM = 1.5

// True when the scroller is wide enough for a comment margin beside the text
// and the pointer is fine: on touch, threads open in the sheet instead.
export function useMarginFits(ref: RefObject<HTMLElement | null>): boolean {
  const [fits, setFits] = useState(false)
  // Measured before paint, so a wide window opens with the margin instead of
  // first painting the full-width column and then narrowing it.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const coarse = window.matchMedia('(pointer: coarse)')
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    const check = () =>
      setFits((was) => {
        if (coarse.matches) return false
        const need = (was ? MIN_WIDTH_REM - HYSTERESIS_REM : MIN_WIDTH_REM) * rem
        return el.clientWidth >= need
      })
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    coarse.addEventListener('change', check)
    return () => {
      ro.disconnect()
      coarse.removeEventListener('change', check)
    }
  }, [ref])
  return fits
}
