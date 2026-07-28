import { useEffect, useRef, useState } from 'react'
import { Desplegable } from './Desplegable'
import { supabase } from '../lib/supabaseClient'
import { uuid } from '../lib/uuid'
import { useAuth } from '../contexts/AuthContext'
import { formatearEuros } from '../lib/calculo'
import { GRUPOS_PANELES, PANELES_CON_ID } from '../lib/paneles'
import { ModalDanosPanel, subtotalCambioPieza, type DanosPanel } from './ModalDanosPanel'
import { ModalGolpesColisiones, subtotalGolpe, type Golpe, type PiezaGolpes } from './ModalGolpesColisiones'
import { PanelServicios, subtotalServicio, type LineaServicio } from './PanelServicios'
import { normalizarTamano, type ExtrasGolpe } from '../lib/precioGolpes'
import { Modal } from './Modal'
import {
  calcularSubtotalPanel,
  horasPorPanel,
  type FactoresValor,
  type FilaMatriz,
} from '../lib/precioMatriz'
import type { Presupuesto, PresupuestoLinea, Descuento, Servicio } from '../lib/tipos'

// Reconstruye el id único (vista::nombre) de cada línea guardada a partir de
// su nombre de panel. "Tapa de combustible o carga" existe en los 2
// laterales con el mismo nombre; ante esa ambigüedad se usa la primera
// coincidencia (lateral izquierdo) — no afecta a los datos ya guardados,
// solo a en qué botón del grid aparece al reabrir para editar.
function idDePanel(nombre: string): string {
  return PANELES_CON_ID.find((p) => p.nombre === nombre)?.id ?? nombre
}

function lineaADano(l: PresupuestoLinea): DanosPanel {
  return {
    panel: l.panel,
    golpesS: l.golpes_s,
    golpesM: l.golpes_m,
    golpesL: l.golpes_l,
    golpesXl: l.golpes_xl,
    aluminum: l.factor_aluminum,
    pushToPaint: l.factor_push_to_paint,
    pegamento: l.factor_pegamento,
    rsv: l.rsv ?? false,
    esCambioPieza: l.es_cambio_pieza ?? false,
    piezaCoste: l.pieza_coste ?? 0,
    piezaComisionPct: l.pieza_comision_pct ?? 0,
  }
}

function lineaAGolpe(l: PresupuestoLinea): Golpe {
  const golpe = {
    id: uuid(),
    tamano: normalizarTamano(l.tamano),
    // Compatibilidad con líneas antiguas sin intensidad: se deriva del booleano clavado.
    intensidad: (l.intensidad ?? (l.clavado ? 'clavado' : 'normal')) as Golpe['intensidad'],
    desmontaje: (l.desmontaje ?? 'ninguno') as Golpe['desmontaje'],
    nivel: (l.nivel ?? 1) as Golpe['nivel'],
    horasAdicionales: l.horas_adicionales ?? 0,
    precioManual: l.precio_manual,
    extras: {
      aluminio: l.extra_aluminio ?? false,
      lineaNervio: (l.extra_linea_nervio ?? 'ninguno') as ExtrasGolpe['lineaNervio'],
      gprOnly: l.extra_gpr_only ?? false,
      soloVarilla: l.extra_solo_varilla ?? false,
      estirado: l.extra_estirado ?? false,
      accesoTecnico: l.extra_acceso_tecnico ?? false,
      dobleChapa: l.extra_doble_chapa ?? false,
      aislamientoAcustico: l.extra_aislamiento_acustico ?? false,
      ptp: l.extra_ptp ?? false,
      rsv: l.rsv ?? false,
    },
    foto1Url: l.foto1_url,
    foto2Url: l.foto2_url,
    videoUrl: l.video_url,
  }
  return { ...golpe, subtotal: subtotalGolpe(golpe) }
}

// Las líneas de golpes/colisiones (una por golpe) se agrupan por pieza (panel).
// Una línea de cambio de pieza es su propia pieza (sin golpes).
function agruparPiezas(lineas: PresupuestoLinea[]): Record<string, PiezaGolpes> {
  const piezas: Record<string, PiezaGolpes> = {}
  for (const l of lineas) {
    const id = idDePanel(l.panel)
    if (l.es_cambio_pieza) {
      piezas[id] = {
        panel: l.panel,
        golpes: [],
        subtotal: l.subtotal_panel,
        esCambioPieza: true,
        piezaCoste: l.pieza_coste ?? 0,
        piezaComisionPct: l.pieza_comision_pct ?? 0,
      }
      continue
    }
    if (l.nivel == null) continue
    const golpe = lineaAGolpe(l)
    if (piezas[id]) {
      piezas[id].golpes.push(golpe)
      piezas[id].subtotal += golpe.subtotal
    } else {
      piezas[id] = { panel: l.panel, golpes: [golpe], subtotal: golpe.subtotal }
    }
  }
  return piezas
}

