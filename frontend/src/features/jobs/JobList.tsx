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
      <div className="flex items-center justify-center py-16 text-nova-muted gap-3">
        <span className="w-5 h-5 border-2 border-nova-accent/30 border-t-nova-accent rounded-full animate-spin" />
        Conectando con el backend…
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-xl bg-nova-error/8 border border-nova-error/25 px-4 py-3 text-nova-error text-sm">
        ⚠ {error}
      </div>
    )
  }

  if (jobs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 text-nova-muted">
        <span className="text-5xl opacity-30">🧬</span>
        <p className="text-sm">No hay jobs todavía. ¡Lanza tu primer docking!</p>
      </div>
    )
  }

  const running   = jobs.filter((j) => j.status === 'running')
  const pending   = jobs.filter((j) => j.status === 'pending')
  const completed = jobs.filter((j) => j.status === 'completed')
  const failed    = jobs.filter((j) => j.status === 'failed')

  const ordered = [...running, ...pending, ...completed, ...failed]

  return (
    <div id="job-list" className="flex flex-col gap-3">
      {/* summary chips */}
      <div className="flex flex-wrap gap-2 pb-1">
        {[
          { label: 'En curso',    count: running.length,   color: 'text-nova-accent'   },
          { label: 'Completados', count: completed.length, color: 'text-nova-success'  },
          { label: 'Fallidos',    count: failed.length,    color: 'text-nova-error'    },
          { label: 'Pendientes',  count: pending.length,   color: 'text-nova-muted'    },
        ].filter((c) => c.count > 0).map(({ label, count, color }) => (
          <span
            key={label}
            className={`text-xs font-semibold px-2.5 py-1 rounded-full bg-nova-surface border border-nova-border ${color}`}
          >
            {count} {label}
          </span>
        ))}
      </div>

      {ordered.map((job) => (
        <JobCard key={job.id} job={job} onDeleted={onDeleted} />
      ))}
    </div>
  )
}
