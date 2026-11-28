export const COPY_LABEL = 'Copy'
export const COPIED_LABEL = 'Copied'
export const COPIED_RESET_MS = 1100

export function copyCode(text: string): void {
  void navigator.clipboard?.writeText(text).catch(() => {})
}
