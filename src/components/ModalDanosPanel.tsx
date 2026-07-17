import { useState, type FocusEvent } from 'react'
import { formatearEuros } from '../lib/calculo'
import { calcularSubtotalPanel, type FactoresValor, type FilaMatriz } from '../lib/precioMatriz'
import { Modal } from './Modal'

// Selecciona todo el contenido al enfocar: así escribir un dígito
// reemplaza el "0" en vez de anteponerse ("02" en vez de "2").
function seleccionarAlEnfocar(e: FocusEvent<HTMLInputElement>) {
  e.target.select()
}

export interface DanosPanel {
  panel: string
  golpesS: number
  golpesM: number
  golpesL: number
  golpesXl: number
  aluminum: boolean
  pushToPaint: boolean
  pegamento: boolean
  rsv: boolean
  // Cambio de pieza: si está activo, no hay impactos; el precio es
  // piezaCoste × (1 + piezaComisionPct/100).
  esCambioPieza: boolean
  piezaCoste: number
  piezaComisionPct: number
}

function danosVacios(panel: string, comisionPct = 0): DanosPanel {
  return {
    panel,
    golpesS: 0,
    golpesM: 0,
    golpesL: 0,
    golpesXl: 0,
    aluminum: false,
    pushToPaint: false,
    pegamento: false,
    rsv: false,
    esCambioPieza: false,
    piezaCoste: 0,
    piezaComisionPct: comisionPct,
  }
}

// Precio de un cambio de pieza: coste + comisión (%).
export function subtotalCambioPieza(coste: number, comisionPct: number): number {
  return coste * (1 + comisionPct / 100)
}

interface Props {
  panel: string
  matriz: FilaMatriz[]
  factoresValor: FactoresValor
  tarifaHora: number
  valorInicial: DanosPanel | null
  // Panel "Otro": el nombre lo escribe el usuario (aparece en el PDF).
  nombreEditable?: boolean
  // Comisión (%) por defecto del perfil para un cambio de pieza.
  comisionPorDefecto?: number
  onGuardar: (datos: DanosPanel) => void
  onCerrar: () => void
}

export function ModalDanosPanel({
  panel,
  matriz,
  factoresValor,
  tarifaHora,
  valorInicial,
  nombreEditable = false,
  comisionPorDefecto = 0,
  onGuardar,
  onCerrar,
}: Props) {
  const [datos, setDatos] = useState<DanosPanel>(
    valorInicial ?? danosVacios(panel, comisionPorDefecto)
  )
  const [nombre, setNombre] = useState(valorInicial?.panel ?? panel)

  function actualizar<K extends keyof DanosPanel>(campo: K, valor: DanosPanel[K]) {
    setDatos((prev) => ({ ...prev, [campo]: valor }))
  }

  const subtotal = datos.esCambioPieza
    ? subtotalCambioPieza(datos.piezaCoste, datos.piezaComisionPct)
    : calcularSubtotalPanel(
        matriz,
        { s: datos.golpesS, m: datos.golpesM, l: datos.golpesL, xl: datos.golpesXl },
        { aluminum: datos.aluminum, pushToPaint: datos.pushToPaint, pegamento: datos.pegamento },
        factoresValor,
        tarifaHora
      )

  return (
    <Modal titulo={nombreEditable ? nombre || 'Otro' : panel} onCerrar={onCerrar}>
      <div className="formulario-ficha">
        {nombreEditable && (
          <label>
            Nombre del panel
            <input
              type="text"
              value={nombre}
              placeholder="Escribe el nombre"
              onChange={(e) => setNombre(e.target.value)}
              autoFocus
            />
          </label>
        )}

        <label className="etiqueta-checkbox">
          <input
            type="checkbox"
            checked={datos.esCambioPieza}
            onChange={(e) => actualizar('esCambioPieza', e.target.checked)}
          />
          Cambiar pieza (servicio externo)
        </label>

        {datos.esCambioPieza && (
          <div className="grid-campos">
            <label>
              Coste de la pieza (€)
              <input
                type="number"
                min={0}
                step="0.01"
                value={datos.piezaCoste}
                onChange={(e) => actualizar('piezaCoste', Number(e.target.value))}
                onFocus={seleccionarAlEnfocar}
              />
            </label>
            <label>
              Comisión (%)
              <input
                type="number"
                min={0}
                step="0.1"
                value={datos.piezaComisionPct}
                onChange={(e) => actualizar('piezaComisionPct', Number(e.target.value))}
                onFocus={seleccionarAlEnfocar}
              />
            </label>
          </div>
        )}

        {!datos.esCambioPieza && (
          <>
        <div className="grid-campos">
          <label>
            S
            <input
              type="number"
              min={0}
              value={datos.golpesS}
              onChange={(e) => actualizar('golpesS', Number(e.target.value))}
              onFocus={seleccionarAlEnfocar}
            />
          </label>
          <label>
            M
            <input
              type="number"
              min={0}
              value={datos.golpesM}
              onChange={(e) => actualizar('golpesM', Number(e.target.value))}
              onFocus={seleccionarAlEnfocar}
            />
          </label>
          <label>
            L
            <input
              type="number"
              min={0}
              value={datos.golpesL}
              onChange={(e) => actualizar('golpesL', Number(e.target.value))}
              onFocus={seleccionarAlEnfocar}
            />
          </label>
          <label>
            XL
            <input
              type="number"
              min={0}
              value={datos.golpesXl}
              onChange={(e) => actualizar('golpesXl', Number(e.target.value))}
              onFocus={seleccionarAlEnfocar}
            />
          </label>
        </div>

        <div className="checks-fila">
          <label className="etiqueta-checkbox">
            <input
              type="checkbox"
              checked={datos.aluminum}
              onChange={(e) => actualizar('aluminum', e.target.checked)}
            />
            Aluminio
          </label>
          <label className="etiqueta-checkbox">
            <input
              type="checkbox"
              checked={datos.pushToPaint}
              onChange={(e) => {
                // PTP y RSV son excluyentes: marcar una desmarca la otra.
                actualizar('pushToPaint', e.target.checked)
                if (e.target.checked) actualizar('rsv', false)
              }}
            />
            PTP · Push to paint
          </label>
          <label className="etiqueta-checkbox">
            <input
              type="checkbox"
              checked={datos.pegamento}
              onChange={(e) => actualizar('pegamento', e.target.checked)}
            />
            Pegamento
          </label>
          <label className="etiqueta-checkbox">
            <input
              type="checkbox"
              checked={datos.rsv}
              onChange={(e) => {
                actualizar('rsv', e.target.checked)
                if (e.target.checked) actualizar('pushToPaint', false)
              }}
            />
            RSV · Reserva de pintura
          </label>
        </div>
        </>
        )}

        <p className="nota-campo">
          Subtotal: <strong>{formatearEuros(subtotal)}</strong>
        </p>

        <div className="acciones-lista">
          <button
            type="button"
            disabled={nombreEditable && !nombre.trim()}
            onClick={() => onGuardar({ ...datos, panel: nombreEditable ? nombre.trim() : datos.panel })}
          >
            Guardar daño
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </div>
    </Modal>
  )
}
