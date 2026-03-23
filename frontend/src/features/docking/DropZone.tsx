import React, { useCallback, useRef, useState } from 'react'

interface DropZoneProps {
  id: string
  label: string
  hint: string
  accept: string
  multiple?: boolean
  files: File[]
  onFiles: (files: File[]) => void
}

export function DropZone({
  id, label, hint, accept, multiple = false, files, onFiles,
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
          'relative flex flex-col items-center justify-center gap-2 min-h-[120px] rounded border transition-all duration-200',
          dragOver
            ? 'border-nova-accent bg-nova-accent/5'
            : hasFiles
              ? 'border-nova-accent/30 bg-nova-accent/5'
              : 'border-nova-border bg-nova-surface/30 hover:border-nova-muted/40 hover:bg-nova-surface/50',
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

        <div className="text-center px-4">
          <p className="text-xs font-medium text-nova-primary">
            {hasFiles ? `${files.length} archivo${files.length > 1 ? 's' : ''} seleccionado${files.length > 1 ? 's' : ''}` : label}
          </p>
          <p className="text-[10px] text-nova-muted mt-1 uppercase tracking-wider">
            {dragOver ? '¡Suelta ahora!' : hint}
          </p>
        </div>
      </div>

      {/* ── file list ───────────────────────────── */}
      {hasFiles && (
        <ul className="flex flex-col gap-1 mt-1">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              className="flex items-center justify-between rounded-sm px-3 py-1.5 bg-nova-surface/50 border border-nova-border/50"
            >
              <span className="font-mono text-[10px] text-nova-primary/80 truncate max-w-[85%]">
                {f.name}
              </span>
              <button
                id={`remove-${id}-${i}`}
                onClick={(e) => { e.stopPropagation(); remove(i) }}
                className="ml-2 text-nova-muted hover:text-nova-error transition-colors text-[10px]"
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
