import { useEffect, useState, type FocusEvent } from 'react'
import { Desplegable } from './Desplegable'
import { formatearEuros } from '../lib/calculo'
import { subtotalCambioPieza } from './ModalDanosPanel'
import { CampoFoto } from './CampoFoto'
import { CampoArchivo } from './CampoArchivo'
import { subirArchivo, urlFirmada, borrarArchivo, extensionDe, rutaConDueno } from '../lib/storage'
import { uuid } from '../lib/uuid'
import { useAuth } from '../contexts/AuthContext'
import {
  calcularNivelSugerido,
  precioNivel,
  precioDesmontaje,
  porcentajeExtras,
  porcentajeIntensidad,
  factorPtp,
  extrasVacios,
  TAMANOS_GOLPE,
  NIVEL_HORAS_EXTRA,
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
  // id de cliente, solo para nombrar las rutas de subida de fotos/vídeo. No se
  // persiste como tal (la línea tiene su propio id en la base de datos).
  id: string
  tamano: TamanoGolpe
  intensidad: Intensidad
  desmontaje: DesmontajeNivel
  nivel: Nivel
  horasAdicionales: number
  precioManual: number | null
  extras: ExtrasGolpe
  foto1Url: string | null
  foto2Url: string | null
  videoUrl: string | null
  subtotal: number
}

// El resultado del modal: la pieza (panel) con todos sus golpes y el subtotal
// sumado.
export interface PiezaGolpes {
  panel: string
  golpes: Golpe[]
  subtotal: number
  // Cambio de pieza: si está activo, no hay golpes; el precio es
  // piezaCoste × (1 + piezaComisionPct/100).
  esCambioPieza?: boolean
  piezaCoste?: number
  piezaComisionPct?: number
}

// Estado de edición: como Golpe pero recordando si el técnico ya tocó el nivel
// a mano (para dejar de auto-sugerirlo). `nivelManual` no se persiste.
interface GolpeEdit extends Golpe {
  nivelManual: boolean
}

// Opciones del desplegable "Tamaño del golpe": etiqueta corta + descripción.
const TAMANOS: { valor: TamanoGolpe; etiqueta: string }[] = TAMANOS_GOLPE.map((t) => ({
  valor: t.valor,
  etiqueta: `${t.corta} — ${t.descripcion}`,
}))

// Los importes salen de precioNivel para que la lista no se quede atrás cuando
// cambie la tarifa. El último nivel es "desde": suma las horas por encima de 4,5.
const NIVELES: { valor: string; etiqueta: string }[] = ([1, 2, 3, 4, 5, 6, 7] as Nivel[]).map(
  (n) => ({
    valor: String(n),
    etiqueta:
      n === NIVEL_HORAS_EXTRA
        ? `Nivel ${n} — desde ${formatearEuros(precioNivel({ nivel: n, horasAdicionales: 0 }))}`
        : `Nivel ${n} — ${formatearEuros(precioNivel({ nivel: n, horasAdicionales: 0 }))}`,
  })
)

const DESMONTAJES: { valor: DesmontajeNivel; etiqueta: string }[] = [
  { valor: 'ninguno', etiqueta: 'Sin desmontaje (0 €)' },
  { valor: 'simple', etiqueta: 'Simple — faros y luces (40 €)' },
  { valor: 'parcial', etiqueta: 'Parcial — panelado interior (80 €)' },
  { valor: 'plus', etiqueta: 'Plus — panelado + mecanismos (120 €)' },
  { valor: 'completo', etiqueta: 'Completo — puerta/maletero/techo (160 €)' },
  { valor: 'extraordinario', etiqueta: 'Extraordinario — completo + agravantes (250 €)' },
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
  // PTP (-15%) se aplica sobre el total ya con extras. El desmontaje se suma
  // aparte (mano de obra): no le afectan ni los extras ni el PTP.
  return base * (1 + pct / 100) * factorPtp(g.extras) + precioDesmontaje(g.desmontaje)
}

