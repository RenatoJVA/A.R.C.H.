import { useEffect, useRef, useState } from 'react'
import { createLogStream } from '../../shared/api'

interface JobLogsProps {
  jobId: string
  status: string
}

function classifyLine(line: string): string {
  if (line.includes('✓') || line.includes('Completado') || line.includes('exitosamente'))
    return 'log-success'
  if (line.includes('✗') || line.includes('falló') || line.includes('Error') || line.includes('[NOVA] ✗'))
    return 'log-error'
  if (line.includes('⚠')) return 'log-warning'
  if (line.includes('[CMD]')) return 'log-cmd'
  if (line.includes('═') || line.includes('PASO') || line.includes('[NOVA]')) return 'log-info'
  return 'text-slate-400'
}

export function JobLogs({ jobId, status }: JobLogsProps) {
  const [lines, setLines] = useState<string[]>([])
  const [connected, setConnected] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const sourceRef = useRef<EventSource | null>(null)

  useEffect(() => {
    // Clean up previous stream
    if (sourceRef.current) {
      sourceRef.current.close()
      sourceRef.current = null
    }

    setLines([])
    setConnected(false)

    const es = createLogStream(jobId)
    sourceRef.current = es

    es.onopen = () => setConnected(true)

    es.onmessage = (evt) => {
      const raw = evt.data as string
      if (raw === '[DONE]') {
        es.close()
        setConnected(false)
        return
      }
      try {
        const text = JSON.parse(raw) as string
        setLines((prev) => [...prev, text])
      } catch {
        setLines((prev) => [...prev, raw])
      }
    }

    es.onerror = () => {
      setConnected(false)
      es.close()
    }

    return () => {
      es.close()
    }
  }, [jobId])

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [lines])

  const isLive = status === 'running' && connected

  return (
    <div className="flex flex-col gap-2">
      {/* header */}
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold text-nova-muted uppercase tracking-widest">
          Terminal
        </span>
        {isLive && (
          <span className="flex items-center gap-1 text-xs text-nova-success">
            <span className="w-1.5 h-1.5 rounded-full bg-nova-success animate-pulse inline-block" />
            live
          </span>
        )}
        <span className="ml-auto text-xs text-nova-dim font-mono">{lines.length} líneas</span>
      </div>

      {/* terminal */}
      <div
        id={`logs-${jobId}`}
        className="rounded-xl border border-nova-border bg-[#030507] font-mono text-xs leading-relaxed p-4 h-72 overflow-y-auto"
      >
        {lines.length === 0 ? (
          <p className="text-nova-dim">Esperando salida…</p>
        ) : (
          lines.map((line, i) => (
            <div key={i} className={classifyLine(line)}>
              {line}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
