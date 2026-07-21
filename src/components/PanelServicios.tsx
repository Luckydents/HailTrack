import { formatearEuros } from '../lib/calculo'
import { Desplegable } from './Desplegable'
import type { Servicio } from '../lib/tipos'

export interface LineaServicio {
  titulo: string
  descripcion: string
  precioUnitario: number
  cantidad: number
}

export function subtotalServicio(l: LineaServicio): number {
  return l.precioUnitario * l.cantidad
}

interface Props {
  catalogo: Servicio[]
  lineas: LineaServicio[]
  onCambiarLineas: (l: LineaServicio[]) => void
  horasExtra: number
  precioHoraExtra: number
  onCambiarHorasExtra: (n: number) => void
  onCambiarPrecioHoraExtra: (n: number) => void
}

export function PanelServicios({
  catalogo,
  lineas,
  onCambiarLineas,
  horasExtra,
  precioHoraExtra,
  onCambiarHorasExtra,
  onCambiarPrecioHoraExtra,
}: Props) {
  function actualizarLinea<K extends keyof LineaServicio>(i: number, campo: K, valor: LineaServicio[K]) {
    onCambiarLineas(lineas.map((l, idx) => (idx === i ? { ...l, [campo]: valor } : l)))
  }

  function quitarLinea(i: number) {
    onCambiarLineas(lineas.filter((_, idx) => idx !== i))
  }

  function anadirDelCatalogo(id: string) {
    const s = catalogo.find((c) => c.id === id)
    if (!s) return
    onCambiarLineas([
      ...lineas,
      { titulo: s.titulo, descripcion: s.descripcion ?? '', precioUnitario: s.precio, cantidad: 1 },
    ])
  }

  function anadirManual() {
    onCambiarLineas([...lineas, { titulo: '', descripcion: '', precioUnitario: 0, cantidad: 1 }])
  }

  return (
    <div className="panel-servicios">
      <div className="acciones-lista">
        <Desplegable
          valor=""
          onCambiar={(v) => {
            if (v) anadirDelCatalogo(v)
          }}
          placeholder="+ Añadir servicio del catálogo"
          opciones={[
            { valor: '', etiqueta: '+ Añadir servicio del catálogo' },
            ...catalogo.map((s) => ({
              valor: s.id,
              etiqueta: `${s.titulo} · ${formatearEuros(s.precio)}`,
            })),
          ]}
        />
        <button type="button" className="boton-secundario" onClick={anadirManual}>
          + Línea manual
        </button>
      </div>

      {lineas.length === 0 && <p className="nota-campo">Añade servicios o una línea manual.</p>}

      {lineas.map((l, i) => (
        <div key={i} className="tarjeta linea-servicio">
          <div className="grid-campos">
            <label>
              Título
              <input value={l.titulo} onChange={(e) => actualizarLinea(i, 'titulo', e.target.value)} />
            </label>
            <label>
              Precio (€)
              <input
                type="number"
                step="0.01"
                min={0}
                value={l.precioUnitario}
                onChange={(e) => actualizarLinea(i, 'precioUnitario', Number(e.target.value))}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <label>
              Cantidad
              <input
                type="number"
                step="1"
                min={1}
                value={l.cantidad}
                onChange={(e) => actualizarLinea(i, 'cantidad', Number(e.target.value))}
                onFocus={(e) => e.target.select()}
              />
            </label>
          </div>
          <label>
            Descripción
            <textarea
              value={l.descripcion}
              onChange={(e) => actualizarLinea(i, 'descripcion', e.target.value)}
            />
          </label>
          <p className="nota-campo">
            Subtotal: <strong>{formatearEuros(subtotalServicio(l))}</strong>
          </p>
          <button type="button" className="boton-secundario boton-pequeno" onClick={() => quitarLinea(i)}>
            Quitar
          </button>
        </div>
      ))}

      <fieldset>
        <legend>Horas extra</legend>
        <div className="grid-campos">
          <label>
            Horas
            <input
              type="number"
              step="0.5"
              min={0}
              value={horasExtra}
              onChange={(e) => onCambiarHorasExtra(Number(e.target.value))}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <label>
            Precio/hora (€)
            <input
              type="number"
              step="0.01"
              min={0}
              value={precioHoraExtra}
              onChange={(e) => onCambiarPrecioHoraExtra(Number(e.target.value))}
              onFocus={(e) => e.target.select()}
            />
          </label>
        </div>
        <p className="nota-campo">
          Horas extra: <strong>{formatearEuros(horasExtra * precioHoraExtra)}</strong>
        </p>
      </fieldset>
    </div>
  )
}
