import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCerrarAlPulsarFuera } from '../hooks/useCerrarAlPulsarFuera'

export interface OpcionDesplegable {
  valor: string
  etiqueta: string
}

export interface GrupoDesplegable {
  titulo: string
  opciones: OpcionDesplegable[]
}

interface Props {
  valor: string | null | undefined
  onCambiar: (valor: string) => void
  opciones?: OpcionDesplegable[]
  // Alternativa a `opciones`: lista partida en secciones con encabezado
  // (p. ej. "Empresas colaboradoras" / "Empresas del catálogo"). Los grupos
  // vacíos no se pintan.
  grupos?: GrupoDesplegable[]
  // Texto cuando no hay valor seleccionado (o cuando el valor no está en la lista).
  placeholder?: string
  disabled?: boolean
  id?: string
  className?: string
  // Fuerza (o quita) el buscador; por defecto sale solo con listas largas.
  buscable?: boolean
}

// Todos los desplegables se pueden filtrar escribiendo; un consumidor puede
// desactivarlo con buscable={false} si la lista es de dos opciones fijas.
const BUSCADOR_POR_DEFECTO = true

// Quita acentos y mayúsculas para que "citroen" encuentre "Citroën".
function normalizar(t: string): string {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

// Desplegable a medida usado en toda la app en lugar del <select> nativo: la
// preview muestra el texto completo de la opción, y la lista sale con el mismo
// estilo que el resto de la interfaz. Cierra al pulsar fuera o con Escape.
export function Desplegable({
  valor,
  onCambiar,
  opciones,
  grupos,
  placeholder = 'Selecciona…',
  disabled,
  id,
  className,
  buscable,
}: Props) {
  const [abierto, setAbierto] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const cerrar = useCallback(() => setAbierto(false), [])
  useCerrarAlPulsarFuera(abierto, ref, cerrar)

  // Un solo modelo interno: la lista plana siempre son los grupos aplanados.
  const secciones = useMemo<GrupoDesplegable[]>(
    () => grupos ?? [{ titulo: '', opciones: opciones ?? [] }],
    [grupos, opciones],
  )
  const todas = useMemo(() => secciones.flatMap((s) => s.opciones), [secciones])

  const conBuscador = buscable ?? BUSCADOR_POR_DEFECTO

  const filtro = normalizar(busqueda.trim())
  const seccionesVisibles = secciones
    .map((s) => ({
      ...s,
      opciones: filtro ? s.opciones.filter((o) => normalizar(o.etiqueta).includes(filtro)) : s.opciones,
    }))
    .filter((s) => s.opciones.length > 0)

  const seleccionada = todas.find((o) => o.valor === (valor ?? ''))
  const etiqueta = seleccionada ? seleccionada.etiqueta : placeholder

  // Al abrir: buscador limpio y foco dentro, para poder escribir de inmediato.
  useEffect(() => {
    if (!abierto) return
    setBusqueda('')
    if (conBuscador) inputRef.current?.focus()
  }, [abierto, conBuscador])

  function elegir(v: string) {
    onCambiar(v)
    setAbierto(false)
  }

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
      </button>
      {abierto && !disabled && (
        <div className="desplegable-panel">
          {conBuscador && (
            <div className="desplegable-buscador">
              <input
                ref={inputRef}
                type="text"
                value={busqueda}
                autoComplete="off"
                placeholder="Buscar…"
                aria-label="Buscar en la lista"
                onChange={(e) => setBusqueda(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  // Enter elige la única coincidencia; si no, no hace nada.
                  e.preventDefault()
                  const unica = seccionesVisibles.flatMap((s) => s.opciones)
                  if (unica.length === 1) elegir(unica[0].valor)
                }}
              />
            </div>
          )}
          <ul className="desplegable-lista" role="listbox">
            {seccionesVisibles.map((s, i) => (
              <li key={s.titulo || `grupo-${i}`} className={s.titulo ? 'desplegable-grupo' : undefined}>
                {s.titulo && (
                  <p className="desplegable-grupo-titulo" role="presentation">
                    {s.titulo}
                  </p>
                )}
                <ul role="group" aria-label={s.titulo || undefined}>
                  {s.opciones.map((o) => (
                    <li key={o.valor}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={o.valor === (valor ?? '')}
                        className={o.valor === (valor ?? '') ? 'activo' : ''}
                        // onMouseDown (no onClick): se dispara antes de que el
                        // buscador pierda el foco y cierre la lista.
                        onMouseDown={(e) => {
                          e.preventDefault()
                          elegir(o.valor)
                        }}
                      >
                        {o.etiqueta}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            {seccionesVisibles.length === 0 && (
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
