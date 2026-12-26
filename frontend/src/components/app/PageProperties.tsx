import { Braces } from 'lucide-react'
import { Button } from '../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'

function isNested(v: unknown): boolean {
  return Array.isArray(v) ? v.some((x) => typeof x === 'object' && x !== null) : typeof v === 'object' && v !== null
}

// Scalars and lists of scalars read as text; anything deeper as indented JSON.
function PropValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) return '-'
  if (isNested(value)) {
    return (
      <pre className="m-0 whitespace-pre-wrap break-words font-[family-name:var(--font-mono)]">
        {JSON.stringify(value, null, 2)}
      </pre>
    )
  }
  return Array.isArray(value) ? value.join(', ') : String(value)
}

export interface PagePropertiesProps {
  /** The page's free-form props bag (frontmatter). Absent/empty → renders nothing. */
  props?: Record<string, unknown> | null
}

/**
 * PageProperties — read-only frontmatter properties, surfaced as a single quiet
 * header icon that opens the key/value list in a popover. Renders nothing when a
 * page has no properties, so it never adds chrome to a page without metadata.
 * (Reuses the owned DropdownMenu primitive as the popover.) They are edited in
 * the page's Markdown view, as the block at the top.
 */
export function PageProperties({ props }: PagePropertiesProps) {
  const entries = props ? Object.entries(props) : []
  if (entries.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Page properties"
          title="Properties"
          className="h-[var(--space-8)] w-[var(--space-8)] p-0"
        >
          <Braces width={16} height={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-[16rem] max-w-[22rem] overflow-y-auto p-[var(--space-3)]"
      >
        <dl className="m-0 grid grid-cols-[minmax(0,8rem)_1fr] gap-x-[var(--space-3)] gap-y-[var(--space-1)]">
          {entries.map(([key, value]) => (
            <div key={key} className="contents">
              <dt className="truncate text-[length:var(--text-xs)] text-[var(--text-muted)] font-[family-name:var(--font-mono)]">
                {key}
              </dt>
              <dd className="m-0 min-w-0 break-words text-[length:var(--text-xs)] text-[var(--text-primary)] font-[family-name:var(--font-sans)]">
                <PropValue value={value} />
              </dd>
            </div>
          ))}
        </dl>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
