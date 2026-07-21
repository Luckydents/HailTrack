import { useEffect, useRef, useState } from 'react'

export interface OpcionDesplegable {
  valor: string
  etiqueta: string
}

interface Props {
  valor: string | null | undefined
  onCambiar: (valor: string) => void
  opciones: OpcionDesplegable[]
  // Texto cuando no hay valor seleccionado (o cuando el valor no está en la lista).
  placeholder?: string
  disabled?: boolean
  id?: string
  className?: string
}

// Desplegable a medida usado en toda la app en lugar del <select> nativo: la
// preview muestra el texto completo de la opción, y la lista sale con el mismo
// estilo que el resto de la interfaz. Cierra al pulsar fuera o con Escape.
export function Desplegable({
  valor,
  onCambiar,
  opciones,
  placeholder = 'Selecciona…',
  disabled,
  id,
  className,
}: Props) {
  const [abierto, setAbierto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const seleccionada = opciones.find((o) => o.valor === (valor ?? ''))
  const etiqueta = seleccionada ? seleccionada.etiqueta : placeholder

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

  return (
    <div className={`desplegable${className ? ` ${className}` : ''}`} ref={ref}>
      <button
        type="button"
        id={id}
        className={`desplegable-boton${seleccionada ? '' : ' es-placeholder'}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        onClick={() => setAbierto((o) => !o)}
      >
        <span className="desplegable-texto">{etiqueta}</span>
        <svg className="desplegable-flecha" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path
            d="M2 4.5l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {abierto && !disabled && (
        <ul className="desplegable-lista" role="listbox">
          {opciones.map((o) => (
            <li key={o.valor}>
              <button
                type="button"
                role="option"
                aria-selected={o.valor === (valor ?? '')}
                className={o.valor === (valor ?? '') ? 'activo' : ''}
                onClick={() => {
                  onCambiar(o.valor)
                  setAbierto(false)
                }}
              >
                {o.etiqueta}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
