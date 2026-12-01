import { MessageSquare } from 'lucide-react'
import { Button } from '../../ui/button'
import { cn } from '../../../lib/utils'

export function CommentsToggle({
  openCount,
  margin,
  onClick,
}: {
  openCount: number | null
  margin: 'shown' | 'hidden' | null
  onClick: () => void
}) {
  const pressed = margin === 'shown'
  return (
    <Button
      type="button"
      variant={pressed ? 'secondary' : 'ghost'}
      size="sm"
      aria-label="Comments"
      aria-pressed={margin ? pressed : undefined}
      title={margin === 'shown' ? 'Hide comments' : margin === 'hidden' ? 'Show comments' : undefined}
      onClick={onClick}
      className={cn('h-[var(--space-8)] px-[var(--space-3)]', pressed && 'text-[var(--accent)]')}
    >
      <MessageSquare width={16} height={16} />
      <span>Comments</span>
      {openCount ? (
        <span className="tabular-nums text-[var(--text-muted)]">{openCount}</span>
      ) : null}
    </Button>
  )
}
