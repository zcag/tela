import { useEffect, useState, type RefObject } from 'react'

// Reading column (46rem) + gap + margin (17rem) + gutters: fits a 1366px laptop
// with the sidebar open. Below this the
// margin would squeeze the text, so comments fall back to the side sheet.
const MIN_WIDTH_REM = 46 + 1.5 + 17 + 1.5

// True when the scroller is wide enough for a comment margin beside the text
// and the pointer is fine: on touch, threads open in the sheet instead.
export function useMarginFits(ref: RefObject<HTMLElement | null>): boolean {
  const [fits, setFits] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const coarse = window.matchMedia('(pointer: coarse)')
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    const check = () => setFits(!coarse.matches && el.clientWidth >= MIN_WIDTH_REM * rem)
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