interface Props {
  presupuesto: Presupuesto
  lineasIniciales: PresupuestoLinea[]
  onGuardado: (presupuesto: Presupuesto) => void
  onCerrar: () => void
  // Nombre de panel a abrir directamente al montar (al pulsar una pieza del
  // esquema del coche). Se resuelve a su id vista::nombre.
  panelInicial?: string | null
}

export function EditarPresupuestoModal({
  presupuesto,
  lineasIniciales,
  onGuardado,
  onCerrar,
  panelInicial = null,
}: Props) {
  const { profile } = useAuth()
  const [matriz, setMatriz] = useState<FilaMatriz[]>([])
  const esGranizo = presupuesto.tipo_trabajo === 'Granizo'
  const esOtrosServicios = presupuesto.tipo_trabajo === 'Otros servicios'
  const [catalogoServicios, setCatalogoServicios] = useState<Servicio[]>([])
  const [lineasServicio, setLineasServicio] = useState<LineaServicio[]>(() =>
    esOtrosServicios
      ? lineasIniciales
          .filter((l) => l.es_servicio)
          .map((l) => ({
            titulo: l.servicio_titulo ?? l.panel,
            descripcion: l.servicio_descripcion ?? '',
            precioUnitario: l.servicio_precio_unitario ?? 0,
            cantidad: l.servicio_cantidad ?? 1,
          }))
      : []
  )
  const [horasExtra, setHorasExtra] = useState(presupuesto.horas_extra ?? 0)
  const [precioHoraExtra, setPrecioHoraExtra] = useState(
    presupuesto.precio_hora_extra || profile?.tarifa_hora || 80
  )
  // El tipo del presupuesto decide a qué mapa va cada línea: las de cambio de
  // pieza tienen nivel null igual que las de granizo, así que hay que routear por
  // tipo, no por nivel.
  const [danos, setDanos] = useState<Record<string, DanosPanel>>(() => {
    const inicial: Record<string, DanosPanel> = {}
    if (esGranizo) {
      for (const l of lineasIniciales) inicial[idDePanel(l.panel)] = lineaADano(l)
    }
    return inicial
  })
  const [golpes, setGolpes] = useState<Record<string, PiezaGolpes>>(() =>
    esGranizo ? {} : agruparPiezas(lineasIniciales)
  )
  // Paneles "Otro" (nombrados a mano): su id no está en PANELES_CON_ID. Se
  // reconstruyen de las líneas guardadas y se pueden añadir nuevos.
  const [otrosIds, setOtrosIds] = useState<string[]>(() => {
    const set = new Set<string>()
    for (const l of lineasIniciales) {
      const id = idDePanel(l.panel)
      if (!PANELES_CON_ID.some((p) => p.id === id)) set.add(id)
    }
    return [...set]
  })
  const [panelAbierto, setPanelAbierto] = useState<string | null>(null)
  // Abrir directamente la pieza pulsada en el esquema. Tras el montaje (no en el
  // estado inicial) para que su modal quede por encima de este, no detrás.
  useEffect(() => {
    if (!panelInicial) return
    const id = PANELES_CON_ID.find((p) => p.nombre === panelInicial)?.id
    if (id) setPanelAbierto(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [desmontaje, setDesmontaje] = useState(presupuesto.total_desmontaje)
  const [descuentoPct, setDescuentoPct] = useState(presupuesto.descuento_pct)
  const [descuentos, setDescuentos] = useState<Descuento[]>([])
  const [descuentoOficialId, setDescuentoOficialId] = useState<string | null>(
    presupuesto.descuento_oficial_id
  )
  // La tarifa que se edita es la del presupuesto, no la del perfil: un
  // presupuesto viejo debe seguir cuadrando con la tarifa a la que se hizo.
  const [tarifaHora, setTarifaHora] = useState(presupuesto.tarifa_hora)
  const [guardando, setGuardando] = useState(false)
  const guardandoRef = useRef(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('precio_matriz')
      .select('*')
      .then(({ data }) => setMatriz((data ?? []) as FilaMatriz[]))
  }, [])

  useEffect(() => {
    supabase
      .from('descuentos')
      .select('*')
      .order('nombre', { ascending: true })
      .then(({ data }) => setDescuentos((data ?? []) as Descuento[]))
  }, [])

  useEffect(() => {
    supabase
      .from('servicios')
      .select('*')
      .order('titulo', { ascending: true })
      .then(({ data }) => setCatalogoServicios((data ?? []) as Servicio[]))
  }, [])

  const factoresValor: FactoresValor = {
    aluminum: profile?.factor_aluminum ?? 1.25,
    pushToPaint: profile?.factor_push_to_paint ?? 0.85,
    pegamento: profile?.factor_pegamento ?? 1.15,
  }

  const lineasGranizo = Object.values(danos)
  const subtotales = lineasGranizo.map((l) =>
    l.esCambioPieza
      ? subtotalCambioPieza(l.piezaCoste, l.piezaComisionPct)
      : calcularSubtotalPanel(
          matriz,
          { s: l.golpesS, m: l.golpesM, l: l.golpesL, xl: l.golpesXl },
          { aluminum: l.aluminum, pushToPaint: l.pushToPaint, pegamento: l.pegamento },
          factoresValor,
          tarifaHora
        )
  )
  const piezasGolpes = Object.values(golpes)

  const totalServicios =
    lineasServicio.reduce((a, l) => a + subtotalServicio(l), 0) + horasExtra * precioHoraExtra
  const totalPresupuesto = esOtrosServicios
    ? totalServicios
    : esGranizo
      ? subtotales.reduce((a, b) => a + b, 0)
      : piezasGolpes.reduce((a, p) => a + p.subtotal, 0)
  const totalBruto = totalPresupuesto + desmontaje
  const descuentoOficial = descuentos.find((d) => d.id === descuentoOficialId) ?? null
  // Ninguno = 0. Elegido pero lista aún sin cargar = el snapshot guardado.
  const descuentoOficialPct =
    descuentoOficialId == null
      ? 0
      : descuentoOficial?.porcentaje ?? presupuesto.descuento_oficial_pct
  const descuentoPctTotal = descuentoPct + descuentoOficialPct
  const importeDescuento = totalBruto * (descuentoPctTotal / 100)
  const totalFacturar = totalBruto - importeDescuento
  const totalHoras = esGranizo
    ? lineasGranizo.reduce(
        (acc, l) =>
          acc +
          horasPorPanel(matriz, 'S', l.golpesS) +
          horasPorPanel(matriz, 'M', l.golpesM) +
          horasPorPanel(matriz, 'L', l.golpesL) +
          horasPorPanel(matriz, 'XL', l.golpesXl),
        0
      )
    : 0

  const esOtro = (id: string) => !PANELES_CON_ID.some((p) => p.id === id)

  function nombreDelPanel(id: string): string {
    if (esOtro(id)) return danos[id]?.panel ?? golpes[id]?.panel ?? ''
    return PANELES_CON_ID.find((p) => p.id === id)?.nombre ?? ''
  }

  function anadirOtroPanel() {
    const id = `otro::${uuid()}`
    setOtrosIds((prev) => [...prev, id])
    setPanelAbierto(id)
  }

  function cerrarModalPanel() {
    const id = panelAbierto
    setPanelAbierto(null)
    if (id && esOtro(id) && !danos[id] && !golpes[id]) {
      setOtrosIds((prev) => prev.filter((x) => x !== id))
    }
  }

  function quitarOtroPanel(id: string) {
    setOtrosIds((prev) => prev.filter((x) => x !== id))
    setDanos((prev) => {
      const s = { ...prev }
      delete s[id]
      return s
    })
    setGolpes((prev) => {
      const s = { ...prev }
      delete s[id]
      return s
    })
  }

  function guardarDano(datosDano: DanosPanel) {
    if (panelAbierto) setDanos((prev) => ({ ...prev, [panelAbierto]: datosDano }))
    setPanelAbierto(null)
  }

  function quitarPieza(id: string) {
    setGolpes((prev) => {
      const siguiente = { ...prev }
      delete siguiente[id]
      return siguiente
    })
    if (esOtro(id)) setOtrosIds((prev) => prev.filter((x) => x !== id))
  }

  function guardarGolpe(pieza: PiezaGolpes) {
    if (panelAbierto) {
      setGolpes((prev) => {
        const siguiente = { ...prev }
        // Una pieza sin golpes se quita... salvo que sea un cambio de pieza (que
        // no tiene golpes por definición).
        if (pieza.golpes.length === 0 && !pieza.esCambioPieza) delete siguiente[panelAbierto]
        else siguiente[panelAbierto] = pieza
        return siguiente
      })
    }
    setPanelAbierto(null)
  }

  // Candado síncrono contra el doble clic: `guardando` es estado y no frena dos
  // clics en el mismo tick.
  async function handleGuardar() {
    if (guardandoRef.current) return
    guardandoRef.current = true
    setGuardando(true)
    try {
      await guardarCambios()
    } finally {
      guardandoRef.current = false
      setGuardando(false)
    }
  }

  async function guardarCambios() {
    setError(null)

    const filas: Record<string, unknown>[] = esOtrosServicios
      ? lineasServicio.map((l) => ({
          presupuesto_id: presupuesto.id,
          panel: l.titulo,
          es_servicio: true,
          servicio_titulo: l.titulo,
          servicio_descripcion: l.descripcion || null,
          servicio_cantidad: l.cantidad,
          servicio_precio_unitario: l.precioUnitario,
          subtotal_panel: subtotalServicio(l),
        }))
      : esGranizo
      ? lineasGranizo.map((l, i) => ({
          presupuesto_id: presupuesto.id,
          panel: l.panel,
          golpes_s: l.golpesS,
          golpes_m: l.golpesM,
          golpes_l: l.golpesL,
          golpes_xl: l.golpesXl,
          factor_aluminum: l.aluminum,
          factor_push_to_paint: l.pushToPaint,
          factor_pegamento: l.pegamento,
          rsv: l.rsv,
          es_cambio_pieza: l.esCambioPieza,
          pieza_coste: l.esCambioPieza ? l.piezaCoste : null,
          pieza_comision_pct: l.esCambioPieza ? l.piezaComisionPct : null,
          subtotal_panel: subtotales[i],
        }))
      : piezasGolpes.flatMap((p): Record<string, unknown>[] =>
          p.esCambioPieza
            ? [
                {
                  presupuesto_id: presupuesto.id,
                  panel: p.panel,
                  es_cambio_pieza: true,
                  pieza_coste: p.piezaCoste ?? 0,
                  pieza_comision_pct: p.piezaComisionPct ?? 0,
                  subtotal_panel: p.subtotal,
                },
              ]
            : p.golpes.map((g) => ({
                presupuesto_id: presupuesto.id,
                panel: p.panel,
                nivel: g.nivel,
                tamano: g.tamano,
                intensidad: g.intensidad,
                desmontaje: g.desmontaje,
                horas_adicionales: g.horasAdicionales,
                precio_manual: g.precioManual,
                extra_aluminio: g.extras.aluminio,
                extra_linea_nervio:
                  g.extras.lineaNervio === 'ninguno' ? null : g.extras.lineaNervio,
                extra_gpr_only: g.extras.gprOnly,
                extra_solo_varilla: g.extras.soloVarilla,
                extra_estirado: g.extras.estirado,
                extra_acceso_tecnico: g.extras.accesoTecnico,
                extra_doble_chapa: g.extras.dobleChapa,
                extra_aislamiento_acustico: g.extras.aislamientoAcustico,
                extra_ptp: g.extras.ptp,
                rsv: g.extras.rsv,
                foto1_url: g.foto1Url,
                foto2_url: g.foto2Url,
                video_url: g.videoUrl,
                subtotal_panel: g.subtotal,
              }))
        )

    // Insertar las líneas nuevas ANTES de borrar las viejas: si el insert falla
    // (p. ej. un desajuste de esquema), el desglose actual sigue intacto y no se
    // pierde nada. Antes se borraba primero y un insert fallido dejaba el
    // presupuesto sin daños.
    if (filas.length > 0) {
      const { error: errorInsert } = await supabase.from('presupuesto_lineas').insert(filas)
      if (errorInsert) {
        setError('No se pudieron guardar los daños (no se ha borrado nada): ' + errorInsert.message)
        return
      }
    }

    // Ya insertadas las nuevas, borrar solo las que había al abrir (por id).
    const idsViejos = lineasIniciales.map((l) => l.id)
    if (idsViejos.length > 0) {
      await supabase.from('presupuesto_lineas').delete().in('id', idsViejos)
    }

    const { error: errorUpdate } = await supabase
      .from('presupuestos')
      .update({
        tarifa_hora: tarifaHora,
        total_horas: totalHoras,
        total_desmontaje: desmontaje,
        horas_extra: esOtrosServicios ? horasExtra : 0,
        precio_hora_extra: esOtrosServicios ? precioHoraExtra : 0,
        total_presupuesto: totalPresupuesto,
        descuento_pct: descuentoPct,
        descuento_oficial_id: descuentoOficialId,
        descuento_oficial_pct: descuentoOficialPct,
        total_facturar: totalFacturar,
        // El PDF guardado deja de reflejar el presupuesto; se regenera del snapshot
        // bajo demanda al compartir.
        pdf_path: null,
      })
      .eq('id', presupuesto.id)

    if (errorUpdate) {
      setError('Los daños se guardaron, pero no se pudo actualizar el total: ' + errorUpdate.message)
      return
    }

    onGuardado({
      ...presupuesto,
      tarifa_hora: tarifaHora,
      total_horas: totalHoras,
      total_desmontaje: desmontaje,
      horas_extra: esOtrosServicios ? horasExtra : 0,
      precio_hora_extra: esOtrosServicios ? precioHoraExtra : 0,
      total_presupuesto: totalPresupuesto,
      descuento_pct: descuentoPct,
      descuento_oficial_id: descuentoOficialId,
      descuento_oficial_pct: descuentoOficialPct,
      total_facturar: totalFacturar,
    })
  }

  return (
    <Modal titulo="Editar presupuesto" onCerrar={onCerrar}>
      <div className="formulario-ficha">
        <div className="precio-destacado">
          <span>Total sin impuestos</span>
          <strong>{formatearEuros(totalFacturar)}</strong>
        </div>

        {esOtrosServicios ? (
          <PanelServicios
            catalogo={catalogoServicios}
            lineas={lineasServicio}
            onCambiarLineas={setLineasServicio}
            horasExtra={horasExtra}
            precioHoraExtra={precioHoraExtra}
            onCambiarHorasExtra={setHorasExtra}
            onCambiarPrecioHoraExtra={setPrecioHoraExtra}
          />
        ) : (
        <div className="grupos-paneles">
          {GRUPOS_PANELES.map((grupo) => (
            <div key={grupo.vista} className="grupo-paneles">
              <h3>{grupo.vista}</h3>
              <div className="grid-paneles">
                {grupo.paneles.map((nombre) => {
                  const id = `${grupo.vista}::${nombre}`
                  const d = danos[id]
                  const g = golpes[id]
                  const activo = esGranizo ? !!d : !!g
                  return (
                    <div key={id} className="panel-celda">
                    <button
                      type="button"
                      className={activo ? 'panel-boton activo' : 'panel-boton'}
                      onClick={() => setPanelAbierto(id)}
                    >
                      <span>{nombre}</span>
                      {esGranizo && d && (
                        <span className="nota-campo">
                          {d.esCambioPieza
                            ? `Cambio de pieza · ${formatearEuros(
                                subtotalCambioPieza(d.piezaCoste, d.piezaComisionPct)
                              )}`
                            : formatearEuros(
                                calcularSubtotalPanel(
                                  matriz,
                                  { s: d.golpesS, m: d.golpesM, l: d.golpesL, xl: d.golpesXl },
                                  { aluminum: d.aluminum, pushToPaint: d.pushToPaint, pegamento: d.pegamento },
                                  factoresValor,
                                  tarifaHora
                                )
                              )}
                        </span>
                      )}
                      {!esGranizo && g && (
                        <span className="nota-campo">
                          {g.golpes.length} {g.golpes.length === 1 ? 'golpe' : 'golpes'} ·{' '}
                          {formatearEuros(g.subtotal)}
                        </span>
                      )}
                    </button>
                    {!esGranizo && g && (
                      <button
                        type="button"
                        className="panel-quitar"
                        aria-label="Quitar pieza"
                        title="Quitar pieza"
                        onClick={() => quitarPieza(id)}
                      >
                        ×
                      </button>
                    )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}

          <div className="grupo-paneles">
            <h3>Otros</h3>
            <div className="grid-paneles">
              {otrosIds.map((id) => {
                const d = danos[id]
                const g = golpes[id]
                const activo = esGranizo ? !!d : !!g
                return (
                  <div key={id} className="panel-celda">
                    <button
                      type="button"
                      className={activo ? 'panel-boton activo' : 'panel-boton'}
                      onClick={() => setPanelAbierto(id)}
                    >
                      <span>{nombreDelPanel(id) || 'Otro'}</span>
                      {esGranizo && d && (
                        <span className="nota-campo">
                          {d.esCambioPieza
                            ? `Cambio de pieza · ${formatearEuros(
                                subtotalCambioPieza(d.piezaCoste, d.piezaComisionPct)
                              )}`
                            : formatearEuros(
                                calcularSubtotalPanel(
                                  matriz,
                                  { s: d.golpesS, m: d.golpesM, l: d.golpesL, xl: d.golpesXl },
                                  { aluminum: d.aluminum, pushToPaint: d.pushToPaint, pegamento: d.pegamento },
                                  factoresValor,
                                  tarifaHora
                                )
                              )}
                        </span>
                      )}
                      {!esGranizo && g && (
                        <span className="nota-campo">
                          {g.golpes.length} {g.golpes.length === 1 ? 'golpe' : 'golpes'} ·{' '}
                          {formatearEuros(g.subtotal)}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      className="panel-quitar"
                      aria-label="Quitar panel"
                      title="Quitar panel"
                      onClick={() => quitarOtroPanel(id)}
                    >
                      ×
                    </button>
                  </div>
                )
              })}
              <button type="button" className="panel-boton" onClick={anadirOtroPanel}>
                <span>+ Otro panel</span>
              </button>
            </div>
          </div>
        </div>
        )}

        {esGranizo && (
          <fieldset>
            <legend>Tarifa</legend>
            <label>
              Precio por hora (€)
              <input
                type="number"
                step="0.01"
                min={0}
                value={tarifaHora}
                onChange={(e) => setTarifaHora(Number(e.target.value))}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <p className="nota-campo">
              Los precios de todos los paneles se recalculan al cambiarla.
            </p>
          </fieldset>
        )}

        <fieldset>
          <legend>Desmontaje</legend>
          <label>
            Importe (€)
            <input
              type="number"
              step="0.01"
              min={0}
              value={desmontaje}
              onChange={(e) => setDesmontaje(Number(e.target.value))}
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>Descuento</legend>
          <p className="nota-campo">Se aplica después de los extras técnicos.</p>
          <label>
            Descuentos oficiales
            <Desplegable
              valor={descuentoOficialId ?? ''}
              onCambiar={(v) => setDescuentoOficialId(v || null)}
              placeholder="Ninguno"
              opciones={[
                { valor: '', etiqueta: 'Ninguno' },
                ...descuentos.map((d) => ({
                  valor: d.id,
                  etiqueta: `${d.nombre} (−${d.porcentaje}%)`,
                })),
              ]}
            />
          </label>
          <label>
            Descuento adicional (%)
            <input
              type="number"
              step="1"
              min={0}
              max={100}
              value={descuentoPct}
              onChange={(e) => setDescuentoPct(Number(e.target.value))}
              onFocus={(e) => e.target.select()}
            />
          </label>
          {descuentoPctTotal > 0 && (
            <p className="nota-campo">
              Descuento total {descuentoPctTotal}%: -{formatearEuros(importeDescuento)}
            </p>
          )}
        </fieldset>

        {error && <p className="mensaje-error">{error}</p>}

        <div className="acciones-lista">
          <button type="button" disabled={guardando} onClick={handleGuardar}>
            {guardando ? 'Guardando...' : 'Guardar cambios'}
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </div>

      {panelAbierto && esGranizo && (
        <ModalDanosPanel
          panel={nombreDelPanel(panelAbierto)}
          nombreEditable={esOtro(panelAbierto)}
          comisionPorDefecto={profile?.comision_pieza_pct ?? 0}
          matriz={matriz}
          factoresValor={factoresValor}
          tarifaHora={tarifaHora}
          valorInicial={danos[panelAbierto] ?? null}
          onGuardar={guardarDano}
          onCerrar={cerrarModalPanel}
        />
      )}
      {panelAbierto && !esGranizo && (
        <ModalGolpesColisiones
          panel={nombreDelPanel(panelAbierto)}
          nombreEditable={esOtro(panelAbierto)}
          comisionPorDefecto={profile?.comision_pieza_pct ?? 0}
          carpetaId={presupuesto.vehiculo_id}
          valorInicial={golpes[panelAbierto] ?? null}
          onGuardar={guardarGolpe}
          onCerrar={cerrarModalPanel}
        />
      )}
    </Modal>
  )
}
