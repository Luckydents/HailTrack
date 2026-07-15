import { useState, type FocusEvent } from 'react'
import { formatearEuros } from '../lib/calculo'
import {
  calcularNivelSugerido,
  precioNivel,
  type TamanoGolpe,
  type Acceso,
  type Nivel,
} from '../lib/precioGolpes'
import { Modal } from './Modal'

function seleccionarAlEnfocar(e: FocusEvent<HTMLInputElement>) {
  e.target.select()
}

export interface GolpeColision {
  panel: string
  tamano: TamanoGolpe
  clavado: boolean
  numGolpes: number
  acceso: Acceso
  nivel: Nivel
  horasAdicionales: number
  precioManual: number | null
  subtotal: number
}

const TAMANOS: { valor: TamanoGolpe; etiqueta: string }[] = [
  { valor: 'pequeno', etiqueta: 'Pequeño — ≤5 cm Ø / 12,5 cm lineal' },
  { valor: 'mediano', etiqueta: 'Mediano — ≤15 cm Ø / 25 cm lineal' },
  { valor: 'grande', etiqueta: 'Grande — 15-30 cm Ø / ≤45 cm lineal' },
  { valor: 'muy_grande', etiqueta: 'Muy grande — más de 30 cm' },
]

const ACCESOS: { valor: Acceso; etiqueta: string }[] = [
  { valor: 'buen_acceso', etiqueta: 'Buen acceso, poco o ningún desmontaje' },
  { valor: 'panelado_interior', etiqueta: 'Desmontar panelado interior (puerta/maletero/capó)' },
  { valor: 'complejo', etiqueta: 'Desmontaje complejo (puerta entera, maletero, techo)' },
]

function estadoInicial(panel: string, valorInicial: GolpeColision | null): GolpeColision {
  if (valorInicial) return valorInicial
  return {
    panel,
    tamano: 'pequeno',
    clavado: false,
    numGolpes: 1,
    acceso: 'buen_acceso',
    nivel: 1,
    horasAdicionales: 0,
    precioManual: null,
    subtotal: 150,
  }
}

// El subtotal de una pieza: el precio manual manda si está puesto; si no, el
// precio del nivel elegido.
export function subtotalGolpe(g: Omit<GolpeColision, 'subtotal' | 'panel'>): number {
  if (g.precioManual != null) return g.precioManual
  return precioNivel({ nivel: g.nivel, acceso: g.acceso, horasAdicionales: g.horasAdicionales })
}

interface Props {
  panel: string
  valorInicial: GolpeColision | null
  onGuardar: (g: GolpeColision) => void
  onCerrar: () => void
}

export function ModalGolpesColisiones({ panel, valorInicial, onGuardar, onCerrar }: Props) {
  const [datos, setDatos] = useState<GolpeColision>(() => estadoInicial(panel, valorInicial))
  // El técnico ha tocado el nivel a mano: dejamos de auto-sugerir.
  const [nivelManual, setNivelManual] = useState<boolean>(valorInicial != null)

  const nivelSugerido = calcularNivelSugerido({
    tamano: datos.tamano,
    clavado: datos.clavado,
    numGolpes: datos.numGolpes,
  })
  const nivel: Nivel = nivelManual ? datos.nivel : nivelSugerido

  const subtotal = subtotalGolpe({
    tamano: datos.tamano,
    clavado: datos.clavado,
    numGolpes: datos.numGolpes,
    acceso: datos.acceso,
    nivel,
    horasAdicionales: datos.horasAdicionales,
    precioManual: datos.precioManual,
  })

  function actualizar<K extends keyof GolpeColision>(campo: K, valor: GolpeColision[K]) {
    setDatos((prev) => ({ ...prev, [campo]: valor }))
  }

  function guardar() {
    onGuardar({ ...datos, nivel, subtotal })
  }

  return (
    <Modal titulo={panel} onCerrar={onCerrar}>
      <div className="formulario-ficha">
        <label>
          Tamaño del golpe mayor
          <select
            value={datos.tamano}
            onChange={(e) => actualizar('tamano', e.target.value as TamanoGolpe)}
          >
            {TAMANOS.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.etiqueta}
              </option>
            ))}
          </select>
        </label>

        <label className="etiqueta-checkbox">
          <input
            type="checkbox"
            checked={datos.clavado}
            onChange={(e) => actualizar('clavado', e.target.checked)}
          />
          Está clavado
        </label>

        <label>
          Nº de golpes en la pieza
          <input
            type="number"
            min={1}
            value={datos.numGolpes}
            onChange={(e) => actualizar('numGolpes', Math.max(1, Number(e.target.value)))}
            onFocus={seleccionarAlEnfocar}
          />
        </label>

        <label>
          Acceso / desmontaje
          <select
            value={datos.acceso}
            onChange={(e) => actualizar('acceso', e.target.value as Acceso)}
          >
            {ACCESOS.map((a) => (
              <option key={a.valor} value={a.valor}>
                {a.etiqueta}
              </option>
            ))}
          </select>
        </label>

        <label>
          Nivel (sugerido: N{nivelSugerido})
          <select
            value={nivel}
            onChange={(e) => {
              setNivelManual(true)
              actualizar('nivel', Number(e.target.value) as Nivel)
            }}
          >
            <option value={1}>Nivel 1 — 150 €</option>
            <option value={2}>Nivel 2 — 250 / 300 €</option>
            <option value={3}>Nivel 3 — 450 €</option>
            <option value={4}>Nivel 4 — desde 550 €</option>
          </select>
          <span className="nota-campo">Cambia el nivel a mano si el tiempo lo pide.</span>
        </label>

        {nivel === 4 && (
          <label>
            Horas estimadas por encima de 3 h
            <input
              type="number"
              min={0}
              step="0.5"
              value={datos.horasAdicionales}
              onChange={(e) => actualizar('horasAdicionales', Math.max(0, Number(e.target.value)))}
              onFocus={seleccionarAlEnfocar}
            />
          </label>
        )}

        <label>
          Precio manual (opcional, € — sustituye al del nivel)
          <input
            type="number"
            min={0}
            step="0.01"
            value={datos.precioManual ?? ''}
            placeholder="Automático por nivel"
            onChange={(e) =>
              actualizar('precioManual', e.target.value === '' ? null : Number(e.target.value))
            }
            onFocus={seleccionarAlEnfocar}
          />
        </label>

        <p className="nota-campo">
          Subtotal: <strong>{formatearEuros(subtotal)}</strong>
        </p>

        <div className="acciones-lista">
          <button type="button" onClick={guardar}>
            Guardar pieza
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </div>
    </Modal>
  )
}
