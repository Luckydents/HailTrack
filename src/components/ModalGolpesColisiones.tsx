import { useState, type FocusEvent } from 'react'
import { formatearEuros } from '../lib/calculo'
import {
  calcularNivelSugerido,
  precioNivel,
  precioDesmontaje,
  porcentajeExtras,
  porcentajeIntensidad,
  extrasVacios,
  type TamanoGolpe,
  type Nivel,
  type ExtrasGolpe,
  type LineaNervio,
  type Intensidad,
  type DesmontajeNivel,
} from '../lib/precioGolpes'
import { Modal } from './Modal'

function seleccionarAlEnfocar(e: FocusEvent<HTMLInputElement>) {
  e.target.select()
}

// Un golpe suelto dentro de una pieza. Una pieza puede tener varios, cada uno
// con su nivel y su precio.
export interface Golpe {
  tamano: TamanoGolpe
  intensidad: Intensidad
  desmontaje: DesmontajeNivel
  nivel: Nivel
  horasAdicionales: number
  precioManual: number | null
  extras: ExtrasGolpe
  subtotal: number
}

// El resultado del modal: la pieza (panel) con todos sus golpes y el subtotal
// sumado.
export interface PiezaGolpes {
  panel: string
  golpes: Golpe[]
  subtotal: number
}

// Estado de edición: como Golpe pero recordando si el técnico ya tocó el nivel
// a mano (para dejar de auto-sugerirlo). `nivelManual` no se persiste.
interface GolpeEdit extends Golpe {
  nivelManual: boolean
}

const TAMANOS: { valor: TamanoGolpe; etiqueta: string }[] = [
  { valor: 'pequeno', etiqueta: 'Pequeño — hasta 5 cm de diámetro o 12,5 cm de largo' },
  { valor: 'mediano', etiqueta: 'Mediano — hasta 15 cm de diámetro o 25 cm de largo' },
  { valor: 'grande', etiqueta: 'Grande — de 15 a 30 cm de diámetro o hasta 45 cm de largo' },
  { valor: 'muy_grande', etiqueta: 'Muy grande — más de 30 cm de diámetro o más de 45 cm de largo' },
]

const DESMONTAJES: { valor: DesmontajeNivel; etiqueta: string }[] = [
  { valor: 'ninguno', etiqueta: 'Sin desmontaje o prácticamente 0 (0 €)' },
  { valor: 'simple', etiqueta: 'Simple — faros y luces de freno simples (40 €)' },
  { valor: 'parcial', etiqueta: 'Parcial — panelado interior de puerta/maletero/capó, pasos de rueda (80 €)' },
  { valor: 'plus', etiqueta: 'Plus — panelado interior + mecanismos y/o ventana (120 €)' },
  { valor: 'completo', etiqueta: 'Completo — puerta entera, maletero, techo (160 €)' },
  { valor: 'extraordinario', etiqueta: 'Extraordinario — completo + guardabarros y agravantes (250 €)' },
]

// El precio de un golpe: precio base (manual si está puesto, si no el del nivel)
// más los extras técnicos acumulables aplicados sobre esa base.
export function subtotalGolpe(g: {
  nivel: Nivel
  intensidad: Intensidad
  desmontaje: DesmontajeNivel
  horasAdicionales: number
  precioManual: number | null
  extras: ExtrasGolpe
}): number {
  const base =
    g.precioManual != null
      ? g.precioManual
      : precioNivel({ nivel: g.nivel, horasAdicionales: g.horasAdicionales })
  const pct = porcentajeExtras(g.extras) + porcentajeIntensidad(g.intensidad)
  // El desmontaje se suma aparte: es mano de obra, no le afectan los extras %.
  return base * (1 + pct / 100) + precioDesmontaje(g.desmontaje)
}

function golpeVacio(): GolpeEdit {
  return {
    tamano: 'pequeno',
    intensidad: 'normal',
    desmontaje: 'ninguno',
    nivel: 1,
    horasAdicionales: 0,
    precioManual: null,
    extras: extrasVacios(),
    subtotal: 150,
    nivelManual: false,
  }
}

function aEdit(g: Golpe): GolpeEdit {
  return { ...g, nivelManual: true }
}

// El nivel efectivo de un golpe: el sugerido mientras no se toque a mano.
function nivelDe(g: GolpeEdit): Nivel {
  return g.nivelManual ? g.nivel : calcularNivelSugerido({ tamano: g.tamano })
}

function subtotalDe(g: GolpeEdit): number {
  return subtotalGolpe({
    nivel: nivelDe(g),
    intensidad: g.intensidad,
    desmontaje: g.desmontaje,
    horasAdicionales: g.horasAdicionales,
    precioManual: g.precioManual,
    extras: g.extras,
  })
}

interface Props {
  panel: string
  valorInicial: PiezaGolpes | null
  onGuardar: (pieza: PiezaGolpes) => void
  onCerrar: () => void
}

