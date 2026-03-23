import React, { useCallback, useRef, useState } from 'react'

interface DropZoneProps {
  id: string
  label: string
  hint: string
  accept: string
  multiple?: boolean
  files: File[]
  onFiles: (files: File[]) => void
  icon: React.ReactNode
}

export function DropZone({
  id, label, hint, accept, multiple = false, files, onFiles, icon,
}: DropZoneProps) {
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const merge = useCallback(
    (incoming: File[]) => {
      if (!multiple) return onFiles(incoming.slice(0, 1))
      onFiles([...files, ...incoming])
    },
    [files, multiple, onFiles],
  )

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      merge(Array.from(e.dataTransfer.files))
    },
    [merge],
  )

  const onChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      merge(Array.from(e.target.files ?? []))
      e.target.value = ''
    },
    [merge],
  )

  const remove = useCallback(
    (idx: number) => onFiles(files.filter((_, i) => i !== idx)),
    [files, onFiles],
  )

  const hasFiles = files.length > 0

  return (
    <div className="flex flex-col gap-2">
      {/* ── drop area ───────────────────────────── */}
      <div
        id={id}
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={[
          'relative flex flex-col items-center justify-center gap-3 min-h-40 rounded-2xl',
          'border-2 border-dashed cursor-pointer select-none transition-all duration-300',
          dragOver
            ? 'drop-zone-active border-nova-accent'
            : hasFiles
              ? 'border-nova-accent/40 bg-nova-accent/5'
              : 'border-nova-border hover:border-nova-accent/50 hover:bg-nova-accent/5',
        ].join(' ')}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="hidden"
          onChange={onChange}
        />

        {/* icon bubble */}
        <div className={[
          'w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-300',
          dragOver ? 'bg-nova-accent/25 scale-110' : 'bg-nova-accent/10',
        ].join(' ')}>
          <span className="text-nova-accent text-2xl">{icon}</span>
        </div>

        <div className="text-center px-4">
          <p className="text-sm font-semibold text-nova-primary">
            {hasFiles ? `${files.length} archivo${files.length > 1 ? 's' : ''} cargado${files.length > 1 ? 's' : ''}` : label}
          </p>
          <p className="text-xs text-nova-muted mt-1">
            {dragOver ? '¡Suelta aquí!' : hint}
          </p>
        </div>

        {/* drag-over shimmer */}
        {dragOver && (
          <div className="absolute inset-0 rounded-2xl pointer-events-none border-2 border-nova-accent animate-pulse-glow" />
        )}
      </div>

      {/* ── file list ───────────────────────────── */}
      {hasFiles && (
        <ul className="flex flex-col gap-1">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              className="flex items-center justify-between rounded-lg px-3 py-2 bg-nova-accent/5 border border-nova-accent/15"
            >
              <span className="font-mono text-xs text-nova-accent truncate max-w-[85%]">
                📄 {f.name}
              </span>
              <button
                id={`remove-${id}-${i}`}
                onClick={(e) => { e.stopPropagation(); remove(i) }}
                className="ml-2 text-nova-muted hover:text-nova-error transition-colors text-xs"
                aria-label={`Eliminar ${f.name}`}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
