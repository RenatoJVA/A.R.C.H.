// ─── Domain types ─────────────────────────────────────────────────────────────

export type JobStatus = 'pending' | 'running' | 'completed' | 'failed'

export interface DockingJob {
  id: string
  status: JobStatus
  created_at: string
  started_at: string | null
  finished_at: string | null
  error: string | null
  pid: number | null
  params: DockingParams
  proteins: string[]
  ligands_file: string
  job_dir: string
  log_lines?: number
}

export interface DockingParams {
  times: number
  margin: number
  num_modes: number
  exhaustiveness: number
  energy_range: number
  cpu_per_job: number
  parallel_jobs: number
}

export interface SubmitJobPayload {
  proteins: File[]
  ligands: File
  params: DockingParams
}
