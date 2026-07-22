import { useCallback, useRef, useState } from 'react'
import { useCerrarAlPulsarFuera } from '../hooks/useCerrarAlPulsarFuera'

interface Props {
  valor: string
  onCambiar: (valor: string) => void
  // Sugerencias; el campo admite escribir un valor que no esté en la lista.
  opciones: string[]
  name?: string
  id?: string
  disabled?: boolean
  placeholder?: string
}

// Como Desplegable, pero editable: un campo de texto (permite valores propios,
// p. ej. un modelo que no está en la lista) con una lista de sugerencias filtrada
// y estilada igual que el resto de desplegables de la app. Sustituye al
// <input list> + <datalist> nativo, cuyo popup lo pinta el navegador y rompe la
// coherencia visual.
export function DesplegableEditable({
  valor,
  onCambiar,
  opciones,
  name,
  id,
  disabled,
  placeholder,
}: Props) {
  const [abierto, setAbierto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const cerrar = useCallback(() => setAbierto(false), [])
  useCerrarAlPulsarFuera(abierto, ref, cerrar)

  const filtro = (valor ?? '').trim().toLowerCase()
  const sugerencias = filtro
    ? opciones.filter((o) => o.toLowerCase().includes(filtro))
    : opciones
  // Si lo escrito ya coincide exactamente con la única sugerencia, no molestar.
  const mostrar =
    abierto &&
    !disabled &&
    sugerencias.length > 0 &&
    !(sugerencias.length === 1 && sugerencias[0].toLowerCase() === filtro)

  return (
    <div className="desplegable desplegable-editable" ref={ref}>
      <input
        name={name}
        id={id}
        value={valor ?? ''}
        disabled={disabled}
        autoComplete="off"
        placeholder={placeholder}
        onChange={(e) => {
          onCambiar(e.target.value)
          setAbierto(true)
        }}
        onFocus={() => setAbierto(true)}
      />
      {mostrar && (
        <ul className="desplegable-lista" role="listbox">
          {sugerencias.map((o) => (
            <li key={o}>
              <button
                type="button"
                role="option"
                aria-selected={o === valor}
                className={o === valor ? 'activo' : ''}
                // onMouseDown (no onClick): se dispara antes de que el input
                // pierda el foco, si no el blur cerraría la lista antes del clic.
                onMouseDown={(e) => {
                  e.preventDefault()
                  onCambiar(o)
                  setAbierto(false)
                }}
              >
                {o}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
