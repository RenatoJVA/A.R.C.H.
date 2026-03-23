import { useState } from 'react'
import { submitJob } from '../../shared/api'
import type { DockingJob, DockingParams } from '../../shared/types'
import { DropZone } from './DropZone'

const DEFAULTS: DockingParams = {
  times:          1,
  margin:         1.0,
  num_modes:      9,
  exhaustiveness: 8,
  energy_range:   3.0,
  cpu_per_job:    4,
  parallel_jobs:  1,
}

interface ParamRowProps {
  id: string
  label: string
  description: string
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
}

function ParamRow({ id, label, description, value, min, max, step, onChange }: ParamRowProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between items-baseline">
        <label htmlFor={id} className="text-xs font-semibold text-nova-primary">
          {label}
        </label>
        <span className="font-mono text-xs text-nova-accent font-bold">{value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 rounded-full appearance-none cursor-pointer
                   bg-nova-dim
                   [&::-webkit-slider-thumb]:appearance-none
                   [&::-webkit-slider-thumb]:w-4
                   [&::-webkit-slider-thumb]:h-4
                   [&::-webkit-slider-thumb]:rounded-full
                   [&::-webkit-slider-thumb]:bg-nova-accent
                   [&::-webkit-slider-thumb]:cursor-pointer
                   [&::-webkit-slider-thumb]:shadow-[0_0_8px_rgba(99,130,255,0.6)]"
      />
      <p className="text-xs text-nova-muted">{description}</p>
    </div>
  )
}

interface DockingFormProps {
  onJobCreated: (job: DockingJob) => void
}

export function DockingForm({ onJobCreated }: DockingFormProps) {
  const [proteins, setProteins] = useState<File[]>([])
  const [ligands, setLigands]   = useState<File[]>([])
  const [params, setParams]     = useState<DockingParams>(DEFAULTS)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)

  const set = <K extends keyof DockingParams>(key: K, val: number) =>
    setParams((p) => ({ ...p, [key]: val }))

  const canSubmit = proteins.length > 0 && ligands.length > 0 && !loading

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setLoading(true)
    setError(null)
    try {
      const job = await submitJob({ proteins, ligands: ligands[0], params })
      onJobCreated(job)
      setProteins([])
      setLigands([])
      setParams(DEFAULTS)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form
      id="docking-form"
      onSubmit={handleSubmit}
      className="flex flex-col gap-6 animate-fade-in"
    >
      {/* ── File uploads ───────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-bold text-nova-muted uppercase tracking-widest">
            Proteína(s)
          </h3>
          <DropZone
            id="drop-proteins"
            label="Arrastra archivos .pdb / .pdbqt"
            hint="Acepta múltiples proteínas · drag & drop o click"
            accept=".pdb,.pdbqt"
            multiple
            files={proteins}
            onFiles={setProteins}
            icon="🧬"
          />
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-bold text-nova-muted uppercase tracking-widest">
            Ligandos
          </h3>
          <DropZone
            id="drop-ligands"
            label="Arrastra ligands.sdf"
            hint="Un solo archivo .sdf multi-molécula"
            accept=".sdf"
            files={ligands}
            onFiles={setLigands}
            icon="💊"
          />
        </div>
      </div>

      {/* ── Parameters ─────────────────────────────────── */}
      <div className="rounded-2xl border border-nova-border bg-nova-surface/60 p-5 flex flex-col gap-5">
        <h3 className="text-xs font-bold text-nova-muted uppercase tracking-widest">
          Parámetros de Docking
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <ParamRow
            id="param-times"
            label="Repeticiones (times)"
            description="Nº de corridas de Vina por par"
            value={params.times}
            min={1} max={100} step={1}
            onChange={(v) => set('times', v)}
          />
          <ParamRow
            id="param-exhaustiveness"
            label="Exhaustiveness"
            description="Mayor = más preciso, más lento"
            value={params.exhaustiveness}
            min={2} max={32} step={1}
            onChange={(v) => set('exhaustiveness', v)}
          />
          <ParamRow
            id="param-num-modes"
            label="Num. Modos"
            description="Poses de salida por corrida"
            value={params.num_modes}
            min={1} max={30} step={1}
            onChange={(v) => set('num_modes', v)}
          />
          <ParamRow
            id="param-energy-range"
            label="Energy Range (kcal/mol)"
            description="Rango de energía para poses"
            value={params.energy_range}
            min={1} max={10} step={0.5}
            onChange={(v) => set('energy_range', v)}
          />
          <ParamRow
            id="param-margin"
            label="Margen (Å)"
            description="Margen extra del grid box"
            value={params.margin}
            min={0} max={5} step={0.5}
            onChange={(v) => set('margin', v)}
          />
          <ParamRow
            id="param-cpu-per-job"
            label="CPUs por job"
            description="Hilos por cálculo de Vina"
            value={params.cpu_per_job}
            min={1} max={32} step={1}
            onChange={(v) => set('cpu_per_job', v)}
          />
          <ParamRow
            id="param-parallel-jobs"
            label="Jobs paralelos"
            description="Pares proteína-ligando simultáneos"
            value={params.parallel_jobs}
            min={1} max={16} step={1}
            onChange={(v) => set('parallel_jobs', v)}
          />
        </div>
      </div>

      {/* ── Error ──────────────────────────────────────── */}
      {error && (
        <div className="rounded-xl bg-nova-error/10 border border-nova-error/30 px-4 py-3 text-nova-error text-sm">
          ⚠ {error}
        </div>
      )}

      {/* ── Submit ─────────────────────────────────────── */}
      <button
        id="btn-submit-job"
        type="submit"
        disabled={!canSubmit}
        className={[
          'w-full py-3.5 rounded-xl font-bold text-sm tracking-wide transition-all duration-300',
          'flex items-center justify-center gap-2',
          canSubmit
            ? 'bg-gradient-to-r from-nova-accent to-nova-accent-2 text-white shadow-[0_4px_20px_rgba(99,130,255,0.35)] hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(99,130,255,0.45)]'
            : 'bg-nova-surface text-nova-muted cursor-not-allowed border border-nova-border',
        ].join(' ')}
      >
        {loading ? (
          <>
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            Iniciando pipeline…
          </>
        ) : (
          <>⚡ Lanzar Docking</>
        )}
      </button>
    </form>
  )
}
