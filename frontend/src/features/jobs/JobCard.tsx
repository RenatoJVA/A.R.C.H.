import { useState } from 'react'
import { deleteJob, getResultsUrl } from '../../shared/api'
import type { DockingJob } from '../../shared/types'
import { JobLogs } from './JobLogs'

const STATUS_STYLES: Record<string, string> = {
  pending:   'bg-slate-500/10 text-slate-400 border-slate-500/25',
  running:   'bg-nova-accent/10 text-nova-accent border-nova-accent/30 animate-pulse-glow',
  completed: 'bg-nova-success/10 text-nova-success border-nova-success/30',
  failed:    'bg-nova-error/10 text-nova-error border-nova-error/30',
}

const STATUS_ICONS: Record<string, string> = {
  pending:   '⏳',
  running:   '⚙',
  completed: '✓',
  failed:    '✗',
}

function elapsed(job: DockingJob): string {
  const start = job.started_at ? new Date(job.started_at).getTime() : null
  const end   = job.finished_at ? new Date(job.finished_at).getTime() : Date.now()
  if (!start) return '—'
  const s = Math.round((end - start) / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return `${m}m ${s % 60}s`
}

interface JobCardProps {
  job: DockingJob
  onDeleted: (id: string) => void
}

export function JobCard({ job, onDeleted }: JobCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    if (!confirm(`¿Eliminar job ${job.id}?`)) return
    setDeleting(true)
    try {
      await deleteJob(job.id)
      onDeleted(job.id)
    } catch {
      setDeleting(false)
    }
  }

  const badgeClass = STATUS_STYLES[job.status] ?? STATUS_STYLES.pending

  return (
    <article
      id={`job-card-${job.id}`}
      className="rounded-2xl border border-nova-border bg-nova-card hover:border-nova-accent/40 transition-all duration-300 overflow-hidden animate-fade-in"
    >
      {/* ── progress bar (running) ─────────────── */}
      {job.status === 'running' && (
        <div className="h-0.5 gradient-bar" />
      )}
      {job.status === 'completed' && (
        <div className="h-0.5 bg-nova-success" />
      )}
      {job.status === 'failed' && (
        <div className="h-0.5 bg-nova-error" />
      )}

      <div className="p-5 flex flex-col gap-4">
        {/* ── header ───────────────────────────── */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-nova-primary">
                #{job.id}
              </span>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold border ${badgeClass}`}>
                {STATUS_ICONS[job.status]} {job.status.toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-nova-muted">
              {new Date(job.created_at).toLocaleString('es-MX')}
              {job.status !== 'pending' && ` · ${elapsed(job)}`}
            </p>
          </div>

          <div className="flex gap-2 shrink-0">
            {job.status === 'completed' && (
              <a
                id={`btn-download-${job.id}`}
                href={getResultsUrl(job.id)}
                download
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-nova-success/10 text-nova-success border border-nova-success/25 hover:bg-nova-success/20 transition-colors"
              >
                ↓ Descargar
              </a>
            )}
            <button
              id={`btn-toggle-logs-${job.id}`}
              onClick={() => setExpanded((e) => !e)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-nova-accent/8 text-nova-accent border border-nova-accent/20 hover:bg-nova-accent/15 transition-colors"
            >
              {expanded ? '▲ Ocultar' : '▼ Logs'}
            </button>
            <button
              id={`btn-delete-${job.id}`}
              onClick={handleDelete}
              disabled={deleting}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-nova-error/8 text-nova-error border border-nova-error/20 hover:bg-nova-error/15 transition-colors disabled:opacity-40"
            >
              {deleting ? '…' : '🗑'}
            </button>
          </div>
        </div>

        {/* ── meta ─────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Proteínas', value: job.proteins.join(', ') || '—' },
            { label: 'Ligandos',  value: job.ligands_file || '—' },
            { label: 'Times',     value: job.params.times },
            { label: 'Exhaust.',  value: job.params.exhaustiveness },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-lg bg-nova-surface/60 px-3 py-2">
              <p className="text-xs text-nova-muted mb-0.5">{label}</p>
              <p className="text-xs font-semibold text-nova-primary font-mono truncate">{String(value)}</p>
            </div>
          ))}
        </div>

        {/* ── error ────────────────────────────── */}
        {job.error && (
          <div className="rounded-lg bg-nova-error/8 border border-nova-error/25 px-3 py-2 text-xs text-nova-error">
            ⚠ {job.error}
          </div>
        )}

        {/* ── logs (collapsible) ───────────────── */}
        {expanded && (
          <div className="animate-fade-in">
            <JobLogs jobId={job.id} status={job.status} />
          </div>
        )}
      </div>
    </article>
  )
}