function golpeVacio(): GolpeEdit {
  return {
    id: uuid(),
    tamano: 'xxs',
    intensidad: 'normal',
    desmontaje: 'ninguno',
    nivel: 1,
    horasAdicionales: 0,
    precioManual: null,
    extras: extrasVacios(),
    foto1Url: null,
    foto2Url: null,
    videoUrl: null,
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

// Subida de un vídeo suelto (una toma por golpe). Guarda la ruta en el bucket.
function CampoVideoGolpe({
  ruta,
  carpeta,
  onSubido,
  onEliminar,
}: {
  ruta: string | null
  carpeta: string
  onSubido: (ruta: string) => void
  onEliminar: () => void
}) {
  const [urlVista, setUrlVista] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { session } = useAuth()

  useEffect(() => {
    let activo = true
    urlFirmada(ruta).then((url) => activo && setUrlVista(url))
    return () => {
      activo = false
    }
  }, [ruta])

  async function handleArchivo(archivo: File) {
    setError(null)
    setSubiendo(true)
    try {
      const usuarioId = session?.user.id
      if (!usuarioId) throw new Error('Sin sesión: no se puede subir el archivo.')
      const destino = rutaConDueno(usuarioId, `${carpeta}/video.${extensionDe(archivo.name)}`)
      // rutaConDueno es idempotente: destino ya viene envuelta, este segundo
      // paso solo deja explícito en la propia llamada que nunca se sube sin dueño.
      await subirArchivo(rutaConDueno(usuarioId, destino), archivo)
      onSubido(destino)
    } catch {
      setError('No se pudo subir el vídeo.')
    } finally {
      setSubiendo(false)
    }
  }

  return (
    <div className="campo-foto">
      <span className="etiqueta-campo-foto">Vídeo</span>
      {urlVista && (
        <video src={urlVista} controls className="miniatura-foto-pequena" style={{ maxWidth: '100%' }} />
      )}
      <CampoArchivo accept={{ 'video/*': [] }} disabled={subiendo} onArchivo={handleArchivo} />
      {ruta && (
        <button type="button" className="boton-enlace" onClick={onEliminar}>
          Eliminar
        </button>
      )}
      {subiendo && <span className="nota-campo">Subiendo...</span>}
      {error && <p className="mensaje-error">{error}</p>}
    </div>
  )
}

interface Props {
  panel: string
  // Base de las rutas de subida de fotos/vídeo (normalmente el id del vehículo).
  carpetaId: string
  valorInicial: PiezaGolpes | null
  // Panel "Otro": el nombre lo escribe el usuario (aparece en el PDF).
  nombreEditable?: boolean
  // Comisión (%) por defecto del perfil para un cambio de pieza.
  comisionPorDefecto?: number
  onGuardar: (pieza: PiezaGolpes) => void
  onCerrar: () => void
}

export function ModalGolpesColisiones({
  panel,
  carpetaId,
  valorInicial,
  nombreEditable = false,
  comisionPorDefecto = 0,
  onGuardar,
  onCerrar,
}: Props) {
  const [golpes, setGolpes] = useState<GolpeEdit[]>(() =>
    valorInicial && valorInicial.golpes.length > 0
      ? valorInicial.golpes.map(aEdit)
      : [golpeVacio()]
  )
  const [nombre, setNombre] = useState(valorInicial?.panel ?? panel)
  const [esCambioPieza, setEsCambioPieza] = useState(valorInicial?.esCambioPieza ?? false)
  const [piezaCoste, setPiezaCoste] = useState(valorInicial?.piezaCoste ?? 0)
  const [piezaComisionPct, setPiezaComisionPct] = useState(
    valorInicial?.piezaComisionPct ?? comisionPorDefecto
  )

  function actualizar<K extends keyof GolpeEdit>(i: number, campo: K, valor: GolpeEdit[K]) {
    setGolpes((prev) => prev.map((g, idx) => (idx === i ? { ...g, [campo]: valor } : g)))
  }

  // El tamaño manda sobre el nivel: al cambiarlo, el nivel vuelve al que le
  // corresponde y deja de estar "tocado a mano". Sin esto, un golpe que ya venía
  // guardado (aEdit lo marca como manual) conservaba el nivel viejo aunque se
  // cambiara el tamaño, y el precio no se movía.
  function cambiarTamano(i: number, tamano: TamanoGolpe) {
    setGolpes((prev) =>
      prev.map((g, idx) =>
        idx === i
          ? { ...g, tamano, nivel: calcularNivelSugerido({ tamano }), nivelManual: false }
          : g
      )
    )
  }

  function actualizarExtra<K extends keyof ExtrasGolpe>(i: number, campo: K, valor: ExtrasGolpe[K]) {
    setGolpes((prev) =>
      prev.map((g, idx) => (idx === i ? { ...g, extras: { ...g.extras, [campo]: valor } } : g))
    )
  }

  async function quitarMedia(i: number, campo: 'foto1Url' | 'foto2Url' | 'videoUrl') {
    const ruta = golpes[i]?.[campo]
    if (ruta) {
      try {
        await borrarArchivo(ruta)
      } catch {
        // Se ignora: aunque no se borre del bucket, se desvincula del golpe.
      }
    }
    actualizar(i, campo, null)
  }

  function anadirGolpe() {
    setGolpes((prev) => [...prev, golpeVacio()])
  }

  function quitarGolpe(i: number) {
    setGolpes((prev) => prev.filter((_, idx) => idx !== i))
  }

  const subtotalPieza = esCambioPieza
    ? subtotalCambioPieza(piezaCoste, piezaComisionPct)
    : golpes.reduce((acc, g) => acc + subtotalDe(g), 0)

  function guardar() {
    if (esCambioPieza) {
      onGuardar({
        panel: nombreEditable ? nombre.trim() : panel,
        golpes: [],
        subtotal: subtotalPieza,
        esCambioPieza: true,
        piezaCoste,
        piezaComisionPct,
      })
      return
    }
    const golpesFinales: Golpe[] = golpes.map((g) => {
      const nivel = nivelDe(g)
      return {
        id: g.id,
        tamano: g.tamano,
        intensidad: g.intensidad,
        desmontaje: g.desmontaje,
        nivel,
        horasAdicionales: g.horasAdicionales,
        precioManual: g.precioManual,
        extras: g.extras,
        foto1Url: g.foto1Url,
        foto2Url: g.foto2Url,
        videoUrl: g.videoUrl,
        subtotal: subtotalDe(g),
      }
    })
    onGuardar({
      panel: nombreEditable ? nombre.trim() : panel,
      golpes: golpesFinales,
      subtotal: subtotalPieza,
    })
  }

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
            checked={esCambioPieza}
            onChange={(e) => setEsCambioPieza(e.target.checked)}
          />
          Cambiar pieza (servicio externo)
        </label>

        {esCambioPieza && (
          <div className="grid-campos">
            <label>
              Coste de la pieza (€)
              <input
                type="number"
                min={0}
                step="0.01"
                value={piezaCoste}
                onChange={(e) => setPiezaCoste(Number(e.target.value))}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <label>
              Comisión (%)
              <input
                type="number"
                min={0}
                step="0.1"
                value={piezaComisionPct}
                onChange={(e) => setPiezaComisionPct(Number(e.target.value))}
                onFocus={(e) => e.target.select()}
              />
            </label>
          </div>
        )}

        {!esCambioPieza &&
          golpes.map((g, i) => {
          const nivelSugerido = calcularNivelSugerido({ tamano: g.tamano })
          const nivel = nivelDe(g)
          return (
            <fieldset key={i}>
              <legend>
                Golpe {i + 1} — {formatearEuros(subtotalDe(g))}
              </legend>

              <label>
                Tamaño del golpe
                <Desplegable
                  valor={g.tamano}
                  onCambiar={(v) => cambiarTamano(i, v as TamanoGolpe)}
                  opciones={TAMANOS}
                />
              </label>

              <label>
                Intensidad
                <Desplegable
                  valor={g.intensidad}
                  onCambiar={(v) => actualizar(i, 'intensidad', v as Intensidad)}
                  opciones={[
                    { valor: 'leve', etiqueta: 'Leve (+0%)' },
                    { valor: 'normal', etiqueta: 'Normal (+0%)' },
                    { valor: 'clavado', etiqueta: 'Clavado (+15%)' },
                    { valor: 'dificultad_extraordinaria', etiqueta: 'Dificultad extraordinaria (+20%)' },
                  ]}
                />
              </label>

              <label>
                Desmontaje
                <Desplegable
                  valor={g.desmontaje}
                  onCambiar={(v) => actualizar(i, 'desmontaje', v as DesmontajeNivel)}
                  opciones={DESMONTAJES}
                />
                {g.desmontaje !== 'ninguno' && (
                  <span className="nota-campo">
                    Incluye {formatearEuros(precioDesmontaje(g.desmontaje))} de desmontaje (mano de
                    obra) dentro del precio del golpe
                  </span>
                )}
              </label>

              <label>
                Nivel (sugerido: N{nivelSugerido})
                <Desplegable
                  valor={String(nivel)}
                  onCambiar={(v) => {
                    actualizar(i, 'nivel', Number(v) as Nivel)
                    actualizar(i, 'nivelManual', true)
                  }}
                  opciones={NIVELES}
                />
                <span className="nota-campo">Cambia el nivel a mano si el tiempo lo pide.</span>
              </label>

              {nivel === NIVEL_HORAS_EXTRA && (
                <label>
                  Horas estimadas por encima de 4,5 h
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
                    ALU (+25%)
                  </label>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.gprOnly}
                      onChange={(e) => {
                        // GPR only y Solo varilla son excluyentes.
                        actualizarExtra(i, 'gprOnly', e.target.checked)
                        if (e.target.checked) actualizarExtra(i, 'soloVarilla', false)
                      }}
                    />
                    GPR only (+20%)
                  </label>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.soloVarilla}
                      onChange={(e) => {
                        actualizarExtra(i, 'soloVarilla', e.target.checked)
                        if (e.target.checked) actualizarExtra(i, 'gprOnly', false)
                      }}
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
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.ptp}
                      onChange={(e) => actualizarExtra(i, 'ptp', e.target.checked)}
                    />
                    PTP · Push to paint (−15%)
                  </label>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={g.extras.rsv}
                      onChange={(e) => actualizarExtra(i, 'rsv', e.target.checked)}
                    />
                    RSV · Reserva de pintura
                  </label>
                </div>
                <label>
                  Línea / nervio afectado
                  <Desplegable
                    valor={g.extras.lineaNervio}
                    onCambiar={(v) => actualizarExtra(i, 'lineaNervio', v as LineaNervio)}
                    opciones={[
                      { valor: 'ninguno', etiqueta: 'Ninguno' },
                      { valor: 'leve', etiqueta: 'Leve (+5%)' },
                      { valor: 'medio', etiqueta: 'Medio (+10%)' },
                      { valor: 'grave', etiqueta: 'Grave (+15%)' },
                    ]}
                  />
                </label>
                <p className="nota-campo">
                  Extras: +{porcentajeExtras(g.extras) + porcentajeIntensidad(g.intensidad)}%
                  {porcentajeIntensidad(g.intensidad) > 0 &&
                    ` (incluye +${porcentajeIntensidad(g.intensidad)}% de intensidad)`}
                </p>
              </fieldset>

              <fieldset>
                <legend>Fotos y vídeo</legend>
                <div className="fotos-coche">
                  <CampoFoto
                    label="Foto 1"
                    ruta={g.foto1Url}
                    carpetaBase="presupuestos"
                    carpetaId={`${carpetaId}/golpes/${g.id}`}
                    nombreArchivo="foto1"
                    onSubido={(r) => actualizar(i, 'foto1Url', r)}
                    onEliminar={() => quitarMedia(i, 'foto1Url')}
                  />
                  <CampoFoto
                    label="Foto 2"
                    ruta={g.foto2Url}
                    carpetaBase="presupuestos"
                    carpetaId={`${carpetaId}/golpes/${g.id}`}
                    nombreArchivo="foto2"
                    onSubido={(r) => actualizar(i, 'foto2Url', r)}
                    onEliminar={() => quitarMedia(i, 'foto2Url')}
                  />
                  <CampoVideoGolpe
                    ruta={g.videoUrl}
                    carpeta={`presupuestos/${carpetaId}/golpes/${g.id}`}
                    onSubido={(r) => actualizar(i, 'videoUrl', r)}
                    onEliminar={() => quitarMedia(i, 'videoUrl')}
                  />
                </div>
              </fieldset>

              {golpes.length > 1 && (
                <button type="button" className="boton-secundario" onClick={() => quitarGolpe(i)}>
                  Quitar golpe
                </button>
              )}
            </fieldset>
          )
        })}

        {!esCambioPieza && (
          <button type="button" className="boton-secundario" onClick={anadirGolpe}>
            + Añadir otro golpe
          </button>
        )}

        <p className="nota-campo">
          Subtotal de la pieza: <strong>{formatearEuros(subtotalPieza)}</strong>
        </p>

        <div className="acciones-lista">
          <button
            type="button"
            disabled={
              (!esCambioPieza && golpes.length === 0) || (nombreEditable && !nombre.trim())
            }
            onClick={guardar}
          >
            Guardar pieza
          </button>
          <button
            type="button"
            className="boton-secundario"
            onClick={() => {
              // En modo cambio de pieza, Cancelar vuelve a los golpes de la pieza
              // (conservando lo introducido), no cierra el modal.
              if (esCambioPieza) setEsCambioPieza(false)
              else onCerrar()
            }}
          >
            Cancelar
          </button>
        </div>
      </div>
    </Modal>
  )
}
