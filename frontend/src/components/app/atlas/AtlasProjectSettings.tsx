import { useState } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { ArrowLeft, FolderGit2, Loader2 } from 'lucide-react'
import { Button } from '../../ui/button'
import { Card, CardBody, CardHeader, CardTitle } from '../../ui/card'
import { Input } from '../../ui/input'
import { Select } from '../../ui/select'
import { Checkbox } from '../../ui/checkbox'
import { ApiError } from '../../../lib/api'
import { EmptyState } from '../../ui/empty-state'
import { AtlasBudgetNotice } from './AtlasBudgetNotice'
import { useAtlasBudget } from '../../../lib/queries/atlas'
import { useSpaces } from '../../../lib/queries/spaces'
import { usePages } from '../../../lib/queries/pages'
import {
  type AtlasCadence,
  type AtlasProject,
  useAtlasProject,
  useTransferProject,
  useDeleteProject,
  usePatchProject,
} from '../../../lib/queries/atlas'
import { Field, FieldBlock } from './NewProjectDialog'
import { SpacePicker, type SpaceChoice } from './SpacePicker'
import { useAtlasOwnerOptions } from './atlas-lib'

const CADENCES: { value: AtlasCadence; label: string }[] = [
  { value: '', label: 'Manual — I run it' },
  { value: 'hourly', label: 'Automatic · hourly' },
  { value: 'daily', label: 'Automatic · daily' },
  { value: 'weekly', label: 'Automatic · weekly' },
  { value: 'monthly', label: 'Automatic · monthly' },
]

