// ─── API client for NOVA Docking backend ─────────────────────────────────────

import type { DockingJob, SubmitJobPayload } from './types'

// En desarrollo, Vite hace proxy de /api → http://localhost:8000
// En producción (Electron), cargamos vía file://, por lo que necesitamos la URL completa.
const isProd = import.meta.env.PROD
const BASE = (import.meta.env.VITE_API_URL as string | undefined) 
             ?? (isProd ? 'http://localhost:8000' : '')

// ── helpers ───────────────────────────────────────────────────────────────────
async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(`[${res.status}] ${text}`)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

// ── endpoints ─────────────────────────────────────────────────────────────────
export async function fetchJobs(): Promise<DockingJob[]> {
  const res = await fetch(`${BASE}/api/jobs`)
  return handleResponse<DockingJob[]>(res)
}

export async function fetchJob(id: string): Promise<DockingJob> {
  const res = await fetch(`${BASE}/api/jobs/${id}`)
  return handleResponse<DockingJob>(res)
}

export async function submitJob(payload: SubmitJobPayload): Promise<DockingJob> {
  const form = new FormData()

  for (const protein of payload.proteins) {
    form.append('proteins', protein, protein.name)
  }
  form.append('ligands', payload.ligands, payload.ligands.name)

  const p = payload.params
  form.append('times',          String(p.times))
  form.append('margin',         String(p.margin))
  form.append('num_modes',      String(p.num_modes))
  form.append('exhaustiveness', String(p.exhaustiveness))
  form.append('energy_range',   String(p.energy_range))
  form.append('cpu_per_job',    String(p.cpu_per_job))
  form.append('parallel_jobs',  String(p.parallel_jobs))

  const res = await fetch(`${BASE}/api/jobs`, { method: 'POST', body: form })
  return handleResponse<DockingJob>(res)
}

export async function deleteJob(id: string): Promise<void> {
  const res = await fetch(`${BASE}/api/jobs/${id}`, { method: 'DELETE' })
  return handleResponse<void>(res)
}

export function getResultsUrl(id: string): string {
  return `${BASE}/api/jobs/${id}/results`
}

export function createLogStream(id: string): EventSource {
  return new EventSource(`${BASE}/api/jobs/${id}/logs`)
}
