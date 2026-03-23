import type { DockingJob } from '../../shared/types'
import { JobCard } from './JobCard'

interface JobListProps {
  jobs: DockingJob[]
  loading: boolean
  error: string | null
  onDeleted: (id: string) => void
}

export function JobList({ jobs, loading, error, onDeleted }: JobListProps) {
  if (loading && jobs.length === 0) {
    return (
      <div className="flex items-center justify-center py-16 text-nova-muted gap-3 text-xs font-mono">
        <span className="w-4 h-4 border border-nova-accent/30 border-t-nova-accent rounded-full animate-spin" />
        Sincronizando con backend...
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded border border-nova-error/20 bg-nova-error/5 px-4 py-3 text-nova-error text-[11px] font-medium">
        {error}
      </div>
    )
  }

  if (jobs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-nova-muted">
        <p className="text-xs font-medium uppercase tracking-[0.15em] opacity-40">Sin actividad reciente</p>
        <p className="text-[11px] opacity-60">Configura y lanza un nuevo job para comenzar.</p>
      </div>
    )
  }

  const running   = jobs.filter((j) => j.status === 'running')
  const pending   = jobs.filter((j) => j.status === 'pending')
  const completed = jobs.filter((j) => j.status === 'completed')
  const failed    = jobs.filter((j) => j.status === 'failed')

  const ordered = [...running, ...pending, ...completed, ...failed]

  return (
    <div id="job-list" className="flex flex-col gap-4">
      {/* summary chips */}
      <div className="flex flex-wrap gap-2 pb-2">
        {[
          { label: 'en curso',    count: running.length,   color: 'text-nova-accent'   },
          { label: 'completados', count: completed.length, color: 'text-nova-success'  },
          { label: 'fallidos',    count: failed.length,    color: 'text-nova-error'    },
          { label: 'en cola',     count: pending.length,   color: 'text-nova-muted'    },
        ].filter((c) => c.count > 0).map(({ label, count, color }) => (
          <span
            key={label}
            className={`text-[9px] font-bold px-2 py-0.5 rounded border border-nova-border/50 bg-nova-surface uppercase tracking-wider ${color}`}
          >
            {count} {label}
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        {ordered.map((job) => (
          <JobCard key={job.id} job={job} onDeleted={onDeleted} />
        ))}
      </div>
    </div>
  )
}
