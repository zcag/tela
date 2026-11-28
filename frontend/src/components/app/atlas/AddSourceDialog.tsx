import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../ui/dialog'
import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { Select } from '../../ui/select'
import {
  type AtlasOwner,
  type AtlasSourceType,
  useAtlasCredentials,
  useCreateSource,
} from '../../../lib/queries/atlas'
import { useMe } from '../../../lib/queries/auth'
import { Field } from './NewProjectDialog'

// Per-type copy. A tracker source is a base URL plus a scope key (subpath):
// the Jira project key, or the Linear team key.
const SOURCE_FORM: Record<AtlasSourceType, { label: string; location: string; locationHint: string; key?: string; keyHint?: string }> = {
  git: { label: 'Git repo', location: 'Repository URL', locationHint: 'https://github.com/org/repo' },
  jira: { label: 'Jira project', location: 'Jira base URL', locationHint: 'https://org.atlassian.net', key: 'Project key', keyHint: 'PROJ' },
  linear: { label: 'Linear team', location: 'Workspace URL', locationHint: 'https://linear.app/acme', key: 'Team key', keyHint: 'ENG' },
}

// Derive a default source name from a git URL (last path segment).
function deriveName(loc: string): string {
  const cleaned = loc.trim().replace(/\.git$/, '').replace(/\/+$/, '')
  const seg = cleaned.split(/[/:]/).filter(Boolean).pop() ?? ''
  return seg
}

export function AddSourceDialog({
  open,
  onOpenChange,
  projectId,
  owner,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  projectId: number
  owner: AtlasOwner
}) {
  const create = useCreateSource(projectId)
  const credsQ = useAtlasCredentials()
  const meQ = useMe()
  const [type, setType] = useState<AtlasSourceType>('git')
  const [location, setLocation] = useState('')
  const [name, setName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)
  const [branch, setBranch] = useState('')
  const [subpath, setSubpath] = useState('')
  const [include, setInclude] = useState('')
  const [credId, setCredId] = useState<string>('')
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setType('git'); setLocation(''); setName(''); setNameTouched(false)
      setBranch(''); setSubpath(''); setInclude(''); setCredId(''); setErr(null)
    }
  }, [open])

  // Bindable credentials of the source's kind: the project owner's reusable creds
  // PLUS the current user's own personal creds (lent to this source without
  // entering the org pool — others can run but not see/reuse them). A personal
  // cred on an org project is flagged so the choice is explicit.
  const meId = meQ.data?.id
  const creds = useMemo(() => {
    return (credsQ.data?.credentials ?? [])
      .filter((c) => c.kind === type)
      .filter((c) => (c.owner_kind === owner.kind && c.owner_id === owner.id) || (c.owner_kind === 'user' && c.owner_id === meId))
      .map((c) => {
        const personal = c.owner_kind === 'user' && c.owner_id === meId
        const ownedByProject = c.owner_kind === owner.kind && c.owner_id === owner.id
        return { ...c, label: personal && !ownedByProject ? `${c.name} (personal — private to you)` : c.name }
      })
  }, [credsQ.data, owner, type, meId])
  const form = SOURCE_FORM[type]
  const effectiveName = nameTouched ? name : form.key ? subpath.trim().toUpperCase() : deriveName(location)
  const canSubmit = location.trim() !== '' && (!form.key || subpath.trim() !== '')

  async function submit() {
    if (!canSubmit) return
    setErr(null)
    try {
      await create.mutateAsync({
        type,
        location: location.trim(),
        name: effectiveName.trim() || undefined,
        branch: branch.trim() || undefined,
        subpath: subpath.trim() || undefined,
        include: type === 'linear' ? include.trim() || undefined : undefined,
        cred_id: credId ? Number(credId) : undefined,
      })
      onOpenChange(false)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not add the source.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add source</DialogTitle>
          <DialogDescription>
            Its docs land under a folder named after it, inside the project's output space.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-[var(--space-4)] py-[var(--space-2)]">
          <div className="grid grid-cols-[8rem_1fr] gap-[var(--space-3)]">
            <Field label="Type">
              <Select value={type} onChange={(e) => setType(e.target.value as AtlasSourceType)}>
                {(Object.keys(SOURCE_FORM) as AtlasSourceType[]).map((t) => (
                  <option key={t} value={t}>{SOURCE_FORM[t].label}</option>
                ))}
              </Select>
            </Field>
            <Field label={form.location}>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={form.locationHint} autoFocus />
            </Field>
          </div>

          {form.key && (
            <div className="grid grid-cols-2 gap-[var(--space-3)]">
              <Field label={form.key}>
                <Input value={subpath} onChange={(e) => setSubpath(e.target.value)} placeholder={form.keyHint} />
              </Field>
              {type === 'linear' && (
                <Field label="Projects" hint="Comma-separated project names; blank for the whole team.">
                  <Input value={include} onChange={(e) => setInclude(e.target.value)} placeholder="Auth revamp, Billing" />
                </Field>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-[var(--space-3)]">
            <Field label="Name" hint="Folder name in the space.">
              <Input value={effectiveName} onChange={(e) => { setNameTouched(true); setName(e.target.value) }} placeholder="repo" />
            </Field>
            {type === 'git' && (
              <Field label="Branch" hint="Default branch if blank.">
                <Input value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="main" />
              </Field>
            )}
          </div>

          {type === 'git' && (
            <Field label="Subpath" hint="Restrict to a directory (optional).">
              <Input value={subpath} onChange={(e) => setSubpath(e.target.value)} placeholder="packages/core" />
            </Field>
          )}

          <Field label="Credential" hint={creds.length === 0 ? (type === 'git' ? 'None needed for public repos. Add one under Credentials for private sources.' : 'Required: add one under Credentials first.') : 'Reused across sources with the same owner.'}>
            <Select value={credId} onChange={(e) => setCredId(e.target.value)} disabled={creds.length === 0}>
              <option value="">{type === 'git' ? 'Public — no credential' : 'None'}</option>
              {creds.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
          </Field>

          {err && <p className="text-[length:var(--text-sm)] text-[var(--accent-negative-fg)]">{err}</p>}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!canSubmit || create.isPending} onClick={submit}>
            {create.isPending && <Loader2 className="size-[var(--space-4)] motion-safe:animate-spin" />}Add source
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
