import { useEffect, useRef, useState } from 'react'
import { PAISES } from '../lib/referenciaVehiculo'

interface Props {
  valor: string | null | undefined
  onCambiar: (nombre: string) => void
  disabled?: boolean
}

// Selector de país compacto: el botón muestra SOLO el código (sin flecha), y el
// desplegable lista los nombres completos. Un <select> nativo no permite mostrar
// el código colapsado y el nombre en la lista a la vez, por eso es a medida.
export function SelectorPais({ valor, onCambiar, disabled }: Props) {
  const [abierto, setAbierto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const pais = PAISES.find((p) => p.nombre === valor)
  const codigo = pais?.codigo ?? '—'

  useEffect(() => {
    if (!abierto) return
    function alPulsarFuera(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false)
    }
    function alPulsarEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setAbierto(false)
    }
    document.addEventListener('mousedown', alPulsarFuera)
    document.addEventListener('keydown', alPulsarEscape)
    return () => {
      document.removeEventListener('mousedown', alPulsarFuera)
      document.removeEventListener('keydown', alPulsarEscape)
    }
  }, [abierto])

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
        <ul className="selector-pais-lista" role="listbox">
          <li>
            <button type="button" className={!valor ? 'activo' : ''} onClick={() => elegir('')}>
              Sin especificar
            </button>
          </li>
          {PAISES.map((p) => (
            <li key={p.codigo}>
              <button
                type="button"
                className={p.nombre === valor ? 'activo' : ''}
                onClick={() => elegir(p.nombre)}
              >
                {p.nombre} <span className="selector-pais-codigo">({p.codigo})</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