export function AtlasProjectSettings() {
  const { projectId } = useParams({ from: '/_app/atlas/projects/$projectId/settings' })
  const navigate = useNavigate()
  const q = useAtlasProject(projectId)
  const project = q.data?.project
  // Hourly is 730 runs/month, which cannot fit ANY capped plan for any repo
  // (even a 2.5-minute run costs 1,825 min against the most generous 1,800 cap),
  // so the server refuses it. Hiding it here means the user never picks a value
  // that is guaranteed to be rejected — but a project already ON hourly (an
  // unlimited plan, or legacy data) keeps seeing its own setting.
  const budgetQ = useAtlasBudget()
  const ownerBudget = budgetQ.data?.budgets.find((b) =>
    b.projects.some((p) => p.id === Number(projectId)),
  )
  const hourlyAllowed = ownerBudget ? ownerBudget.cap_minutes == null : true

  const spacesQ = useSpaces()
  const patch = usePatchProject()
  const del = useDeleteProject()

  const [name, setName] = useState('')
  const [cadence, setCadence] = useState<AtlasCadence>('daily')
  const [output, setOutput] = useState<SpaceChoice>({})
  const [parentId, setParentId] = useState<number | undefined>(undefined)
  const [outDirty, setOutDirty] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [seeded, setSeeded] = useState(false)

  // Seed the form once the project loads.
  if (project && !seeded) {
    setName(project.name)
    setCadence(project.cadence)
    setOutput(project.output_space ? { space_id: project.output_space.id } : {})
    setParentId(project.output_parent_page_id)
    setSeeded(true)
  }

  const dirPagesQ = usePages({ spaceId: output.space_id, parentId: null })
  const dirPages = (dirPagesQ.data ?? []) as { id: number; title: string }[]

  if (q.isLoading) {
    return <Shell><p className="text-[length:var(--text-sm)] text-[var(--text-muted)]">Loading…</p></Shell>
  }
  if (!project) {
    return <Shell><EmptyState icon={FolderGit2} title="Project not found" description="It doesn't exist or you can't access it." /></Shell>
  }

  const backToProject = () => navigate({ to: '/atlas/projects/$projectId', params: { projectId: project.id } })

  async function save() {
    if (!project) return
    const out = !outDirty
      ? undefined
      : output.space_id != null
        ? { space_id: output.space_id, parent_page_id: parentId }
        : output.new_space_name
          ? { new_space_name: output.new_space_name }
          : undefined
    // Scheduled refresh is a paid capability; if the owner's plan lacks it, force
    // manual so we never persist an auto cadence the server will silently skip.
    const effCadence = project.scheduled_allowed ? cadence : ''
    await patch.mutateAsync({
      id: project.id,
      patch: { name: name.trim() || project.name, cadence: effCadence, auto_update: effCadence !== '', ...(out ? { output: out } : {}) },
    })
    backToProject()
  }

  async function remove() {
    if (!project) return
    await del.mutateAsync(project.id)
    navigate({ to: '/atlas' })
  }

  return (
    <Shell>
      <Link to="/atlas/projects/$projectId" params={{ projectId: project.id }} className="mb-[var(--space-2)] inline-flex items-center gap-[var(--space-1)] text-[length:var(--text-xs)] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="size-[var(--space-3)]" /> {project.name}
      </Link>
      <h1 className="text-[length:var(--text-2xl)] font-semibold text-[var(--text-primary)]">Project settings</h1>
      <p className="mt-[var(--space-1)] text-[length:var(--text-sm)] text-[var(--text-muted)]">
        {project.owner.kind === 'org' ? `${project.owner.name} · org` : 'Personal'}
      </p>

      <div className="mt-[var(--space-5)] flex flex-col gap-[var(--space-4)]">
        <Card>
          <CardHeader><CardTitle>General</CardTitle></CardHeader>
          <CardBody className="flex flex-col gap-[var(--space-4)]">
            <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
            {project.scheduled_allowed ? (
              <Field label="Refresh" hint="How often Atlas re-runs this project to keep its docs current.">
                <Select value={cadence} onChange={(e) => setCadence(e.target.value as AtlasCadence)}>
                  {CADENCES.filter((c) => c.value !== 'hourly' || hourlyAllowed || cadence === 'hourly').map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </Select>
                {/* Right under the control that causes it: the cost of a cadence
                    is invisible from the label, and this is the moment to say so. */}
                <div className="mt-[var(--space-2)]"><AtlasBudgetNotice projectId={project.id} /></div>
              </Field>
            ) : (
              <Field label="Refresh" hint="Run this project manually any time from its page. Scheduled auto-refresh is available on paid plans.">
                <Select value="" disabled>
                  <option value="">Manual — I run it</option>
                </Select>
                <a href="/settings?tab=billing" className="mt-[var(--space-1)] inline-block text-[length:var(--text-xs)] font-medium text-[var(--accent)] hover:underline">
                  Upgrade for scheduled refresh →
                </a>
              </Field>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader><CardTitle>Output</CardTitle></CardHeader>
          <CardBody className="flex flex-col gap-[var(--space-4)]">
            <FieldBlock label="Space" hint="Where the docs land. Pick an existing space or type a name to create one on the next run.">
              <SpacePicker
                spaces={(spacesQ.data ?? []).map((s) => ({ id: s.id, name: s.name }))}
                value={output}
                onChange={(v) => { setOutput(v); setParentId(undefined); setOutDirty(true) }}
              />
            </FieldBlock>
            {output.space_id != null && (
              <Field label="Top-dir" hint="Optional folder inside the space; each source publishes under its own folder beneath it.">
                <Select value={parentId != null ? String(parentId) : ''} onChange={(e) => { setParentId(e.target.value ? Number(e.target.value) : undefined); setOutDirty(true) }}>
                  <option value="">Space root</option>
                  {dirPages.map((p) => <option key={p.id} value={p.id}>Under “{p.title}”</option>)}
                </Select>
              </Field>
            )}
          </CardBody>
        </Card>

        <OwnerCard project={project} />

        <Card>
          <CardHeader><CardTitle>Danger zone</CardTitle></CardHeader>
          <CardBody>
            {confirmDel ? (
              <div className="flex flex-wrap items-center justify-between gap-[var(--space-3)]">
                <span className="text-[length:var(--text-sm)] text-[var(--text-muted)]">Delete this project? Its output space and generated docs are kept.</span>
                <div className="flex gap-[var(--space-2)]">
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDel(false)}>Cancel</Button>
                  <Button variant="danger" size="sm" disabled={del.isPending} onClick={remove}>
                    {del.isPending && <Loader2 className="size-[var(--space-4)] motion-safe:animate-spin" />}Delete project
                  </Button>
                </div>
              </div>
            ) : (
              <button type="button" className="text-[length:var(--text-sm)] font-medium text-[var(--accent-negative-fg)] hover:underline" onClick={() => setConfirmDel(true)}>
                Delete project…
              </button>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="mt-[var(--space-5)] flex justify-end gap-[var(--space-2)]">
        <Button variant="ghost" onClick={backToProject}>Cancel</Button>
        <Button variant="primary" disabled={patch.isPending} onClick={save}>
          {patch.isPending && <Loader2 className="size-[var(--space-4)] motion-safe:animate-spin" />}Save changes
        </Button>
      </div>
    </Shell>
  )
}

function OwnerCard({ project }: { project: AtlasProject }) {
  const owners = useAtlasOwnerOptions().filter(
    (o) => !(o.kind === project.owner.kind && o.id === project.owner.id),
  )
  const transfer = useTransferProject()
  const [target, setTarget] = useState('')
  const [moveSpace, setMoveSpace] = useState(true)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (owners.length === 0) return null
  const to = owners.find((o) => `${o.kind}:${o.id}` === target)

  async function run() {
    if (!to) return
    setError(null)
    try {
      await transfer.mutateAsync({
        id: project.id,
        org_id: to.kind === 'org' ? to.id : null,
        move_output_space: moveSpace && project.output_space != null,
      })
      setConfirm(false)
      setTarget('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to transfer.')
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle>Owner</CardTitle></CardHeader>
      <CardBody className="flex flex-col gap-[var(--space-3)]">
        <Field label="Transfer to" hint="Sources, credentials, runs and generated pages stay as they are; the next run keeps updating the same pages.">
          <Select value={target} onChange={(e) => { setTarget(e.target.value); setConfirm(false); setError(null) }}>
            <option value="">Choose an owner…</option>
            {owners.map((o) => (
              <option key={`${o.kind}:${o.id}`} value={`${o.kind}:${o.id}`}>
                {o.kind === 'user' ? `${o.name} (personal)` : `${o.name} (org)`}
              </option>
            ))}
          </Select>
        </Field>
        {project.output_space && (
          <label className="flex items-center gap-[var(--space-2)] text-[length:var(--text-sm)] text-[var(--text-primary)]">
            <Checkbox checked={moveSpace} onCheckedChange={(v) => setMoveSpace(v === true)} aria-label="Also transfer the output space" />
            Also transfer the output space “{project.output_space.name}”
          </label>
        )}
        {error && <p role="alert" className="m-0 text-[length:var(--text-xs)] text-[var(--danger)]">{error}</p>}
        {confirm && to ? (
          <div className="flex flex-wrap items-center justify-between gap-[var(--space-3)]">
            <span className="text-[length:var(--text-sm)] text-[var(--text-muted)]">
              Transfer this project to {to.kind === 'user' ? 'your personal account' : to.name}?
            </span>
            <div className="flex gap-[var(--space-2)]">
              <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>Cancel</Button>
              <Button variant="primary" size="sm" disabled={transfer.isPending} onClick={run}>
                {transfer.isPending && <Loader2 className="size-[var(--space-4)] motion-safe:animate-spin" />}Transfer
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <Button variant="secondary" size="sm" disabled={!to} onClick={() => setConfirm(true)}>Transfer…</Button>
          </div>
        )}
      </CardBody>
    </Card>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-[48rem] px-[var(--space-5)] py-[var(--space-5)]">{children}</div>
}