export function ModalGolpesColisiones({ panel, valorInicial, onGuardar, onCerrar }: Props) {
  const [golpes, setGolpes] = useState<GolpeEdit[]>(() =>
    valorInicial && valorInicial.golpes.length > 0
      ? valorInicial.golpes.map(aEdit)
      : [golpeVacio()]
  )

  function actualizar<K extends keyof GolpeEdit>(i: number, campo: K, valor: GolpeEdit[K]) {
    setGolpes((prev) => prev.map((g, idx) => (idx === i ? { ...g, [campo]: valor } : g)))
  }

  function actualizarExtra<K extends keyof ExtrasGolpe>(i: number, campo: K, valor: ExtrasGolpe[K]) {
    setGolpes((prev) =>
      prev.map((g, idx) => (idx === i ? { ...g, extras: { ...g.extras, [campo]: valor } } : g))
    )
  }

  function anadirGolpe() {
    setGolpes((prev) => [...prev, golpeVacio()])
  }

  function quitarGolpe(i: number) {
    setGolpes((prev) => prev.filter((_, idx) => idx !== i))
  }

  const subtotalPieza = golpes.reduce((acc, g) => acc + subtotalDe(g), 0)

  function guardar() {
    const golpesFinales: Golpe[] = golpes.map((g) => {
      const nivel = nivelDe(g)
      return {
        tamano: g.tamano,
        intensidad: g.intensidad,
        desmontaje: g.desmontaje,
        nivel,
        horasAdicionales: g.horasAdicionales,
        precioManual: g.precioManual,
        extras: g.extras,
        subtotal: subtotalDe(g),
      }
    })
    onGuardar({ panel, golpes: golpesFinales, subtotal: subtotalPieza })
  }

  return (
    <Modal titulo={panel} onCerrar={onCerrar}>
      <div className="formulario-ficha">
        {golpes.map((g, i) => {
          const nivelSugerido = calcularNivelSugerido({ tamano: g.tamano })
          const nivel = nivelDe(g)
          return (
            <fieldset key={i}>
              <legend>
                Golpe {i + 1} — {formatearEuros(subtotalDe(g))}
              </legend>

              <label>
                Tamaño del golpe
                <select
                  value={g.tamano}
                  onChange={(e) => actualizar(i, 'tamano', e.target.value as TamanoGolpe)}
                >
                  {TAMANOS.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.etiqueta}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Intensidad
                <select
                  value={g.intensidad}
                  onChange={(e) => actualizar(i, 'intensidad', e.target.value as Intensidad)}
                >
                  <option value="leve">Leve (+0%)</option>
                  <option value="normal">Normal (+0%)</option>
                  <option value="clavado">Clavado (+15%)</option>
                  <option value="dificultad_extraordinaria">Dificultad extraordinaria (+20%)</option>
                </select>
              </label>

              <label>
                Desmontaje
                <select
                  value={g.desmontaje}
                  onChange={(e) => actualizar(i, 'desmontaje', e.target.value as DesmontajeNivel)}
                >
                  {DESMONTAJES.map((d) => (
                    <option key={d.valor} value={d.valor}>
                      {d.etiqueta}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Nivel (sugerido: N{nivelSugerido})
                <select
                  value={nivel}
                  onChange={(e) => {
                    actualizar(i, 'nivel', Number(e.target.value) as Nivel)
                    actualizar(i, 'nivelManual', true)
                  }}
                >
                  <option value={1}>Nivel 1 — 150 €</option>
                  <option value={2}>Nivel 2 — 250 €</option>
                  <option value={3}>Nivel 3 — 350 €</option>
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
                    value={g.horasAdicionales}
                    onChange={(e) =>
                      actualizar(i, 'horasAdicionales', Math.max(0, Number(e.target.value)))
                    }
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
                  value={g.precioManual ?? ''}
                  placeholder="Automático por nivel"
                  onChange={(e) =>
                    actualizar(i, 'precioManual', e.target.value === '' ? null : Number(e.target.value))
                  }
                  onFocus={seleccionarAlEnfocar}
                />
              </label>

              <fieldset>
                <legend>Extras técnicos (acumulables)</legend>
                <div className="checks-fila">
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.aluminio}
                      onChange={(e) => actualizarExtra(i, 'aluminio', e.target.checked)}
                    />
                    Aluminio (+25%)
                  </label>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.gprOnly}
                      onChange={(e) => actualizarExtra(i, 'gprOnly', e.target.checked)}
                    />
                    GPR only (+20%)
                  </label>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.soloVarilla}
                      onChange={(e) => actualizarExtra(i, 'soloVarilla', e.target.checked)}
                    />
                    Solo varilla (+20%)
                  </label>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.estirado}
                      onChange={(e) => actualizarExtra(i, 'estirado', e.target.checked)}
                    />
                    Estirado — powerbox/hotbox (+20%)
                  </label>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.accesoTecnico}
                      onChange={(e) => actualizarExtra(i, 'accesoTecnico', e.target.checked)}
                    />
                    Acceso técnico controlado (+5%)
                  </label>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.dobleChapa}
                      onChange={(e) => actualizarExtra(i, 'dobleChapa', e.target.checked)}
                    />
                    Doble chapa / refuerzo (+15%)
                  </label>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.aislamientoAcustico}
                      onChange={(e) => actualizarExtra(i, 'aislamientoAcustico', e.target.checked)}
                    />
                    Aislamiento acústico (+15%)
                  </label>
                </div>
                <label>
                  Línea / nervio afectado
                  <select
                    value={g.extras.lineaNervio}
                    onChange={(e) => actualizarExtra(i, 'lineaNervio', e.target.value as LineaNervio)}
                  >
                    <option value="ninguno">Ninguno</option>
                    <option value="leve">Leve (+5%)</option>
                    <option value="medio">Medio (+10%)</option>
                    <option value="grave">Grave (+15%)</option>
                  </select>
                </label>
                <p className="nota-campo">Extras: +{porcentajeExtras(g.extras)}%</p>
              </fieldset>

              {golpes.length > 1 && (
                <button type="button" className="boton-secundario" onClick={() => quitarGolpe(i)}>
                  Quitar golpe
                </button>
              )}
            </fieldset>
          )
        })}

        <button type="button" className="boton-secundario" onClick={anadirGolpe}>
          + Añadir otro golpe
        </button>

        <p className="nota-campo">
          Subtotal de la pieza: <strong>{formatearEuros(subtotalPieza)}</strong>
        </p>

        <div className="acciones-lista">
          <button type="button" disabled={golpes.length === 0} onClick={guardar}>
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
