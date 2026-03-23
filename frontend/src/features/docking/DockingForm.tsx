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
        <label htmlFor={id} className="text-[10px] font-bold text-nova-muted uppercase tracking-wider">
          {label}
        </label>
        <span className="font-mono text-xs text-nova-accent font-medium">{value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1 rounded-full appearance-none cursor-pointer
                   bg-nova-dim/40
                   [&::-webkit-slider-thumb]:appearance-none
                   [&::-webkit-slider-thumb]:w-3
                   [&::-webkit-slider-thumb]:h-3
                   [&::-webkit-slider-thumb]:rounded-full
                   [&::-webkit-slider-thumb]:bg-nova-accent
                   [&::-webkit-slider-thumb]:cursor-pointer
                   hover:[&::-webkit-slider-thumb]:scale-110
                   transition-all"
      />
      <p className="text-[11px] text-nova-muted/70 leading-tight">{description}</p>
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
      className="flex flex-col gap-8 animate-fade-in"
    >
      {/* ── File uploads ───────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="flex flex-col gap-3">
          <h3 className="text-[10px] font-bold text-nova-muted uppercase tracking-[0.2em]">
            Proteína(s)
          </h3>
          <DropZone
            id="drop-proteins"
            label="Seleccionar archivos .pdb / .pdbqt"
            hint="Formatos soportados: PDB, PDBQT"
            accept=".pdb,.pdbqt"
            multiple
            files={proteins}
            onFiles={setProteins}
          />
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="text-[10px] font-bold text-nova-muted uppercase tracking-[0.2em]">
            Ligandos
          </h3>
          <DropZone
            id="drop-ligands"
            label="Seleccionar ligands.sdf"
            hint="Archivo multi-molécula .sdf"
            accept=".sdf"
            files={ligands}
            onFiles={setLigands}
          />
        </div>
      </div>

      {/* ── Parameters ─────────────────────────────────── */}
      <div className="border-t border-nova-border/50 pt-6 flex flex-col gap-6">
        <h3 className="text-[10px] font-bold text-nova-muted uppercase tracking-[0.2em]">
          Configuración avanzada
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
          <ParamRow
            id="param-times"
            label="Corridas"
            description="Nº de ejecuciones de Vina por par"
            value={params.times}
            min={1} max={100} step={1}
            onChange={(v) => set('times', v)}
          />
          <ParamRow
            id="param-exhaustiveness"
            label="Exhaustividad"
            description="Precisión del algoritmo de búsqueda"
            value={params.exhaustiveness}
            min={2} max={32} step={1}
            onChange={(v) => set('exhaustiveness', v)}
          />
          <ParamRow
            id="param-num-modes"
            label="Modos"
            description="Número de poses resultantes"
            value={params.num_modes}
            min={1} max={30} step={1}
            onChange={(v) => set('num_modes', v)}
          />
          <ParamRow
            id="param-energy-range"
            label="Rango de Energía"
            description="Límite en kcal/mol para poses"
            value={params.energy_range}
            min={1} max={10} step={0.5}
            onChange={(v) => set('energy_range', v)}
          />
          <ParamRow
            id="param-margin"
            label="Margen (Å)"
            description="Espacio extra en el grid de docking"
            value={params.margin}
            min={0} max={5} step={0.5}
            onChange={(v) => set('margin', v)}
          />
          <ParamRow
            id="param-cpu-per-job"
            label="Hilos CPU"
            description="Hilos asignados a cada cálculo"
            value={params.cpu_per_job}
            min={1} max={32} step={1}
            onChange={(v) => set('cpu_per_job', v)}
          />
          <ParamRow
            id="param-parallel-jobs"
            label="Jobs Paralelos"
            description="Número de cálculos simultáneos"
            value={params.parallel_jobs}
            min={1} max={16} step={1}
            onChange={(v) => set('parallel_jobs', v)}
          />
        </div>
      </div>

      {/* ── Error ──────────────────────────────────────── */}
      {error && (
        <div className="rounded border border-nova-error/20 bg-nova-error/5 px-4 py-3 text-nova-error text-[11px] font-medium">
          {error}
        </div>
      )}

      {/* ── Submit ─────────────────────────────────────── */}
      <div className="flex justify-end pt-2">
        <button
          id="btn-submit-job"
          type="submit"
          disabled={!canSubmit}
          className={[
            'min-w-[180px] h-10 rounded text-xs font-semibold tracking-wide transition-all duration-200',
            'flex items-center justify-center gap-2',
            canSubmit
              ? 'bg-nova-accent text-white hover:bg-nova-accent-2 shadow-sm'
              : 'bg-nova-surface text-nova-muted border border-nova-border/50 cursor-not-allowed',
          ].join(' ')}
        >
          {loading ? (
            <>
              <span className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
              Procesando...
            </>
          ) : (
            'Lanzar Docking'
          )}
        </button>
      </div>
    </form>
  )
}
