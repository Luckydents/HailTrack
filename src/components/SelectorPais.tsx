import { useCallback, useEffect, useRef, useState } from 'react'
import { PAISES } from '../lib/referenciaVehiculo'
import { useCerrarAlPulsarFuera } from '../hooks/useCerrarAlPulsarFuera'

interface Props {
  valor: string | null | undefined
  onCambiar: (nombre: string) => void
  disabled?: boolean
}

// Quita acentos y mayúsculas para que "espana" encuentre "España".
function normalizar(t: string): string {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

// Selector de país compacto: el botón muestra SOLO el código (sin flecha), y el
// desplegable lista los nombres completos con buscador. Un <select> nativo no
// permite mostrar el código colapsado y el nombre en la lista a la vez, por eso
// es a medida.
export function SelectorPais({ valor, onCambiar, disabled }: Props) {
  const [abierto, setAbierto] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const cerrar = useCallback(() => setAbierto(false), [])
  useCerrarAlPulsarFuera(abierto, ref, cerrar)

  const pais = PAISES.find((p) => p.nombre === valor)
  const codigo = pais?.codigo ?? '—'

  useEffect(() => {
    if (!abierto) return
    setBusqueda('')
    inputRef.current?.focus()
  }, [abierto])

  const filtro = normalizar(busqueda.trim())
  const visibles = filtro
    ? PAISES.filter(
        (p) => normalizar(p.nombre).includes(filtro) || normalizar(p.codigo).includes(filtro),
      )
    : PAISES

  function elegir(nombre: string) {
    onCambiar(nombre)
    setAbierto(false)
  }

  return (
    <div className="selector-pais" ref={ref}>
      <button
        type="button"
        className="selector-pais-boton"
        disabled={disabled}
        title={valor || 'País'}
        onClick={() => setAbierto((o) => !o)}
      >
        {codigo}
      </button>
      {abierto && !disabled && (
        <div className="selector-pais-panel">
          <div className="desplegable-buscador">
            <input
              ref={inputRef}
              type="text"
              value={busqueda}
              autoComplete="off"
              placeholder="Buscar país…"
              aria-label="Buscar país"
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                if (visibles.length === 1) elegir(visibles[0].nombre)
              }}
            />
          </div>
          <ul className="selector-pais-lista" role="listbox">
            {!filtro && (
              <li>
                <button
                  type="button"
                  className={!valor ? 'activo' : ''}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    elegir('')
                  }}
                >
                  Sin especificar
                </button>
              </li>
            )}
            {visibles.map((p) => (
              <li key={p.codigo}>
                <button
                  type="button"
                  className={p.nombre === valor ? 'activo' : ''}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    elegir(p.nombre)
                  }}
                >
                  {p.nombre} <span className="selector-pais-codigo">({p.codigo})</span>
                </button>
              </li>
            ))}
            {visibles.length === 0 && (
              <li>
                <p className="desplegable-vacio">Sin resultados</p>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
