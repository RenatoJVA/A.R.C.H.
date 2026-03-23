import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchJobs } from '../../shared/api'
import type { DockingJob } from '../../shared/types'

const POLL_MS = 3000

export function useJobs() {
  const [jobs, setJobs] = useState<DockingJob[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await fetchJobs()
      setJobs(data.sort((a, b) => b.created_at.localeCompare(a.created_at)))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando jobs')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    timerRef.current = setInterval(load, POLL_MS)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [load])

  const addJob = useCallback((job: DockingJob) => {
    setJobs((prev) => [job, ...prev])
  }, [])

  const removeJob = useCallback((id: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== id))
  }, [])

  return { jobs, loading, error, addJob, removeJob, refresh: load }
}
