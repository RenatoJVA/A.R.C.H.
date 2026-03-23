import { useState } from 'react'
import { deleteJob, getResultsUrl } from '../../shared/api'
import type { DockingJob } from '../../shared/types'
import { JobLogs } from './JobLogs'

const STATUS_STYLES: Record<string, string> = {
  pending:   'bg-slate-500/5 text-slate-500 border-slate-500/10',
  running:   'bg-nova-accent/5 text-nova-accent border-nova-accent/20',
  completed: 'bg-nova-success/5 text-nova-success border-nova-success/20',
  failed:    'bg-nova-error/5 text-nova-error border-nova-error/20',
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
      className="rounded border border-nova-border bg-nova-card hover:border-nova-muted/30 transition-all duration-200 overflow-hidden animate-fade-in"
    >
      {/* ── progress line ───────────────── */}
      {job.status === 'running' && (
        <div className="h-0.5 gradient-bar w-full" />
      )}

      <div className="p-4 flex flex-col gap-4">
        {/* ── header ───────────────────────────── */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold text-nova-primary/90">
                #{job.id}
              </span>
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider ${badgeClass}`}>
                {job.status}
              </span>
            </div>
            <p className="text-[10px] text-nova-muted font-mono">
              {new Date(job.created_at).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}
              {job.status !== 'pending' && ` · ${elapsed(job)}`}
            </p>
          </div>

          <div className="flex gap-2 shrink-0">
            {job.status === 'completed' && (
              <a
                id={`btn-download-${job.id}`}
                href={getResultsUrl(job.id)}
                download
                className="px-2.5 py-1.5 rounded text-[10px] font-bold bg-nova-success/10 text-nova-success border border-nova-success/20 hover:bg-nova-success/20 transition-colors uppercase tracking-tight"
              >
                Descargar
              </a>
            )}
            <button
              id={`btn-toggle-logs-${job.id}`}
              onClick={() => setExpanded((e) => !e)}
              className="px-2.5 py-1.5 rounded text-[10px] font-bold bg-nova-surface text-nova-muted border border-nova-border/50 hover:text-nova-primary transition-colors uppercase tracking-tight"
            >
              {expanded ? 'Cerrar' : 'Logs'}
            </button>
            <button
              id={`btn-delete-${job.id}`}
              onClick={handleDelete}
              disabled={deleting}
              className="px-2.5 py-1.5 rounded text-[10px] font-bold bg-nova-surface text-nova-error/60 border border-nova-error/10 hover:bg-nova-error/10 hover:text-nova-error transition-colors disabled:opacity-40 uppercase tracking-tight"
            >
              Borrar
            </button>
          </div>
        </div>

        {/* ── meta ─────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-1 border-y border-nova-border/30">
          {[
            { label: 'Proteína', value: job.proteins[0] || '—' },
            { label: 'Ligandos', value: job.ligands_file || '—' },
            { label: 'Corridas', value: job.params.times },
            { label: 'Exhaust.',  value: job.params.exhaustiveness },
          ].map(({ label, value }) => (
            <div key={label} className="flex flex-col">
              <span className="text-[9px] text-nova-muted uppercase tracking-wider font-bold mb-0.5">{label}</span>
              <span className="text-[11px] font-medium text-nova-primary/80 truncate">{String(value)}</span>
            </div>
          ))}
        </div>

        {/* ── error ────────────────────────────── */}
        {job.error && (
          <div className="rounded border border-nova-error/10 bg-nova-error/5 px-3 py-2 text-[10px] text-nova-error font-medium">
            {job.error}
          </div>
        )}

        {/* ── logs (collapsible) ───────────────── */}
        {expanded && (
          <div className="animate-fade-in pt-2">
            <JobLogs jobId={job.id} status={job.status} />
          </div>
        )}
      </div>
    </article>
  )
}
