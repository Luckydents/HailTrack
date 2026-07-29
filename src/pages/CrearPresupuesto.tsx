import { useEffect, useRef, useState } from 'react'
import { Desplegable } from '../components/Desplegable'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { uuid } from '../lib/uuid'
import { formatearEuros } from '../lib/calculo'
import { useAuth } from '../contexts/AuthContext'
import { CamposDatosVehiculo } from '../components/CamposDatosVehiculo'
import { CampoFotoLateralPendiente } from '../components/CampoFotoLateralPendiente'
import { CampoArchivo } from '../components/CampoArchivo'
import { SelectorColaboradora } from '../components/SelectorColaboradora'
import { SelectorEmpresaOColaboradora } from '../components/SelectorEmpresaOColaboradora'
import { ModalDanosPanel, subtotalCambioPieza, type DanosPanel } from '../components/ModalDanosPanel'
import { ModalGolpesColisiones, type PiezaGolpes } from '../components/ModalGolpesColisiones'
import { PanelServicios, subtotalServicio, type LineaServicio } from '../components/PanelServicios'
import {
  exportarPresupuestoPdf,
  previsualizarPresupuestoPdf,
  archivoPresupuestoPdf,
} from '../lib/exportarPresupuestoPdf'
import { PdfPreviewModal } from '../components/PdfPreviewModal'
import { Modal } from '../components/Modal'
import { extraerDatosCoche } from '../lib/extraerDatosCoche'
import { subirArchivo, extensionDe, rutaConDueno } from '../lib/storage'
import { separarVehiculo } from '../lib/fichaReparacion'
import {
  reparacionVacia,
  type ReparacionFormulario,
  type Entidad,
  type Presupuesto,
  type PresupuestoLinea,
  type CategoriaAdjunto,
  type Descuento,
  type Servicio,
  type ColaboracionConContraparte,
} from '../lib/tipos'
import {
  calcularSubtotalPanel,
  horasPorPanel,
  type FactoresValor,
  type FilaMatriz,
} from '../lib/precioMatriz'
import { GRUPOS_PANELES, PANELES_CON_ID } from '../lib/paneles'
import { EsquemaCoche } from '../components/EsquemaCoche'
import { etiquetaIntensidad, etiquetaDesmontaje, etiquetaTamano } from '../lib/precioGolpes'
import { snapshotDeEntidad, snapshotDeColaboradora, entidadDesdeSnapshot } from '../lib/snapshotPrueba'
import { repartoPorDefecto } from '../lib/repartoPorDefecto'
import { EnlaceVolver } from '../components/EnlaceVolver'

type Paso = 1 | 2 | 3 | 4

function totalGolpes(d: DanosPanel): number {
  return d.golpesS + d.golpesM + d.golpesL + d.golpesXl
}

export function CrearPresupuesto() {
  const navigate = useNavigate()
  const { profile } = useAuth()

  // Crear un presupuesto crea un VEHÍCULO y un PRESUPUESTO. Ya no crea ninguna
  // reparación: eso pasa solo cuando se pulsa "Crear ficha de reparación".
  const [vehiculoId] = useState(() => uuid())
  const [paso, setPaso] = useState<Paso>(1)

  const [datos, setDatos] = useState<ReparacionFormulario>(reparacionVacia())
  const esGranizo = datos.tipo_trabajo === 'Granizo'
  const esOtrosServicios = datos.tipo_trabajo === 'Otros servicios'
  const [catalogoServicios, setCatalogoServicios] = useState<Servicio[]>([])
  const [lineasServicio, setLineasServicio] = useState<LineaServicio[]>([])
  const [horasExtra, setHorasExtra] = useState(0)
  const [precioHoraExtra, setPrecioHoraExtra] = useState<number | null>(null)
  const [clienteEntidad, setClienteEntidad] = useState<Entidad | null>(null)
  // La fila de "vehiculos" todavía no existe, así que no se puede insertar en
  // "adjuntos" (su FK apunta ahí). Los laterales se guardan en memoria y se
  // suben justo después de crear el vehículo.
  const [archivoLateralIzq, setArchivoLateralIzq] = useState<File | null>(null)
  const [archivoLateralDer, setArchivoLateralDer] = useState<File | null>(null)
  const [extrayendoIA, setExtrayendoIA] = useState(false)
  const [errorIA, setErrorIA] = useState<string | null>(null)

  const [matriz, setMatriz] = useState<FilaMatriz[]>([])
  const [danos, setDanos] = useState<Record<string, DanosPanel>>({})
  const [golpes, setGolpes] = useState<Record<string, PiezaGolpes>>({})
  // Paneles "Otro": el usuario los nombra a mano. Se identifican con un id propio
  // (no vista::nombre) y su nombre vive en danos/golpes[id].panel.
  const [otrosIds, setOtrosIds] = useState<string[]>([])
  const [panelAbierto, setPanelAbierto] = useState<string | null>(null)
  const [desmontaje, setDesmontaje] = useState(0)
  const [descuentoPct, setDescuentoPct] = useState(0)
  const [observaciones, setObservaciones] = useState('')
  const [fotosObs, setFotosObs] = useState<File[]>([])
  const [descuentos, setDescuentos] = useState<Descuento[]>([])
  const [descuentoOficialId, setDescuentoOficialId] = useState<string | null>(null)
  // null = todavía no se ha tocado, así que manda la tarifa del perfil (que
  // llega de forma asíncrona). En cuanto se edita, manda lo que ponga aquí.
  const [tarifaElegida, setTarifaElegida] = useState<number | null>(null)
  const [colaboradoraId, setColaboradoraId] = useState<string | null>(null)
  // Técnicos colaboradores asignados al presupuesto (les da acceso de lectura).
  // La reparación los hereda. El segundo puede además hacer de desmontador.
  const [tecnicoColaboradorId, setTecnicoColaboradorId] = useState<string | null>(null)
  const [segundoTecnicoId, setSegundoTecnicoId] = useState<string | null>(null)
  const [segundoTecnicoDesmontador, setSegundoTecnicoDesmontador] = useState(false)
  // Colaboraciones confirmadas: de ahí sale el reparto pactado con cada
  // colaborador cuando el cliente no trae el suyo.
  const [colaboradoras, setColaboradoras] = useState<ColaboracionConContraparte[]>([])

  const [guardando, setGuardando] = useState(false)
  const guardandoRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [presupuestoGuardado, setPresupuestoGuardado] = useState<Presupuesto | null>(null)
  const [exportando, setExportando] = useState(false)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [pdfArchivo, setPdfArchivo] = useState<File | null>(null)
  const [confirmandoCancelar, setConfirmandoCancelar] = useState(false)
  // Vista del paso 2: 'coche' (esquema interactivo) o 'lista' (grupos clásicos).
  // Se recuerda la última elección del usuario.
  const [modoVista, setModoVista] = useState<'coche' | 'lista'>(() => {
    const guardado = localStorage.getItem('crearPresupuesto:modoVista')
    return guardado === 'lista' ? 'lista' : 'coche'
  })
  function cambiarModoVista(modo: 'coche' | 'lista') {
    setModoVista(modo)
    localStorage.setItem('crearPresupuesto:modoVista', modo)
  }

  // Una vez guardado no hay nada que perder: se sale directo. Antes de guardar,
  // se avisa de que se perdería el presupuesto en curso.
  function cancelar() {
    if (presupuestoGuardado) navigate('/presupuestos')
    else setConfirmandoCancelar(true)
  }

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

  useEffect(() => {
    supabase.rpc('listar_colaboraciones').then(({ data }) => {
      const lista = (data ?? []) as ColaboracionConContraparte[]
      setColaboradoras(lista.filter((c) => c.estado === 'confirmada'))
    })
  }, [])

  useEffect(() => {
    if (!datos.cliente_id) {
      setClienteEntidad(null)
      return
    }
    supabase
      .from('clientes')
      .select('*')
      .eq('id', datos.cliente_id)
      .single()
      .then(({ data }) => setClienteEntidad(data ?? null))
  }, [datos.cliente_id])

  function actualizar<K extends keyof ReparacionFormulario>(campo: K, valor: ReparacionFormulario[K]) {
    setDatos((prev) => ({ ...prev, [campo]: valor }))
  }

  const hayFotos = !!(datos.foto_frontal_url || datos.foto_trasera_url || datos.foto_bastidor_url)

  async function handleExtraerIA() {
    setExtrayendoIA(true)
    setErrorIA(null)
    try {
      const extraidos = await extraerDatosCoche([
        datos.foto_frontal_url,
        datos.foto_trasera_url,
        datos.foto_bastidor_url,
      ])
      setDatos((prev) => ({
        ...prev,
        marca: extraidos.marca || prev.marca,
        modelo: extraidos.modelo || prev.modelo,
        color: extraidos.color || prev.color,
        matricula: extraidos.matricula || prev.matricula,
        bastidor: extraidos.bastidor || prev.bastidor,
      }))
    } catch (e) {
      setErrorIA(e instanceof Error ? e.message : 'No se pudieron extraer los datos.')
    } finally {
      setExtrayendoIA(false)
    }
  }

  const tarifaHora = tarifaElegida ?? profile?.tarifa_hora ?? 80
  const precioHoraExtraValor = precioHoraExtra ?? profile?.tarifa_hora ?? 80
  const factoresValor: FactoresValor = {
    aluminum: profile?.factor_aluminum ?? 1.25,
    pushToPaint: profile?.factor_push_to_paint ?? 0.85,
    pegamento: profile?.factor_pegamento ?? 1.15,
  }

  const lineas = Object.values(danos)
  const subtotales = lineas.map((l) =>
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
    lineasServicio.reduce((a, l) => a + subtotalServicio(l), 0) + horasExtra * precioHoraExtraValor
  const totalPresupuesto = esOtrosServicios
    ? totalServicios
    : esGranizo
      ? subtotales.reduce((a, b) => a + b, 0)
      : piezasGolpes.reduce((a, p) => a + p.subtotal, 0)

  const totalBruto = totalPresupuesto + desmontaje
  // Los descuentos se aplican DESPUÉS de los extras (ya incluidos en cada golpe):
  // % libre + el descuento oficial elegido (excluyente).
  const descuentoOficial = descuentos.find((d) => d.id === descuentoOficialId) ?? null
  const descuentoOficialPct = descuentoOficial?.porcentaje ?? 0
  const descuentoPctTotal = descuentoPct + descuentoOficialPct
  const importeDescuento = totalBruto * (descuentoPctTotal / 100)
  const totalFacturar = totalBruto - importeDescuento
  const totalHoras = esGranizo
    ? lineas.reduce(
        (acc, l) =>
          acc +
          horasPorPanel(matriz, 'S', l.golpesS) +
          horasPorPanel(matriz, 'M', l.golpesM) +
          horasPorPanel(matriz, 'L', l.golpesL) +
          horasPorPanel(matriz, 'XL', l.golpesXl),
        0
      )
    : 0

  const faltaCliente = !datos.cliente_id

  // Un técnico solo puede crear presupuestos PARA una empresa colaboradora si
  // esta le ha dado permiso. Sin permiso, se bloquea el paso.
  const colabParaCrear = colaboradoras.find((c) => c.contraparte_id === colaboradoraId) ?? null
  const bloqueadoSinPermisoCrear =
    profile?.rol === 'tecnico' &&
    colaboradoraId != null &&
    colabParaCrear != null &&
    !colabParaCrear.puede_crear_presupuestos

  // ¿Es un panel "Otro" (nombrado a mano)? Su id no es vista::nombre.
  const esOtro = (id: string) => id.startsWith('otro::')

  // Nombre que ve el modal: los fijos salen de PANELES_CON_ID; los "Otro", de lo
  // ya guardado (o vacío al crearlos).
  function nombreDelPanel(id: string): string {
    if (esOtro(id)) return danos[id]?.panel ?? golpes[id]?.panel ?? ''
    return PANELES_CON_ID.find((p) => p.id === id)?.nombre ?? ''
  }

  function anadirOtroPanel() {
    const id = `otro::${uuid()}`
    setOtrosIds((prev) => [...prev, id])
    setPanelAbierto(id)
  }

  // Al cerrar sin guardar, un panel "Otro" recién creado (sin daños) se descarta
  // para no dejar botones vacíos en el grid.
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

  // Contenido interno del botón de un panel: nombre + resumen (golpes/importe).
  // Igual en la vista de lista y en el esquema del coche.
  function contenidoBoton(id: string, nombre: string) {
    const d = danos[id]
    const g = golpes[id]
    return (
      <>
        <span>{nombre}</span>
        {esGranizo && d && (
          <span className="nota-campo">
            {d.esCambioPieza ? (
              <>
                Cambio de pieza ·{' '}
                {formatearEuros(subtotalCambioPieza(d.piezaCoste, d.piezaComisionPct))}
              </>
            ) : (
              <>
                {totalGolpes(d)} golpes ·{' '}
                {formatearEuros(
                  calcularSubtotalPanel(
                    matriz,
                    { s: d.golpesS, m: d.golpesM, l: d.golpesL, xl: d.golpesXl },
                    { aluminum: d.aluminum, pushToPaint: d.pushToPaint, pegamento: d.pegamento },
                    factoresValor,
                    tarifaHora
                  )
                )}
              </>
            )}
          </span>
        )}
        {!esGranizo && g && (
          <span className="nota-campo">
            {g.golpes.length} {g.golpes.length === 1 ? 'golpe' : 'golpes'} ·{' '}
            {formatearEuros(g.subtotal)}
          </span>
        )}
      </>
    )
  }

  // Celda de un panel fijo del coche (frontal, laterales…).
  function renderCeldaPanel(id: string, nombre: string) {
    const activo = esGranizo ? !!danos[id] : !!golpes[id]
    return (
      <div key={id} className="panel-celda">
        <button
          type="button"
          className={activo ? 'panel-boton activo' : 'panel-boton'}
          onClick={() => setPanelAbierto(id)}
        >
          {contenidoBoton(id, nombre)}
        </button>
        {!esGranizo && golpes[id] && (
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
  }

  // Celda de un panel "Otro" (nombrado a mano); siempre se puede quitar.
  function renderCeldaOtro(id: string) {
    const activo = esGranizo ? !!danos[id] : !!golpes[id]
    return (
      <div key={id} className="panel-celda">
        <button
          type="button"
          className={activo ? 'panel-boton activo' : 'panel-boton'}
          onClick={() => setPanelAbierto(id)}
        >
          {contenidoBoton(id, nombreDelPanel(id) || 'Otro')}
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
  }

  // Convierte el estado del formulario (daños/golpes por panel) a "líneas" con lo
  // justo que el esquema del coche necesita: panel, estado (ptp/rsv/cambio) e
  // impactos. Así se reutiliza EsquemaCoche igual que en la ficha.
  function lineasEsquema(): PresupuestoLinea[] {
    const min = (extra: Partial<PresupuestoLinea>): PresupuestoLinea =>
      ({ panel: '', golpes_s: 0, golpes_m: 0, golpes_l: 0, golpes_xl: 0, ...extra } as unknown as PresupuestoLinea)
    const lineas: PresupuestoLinea[] = []
    if (esGranizo) {
      for (const [id, d] of Object.entries(danos)) {
        lineas.push(
          min({
            panel: nombreDelPanel(id),
            golpes_s: d.golpesS,
            golpes_m: d.golpesM,
            golpes_l: d.golpesL,
            golpes_xl: d.golpesXl,
            factor_push_to_paint: d.pushToPaint,
            rsv: d.rsv,
            es_cambio_pieza: d.esCambioPieza,
          })
        )
      }
    } else {
      for (const [id, g] of Object.entries(golpes)) {
        const panel = nombreDelPanel(id)
        if (g.esCambioPieza) {
          lineas.push(min({ panel, es_cambio_pieza: true }))
          continue
        }
        for (const golpe of g.golpes) {
          lineas.push(min({ panel, extra_ptp: golpe.extras.ptp, rsv: golpe.extras.rsv }))
        }
      }
    }
    return lineas
  }

  // Nombre de pieza del esquema del coche -> id interno (vista::nombre).
  function idPorNombre(nombre: string): string | null {
    return PANELES_CON_ID.find((p) => p.nombre === nombre)?.id ?? null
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

  async function subirFotoLateral(archivo: File | null, categoria: CategoriaAdjunto) {
    if (!archivo) return
    try {
      const usuarioId = profile?.id
      if (!usuarioId) throw new Error('Sin usuario autenticado: no se puede subir el archivo.')
      const id = uuid()
      const ruta = rutaConDueno(usuarioId, `adjuntos/${vehiculoId}/${categoria}/${id}.${extensionDe(archivo.name)}`)
      // rutaConDueno es idempotente: ruta ya viene envuelta, este segundo paso
      // solo deja explícito en la propia llamada que nunca se sube sin dueño.
      await subirArchivo(rutaConDueno(usuarioId, ruta), archivo)
      await supabase.from('adjuntos').insert({
        id,
        vehiculo_id: vehiculoId,
        archivo_url: ruta,
        categoria,
      })
    } catch {
      // Se ignora: el presupuesto ya quedó guardado, la foto se puede reintentar desde su ficha.
    }
  }

  // Candado síncrono contra el doble clic: el estado `guardando` se aplica en el
  // siguiente render, así que dos clics seguidos entraban dos veces y creaban dos
  // presupuestos. El ref se marca antes de cualquier await.
  async function handleGuardar() {
    if (guardandoRef.current) return
    guardandoRef.current = true
    setGuardando(true)
    try {
      await guardarPresupuesto()
    } finally {
      guardandoRef.current = false
      setGuardando(false)
    }
  }

  async function guardarPresupuesto() {
    if (!profile?.nombre_fiscal?.trim()) {
      setError('Debes completar tu nombre fiscal para crear presupuestos.')
      return
    }

    setError(null)

    // upsert, no insert: si el guardado falló después de crear el vehículo (al
    // crear el presupuesto, por ejemplo), reintentar chocaría contra la clave
    // primaria en vez de continuar donde se quedó.
    const { error: errorVehiculo } = await supabase
      .from('vehiculos')
      .upsert({ id: vehiculoId, ...separarVehiculo(datos) })

    if (errorVehiculo) {
      setError('No se pudo guardar el vehículo: ' + errorVehiculo.message)
      return
    }

    // Ya existe la fila del vehículo: las fotos laterales pendientes ya tienen
    // dónde engancharse.
    await subirFotoLateral(archivoLateralIzq, 'lateral_izquierdo')
    await subirFotoLateral(archivoLateralDer, 'lateral_derecho')

    // Reparto de comisión autorrellenado: manda la ficha del cliente y, si no
    // tiene nada configurado, lo pactado con el colaborador de este presupuesto
    // (la empresa colaboradora o el técnico asignado). Ver lib/repartoPorDefecto.
    const colaboracionDelPresupuesto =
      colaboradoras.find((c) => c.contraparte_id === colaboradoraId) ??
      colaboradoras.find((c) => c.contraparte_id === tecnicoColaboradorId) ??
      null
    const reparto = repartoPorDefecto({
      cliente: clienteEntidad,
      colaboracion: colaboracionDelPresupuesto,
    })
    const comisionTecnicoPct = reparto.tecnico
    const comisionEmpresaPct = reparto.empresa
    const comisionTallerPct = reparto.taller

    // Snapshot de la empresa colaboradora para la prueba. Si la lista aún no ha
    // cargado (carrera al guardar rápido), se recupera al vuelo para no perder la
    // prueba de a quién se le hizo el trabajo.
    let colabSnap = snapshotDeColaboradora(
      colaboradoras.find((c) => c.contraparte_id === colaboradoraId) ?? null
    )
    if (colaboradoraId && !colabSnap) {
      const { data } = await supabase.rpc('listar_colaboraciones')
      const fila = ((data ?? []) as ColaboracionConContraparte[]).find(
        (c) => c.contraparte_id === colaboradoraId
      )
      colabSnap = snapshotDeColaboradora(fila ?? null)
    }

    const { data: presupuesto, error: errorPresupuesto } = await supabase
      .from('presupuestos')
      .insert({
        vehiculo_id: vehiculoId,
        cliente_id: datos.cliente_id,
        // Enlace al usuario Cliente, si el cliente elegido tiene cuenta.
        cliente_usuario_id: clienteEntidad?.usuario_id ?? null,
        empresa_id: datos.empresa_id,
        campana: datos.campana,
        tipo_trabajo: datos.tipo_trabajo,
        descuento_oficial_id: descuentoOficialId,
        descuento_oficial_pct: descuentoOficialPct,
        tarifa_hora: tarifaHora,
        total_horas: totalHoras,
        total_desmontaje: desmontaje,
        horas_extra: esOtrosServicios ? horasExtra : 0,
        precio_hora_extra: esOtrosServicios ? precioHoraExtraValor : 0,
        total_presupuesto: totalPresupuesto,
        descuento_pct: descuentoPct,
        total_facturar: totalFacturar,
        empresa_colaboradora_id: colaboradoraId,
        tecnico_colaborador_id: tecnicoColaboradorId,
        segundo_tecnico_id: segundoTecnicoId,
        segundo_tecnico_desmontador: segundoTecnicoDesmontador,
        comision_tecnico_pct: comisionTecnicoPct,
        comision_empresa_pct: comisionEmpresaPct,
        comision_taller_pct: comisionTallerPct,
        // Snapshot: cómo mostrar la comisión de cambio de pieza en el PDF.
        comision_pieza_modo: profile?.comision_pieza_modo ?? 'incluida',
        cliente_snapshot: snapshotDeEntidad(clienteEntidad),
        empresa_colaboradora_snapshot: colabSnap,
        observaciones: observaciones || null,
      })
      .select('*')
      .single()

    if (errorPresupuesto || !presupuesto) {
      // El vehículo se escribió justo antes y no hay transacción desde el
      // cliente: sin esto quedaría un coche sin presupuesto ni reparación
      // ensuciando la pantalla de Vehículos. Se borra con sus adjuntos (la clave
      // foránea va en cascada).
      await supabase.from('vehiculos').delete().eq('id', vehiculoId)
      setError('No se pudo guardar el presupuesto: ' + (errorPresupuesto?.message ?? ''))
      return
    }

    // Adjuntos añadidos en Observaciones: se suben y enlazan al presupuesto
    // (categoria null) para que se vean en su ficha. No bloquean el guardado.
    for (const foto of fotosObs) {
      try {
        const usuarioId = profile?.id
        if (!usuarioId) throw new Error('Sin usuario autenticado: no se puede subir el archivo.')
        const id = uuid()
        const ruta = rutaConDueno(usuarioId, `adjuntos/${presupuesto.id}/obs/${id}.${extensionDe(foto.name)}`)
        // rutaConDueno es idempotente: ruta ya viene envuelta, este segundo paso
        // solo deja explícito en la propia llamada que nunca se sube sin dueño.
        await subirArchivo(rutaConDueno(usuarioId, ruta), foto)
        await supabase.from('adjuntos').insert({
          id,
          presupuesto_id: presupuesto.id,
          archivo_url: ruta,
        })
      } catch {
        // Se ignora: el adjunto se puede volver a subir desde la ficha.
      }
    }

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
      ? lineas.map((l, i) => ({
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

    const { error: errorLineas } = await supabase.from('presupuesto_lineas').insert(filas)

    if (errorLineas) {
      setError('Presupuesto guardado pero hubo un error con las líneas: ' + errorLineas.message)
      return
    }

    // Guarda el PDF como prueba inmutable en Storage (bucket privado). No bloquea
    // el guardado: si falla, el PDF se puede regenerar del snapshot igualmente.
    try {
      const { data: lineasPdf, error: errorLineasPdf } = await supabase
        .from('presupuesto_lineas')
        .select('*')
        .eq('presupuesto_id', presupuesto.id)
      // Si no se pueden leer las líneas, no subir un PDF vacío como "prueba".
      if (errorLineasPdf) throw errorLineasPdf
      const usuarioId = profile?.id
      if (!usuarioId) throw new Error('Sin usuario autenticado: no se puede guardar el PDF de prueba.')
      const clienteParaPdf =
        entidadDesdeSnapshot((presupuesto as Presupuesto).cliente_snapshot) ?? clienteEntidad
      const archivo = await archivoPresupuestoPdf(
        presupuesto as Presupuesto,
        (lineasPdf ?? []) as PresupuestoLinea[],
        datos,
        clienteParaPdf,
        profile,
        false
      )
      const ruta = await subirArchivo(rutaConDueno(usuarioId, `presupuestos/${presupuesto.id}.pdf`), archivo)
      await supabase.from('presupuestos').update({ pdf_path: ruta }).eq('id', presupuesto.id)
    } catch (e) {
      console.error('No se pudo guardar el PDF de prueba', e)
    }

    setPresupuestoGuardado(presupuesto as Presupuesto)
    navigate('/presupuestos')
  }

  async function handleExportarPdf() {
    if (!presupuestoGuardado) return
    setExportando(true)
    const { data: lineasGuardadas } = await supabase
      .from('presupuesto_lineas')
      .select('*')
      .eq('presupuesto_id', presupuestoGuardado.id)
    const clienteParaPdf = entidadDesdeSnapshot(presupuestoGuardado.cliente_snapshot) ?? clienteEntidad
    await exportarPresupuestoPdf(presupuestoGuardado, lineasGuardadas ?? [], datos, clienteParaPdf, profile, false)
    setExportando(false)
  }

  async function handlePrevisualizarPdf() {
    if (!presupuestoGuardado) return
    setExportando(true)
    const { data: lineasGuardadas } = await supabase
      .from('presupuesto_lineas')
      .select('*')
      .eq('presupuesto_id', presupuestoGuardado.id)
    const lineas = lineasGuardadas ?? []
    const clienteParaPdf = entidadDesdeSnapshot(presupuestoGuardado.cliente_snapshot) ?? clienteEntidad
    const [url, archivo] = await Promise.all([
      previsualizarPresupuestoPdf(presupuestoGuardado, lineas, datos, clienteParaPdf, profile, false),
      archivoPresupuestoPdf(presupuestoGuardado, lineas, datos, clienteParaPdf, profile, false),
    ])
    setExportando(false)
    setPdfUrl(url)
    setPdfArchivo(archivo)
  }

  function cerrarPreview() {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    setPdfUrl(null)
    setPdfArchivo(null)
  }

  if (!profile?.nombre_fiscal?.trim()) {
    return (
      <div className="pantalla">
        <header className="cabecera-pagina">
          <EnlaceVolver a="/presupuestos" />
          <h1>Nuevo presupuesto</h1>
        </header>
        <p className="mensaje-error">Debes completar tu nombre fiscal para crear presupuestos.</p>
        <Link to="/perfil" className="boton-secundario">
          Ir a perfil
        </Link>
      </div>
    )
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <button type="button" className="enlace-volver" onClick={cancelar}>
          Cancelar
        </button>
        <h1>Nuevo presupuesto</h1>
      </header>

      {paso === 1 && (
        <div className="tarjeta formulario-ficha">
          <p className="nota-campo">Paso 1 de 3 · Datos del vehículo</p>
          <CamposDatosVehiculo
            datos={datos}
            actualizar={actualizar}
            vehiculoId={vehiculoId}
            contexto="presupuesto"
            colaboradoraId={colaboradoraId}
            extraDatosGenerales={
              <>
                <SelectorEmpresaOColaboradora
                  empresaId={datos.empresa_id}
                  empresaColaboradoraId={colaboradoraId}
                  onCambiarEmpresa={(id) => {
                    actualizar('empresa_id', id)
                    actualizar('cliente_id', null)
                  }}
                  onCambiarColaboradora={(id) => {
                    setColaboradoraId(id)
                    actualizar('cliente_id', null)
                  }}
                />
                <SelectorColaboradora
                  valor={tecnicoColaboradorId}
                  onCambiar={setTecnicoColaboradorId}
                  rolFiltro="tecnico"
                  etiqueta="Técnico colaborador"
                  vacio="Sin técnico colaborador"
                />
                <SelectorColaboradora
                  valor={segundoTecnicoId}
                  onCambiar={(id) => {
                    setSegundoTecnicoId(id)
                    if (!id) setSegundoTecnicoDesmontador(false)
                  }}
                  rolFiltro="tecnico"
                  etiqueta="Segundo técnico colaborador"
                  vacio="Sin segundo técnico"
                />
                {segundoTecnicoId && (
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={segundoTecnicoDesmontador}
                      onChange={(e) => setSegundoTecnicoDesmontador(e.target.checked)}
                    />
                    El segundo técnico hace de desmontador
                  </label>
                )}
                {esGranizo && (
                  <label className="campo-precio-hora">
                    Precio por hora (€)
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={tarifaHora}
                      onChange={(e) => setTarifaElegida(Number(e.target.value))}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                )}
              </>
            }
            extraFotos={
              <div className="fotos-coche">
                <CampoFotoLateralPendiente
                  label="Foto lateral izquierdo"
                  archivo={archivoLateralIzq}
                  onCambiar={setArchivoLateralIzq}
                />
                <CampoFotoLateralPendiente
                  label="Foto lateral derecho"
                  archivo={archivoLateralDer}
                  onCambiar={setArchivoLateralDer}
                />
              </div>
            }
          />
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-secundario"
              disabled={!hayFotos || extrayendoIA}
              onClick={handleExtraerIA}
            >
              {extrayendoIA ? 'Extrayendo...' : 'Extraer datos con IA'}
            </button>
          </div>
          {errorIA && <p className="mensaje-error">{errorIA}</p>}
          {faltaCliente && <p className="mensaje-error">El cliente es obligatorio</p>}
          {bloqueadoSinPermisoCrear && (
            <p className="mensaje-error">
              Esta empresa colaboradora no te ha dado permiso para crear presupuestos.
            </p>
          )}
          <button
            type="button"
            disabled={faltaCliente || bloqueadoSinPermisoCrear}
            onClick={() => setPaso(2)}
          >
            Continuar →
          </button>
        </div>
      )}

      {paso === 2 && (
        <div className="tarjeta formulario-ficha">
          <p className="nota-campo">Paso 2 de 3 · {esOtrosServicios ? 'Servicios' : 'Daños por panel'}</p>
          {esOtrosServicios ? (
            <PanelServicios
              catalogo={catalogoServicios}
              lineas={lineasServicio}
              onCambiarLineas={setLineasServicio}
              horasExtra={horasExtra}
              precioHoraExtra={precioHoraExtraValor}
              onCambiarHorasExtra={setHorasExtra}
              onCambiarPrecioHoraExtra={setPrecioHoraExtra}
            />
          ) : (
          <>
            <div className="conmutador-vista" role="tablist" aria-label="Modo de vista">
              <button
                type="button"
                role="tab"
                aria-selected={modoVista === 'coche'}
                className={modoVista === 'coche' ? 'activo' : ''}
                onClick={() => cambiarModoVista('coche')}
              >
                Vista coche
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modoVista === 'lista'}
                className={modoVista === 'lista' ? 'activo' : ''}
                onClick={() => cambiarModoVista('lista')}
              >
                Lista
              </button>
            </div>

            {modoVista === 'coche' ? (
              <div className="paso-esquema-coche">
                <EsquemaCoche
                  lineas={lineasEsquema()}
                  onSeleccionarPanel={(nombre) => {
                    const id = idPorNombre(nombre)
                    if (id) setPanelAbierto(id)
                  }}
                />
              </div>
            ) : (
              <div className="grupos-paneles">
                {GRUPOS_PANELES.map((grupo) => (
                  <div key={grupo.vista} className="grupo-paneles">
                    <h3>{grupo.vista}</h3>
                    <div className="grid-paneles">
                      {grupo.paneles.map((nombre) =>
                        renderCeldaPanel(`${grupo.vista}::${nombre}`, nombre)
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grupo-paneles grupo-otros">
              <h3>Otros</h3>
              <div className="grid-paneles">
                {otrosIds.map((id) => renderCeldaOtro(id))}
                <button type="button" className="panel-boton" onClick={anadirOtroPanel}>
                  <span>+ Otro panel</span>
                </button>
              </div>
            </div>
          </>
          )}

          <p className="nota-campo">
            Total presupuesto: <strong>{formatearEuros(totalPresupuesto)}</strong>
          </p>

          <div className="acciones-lista">
            <button type="button" className="boton-secundario" onClick={() => setPaso(1)}>
              ← Atrás
            </button>
            <button type="button" onClick={() => setPaso(3)}>
              Continuar →
            </button>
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
              carpetaId={vehiculoId}
              valorInicial={golpes[panelAbierto] ?? null}
              onGuardar={guardarGolpe}
              onCerrar={cerrarModalPanel}
            />
          )}
        </div>
      )}

      {paso === 3 && (
        <div className="tarjeta formulario-ficha">
          <p className="nota-campo">Paso 3 de 3 · Revisión</p>

          <div className="precio-destacado">
            <span>Total a facturar</span>
            <strong>{formatearEuros(totalFacturar)}</strong>
          </div>

          <fieldset>
            <legend>Vehículo</legend>
            <p className="nota-campo">
              {[datos.marca, datos.modelo, datos.matricula, datos.color].filter(Boolean).join(' · ') || '—'}
            </p>
          </fieldset>

          <fieldset>
            <legend>{esOtrosServicios ? 'Servicios' : esGranizo ? 'Paneles' : 'Piezas'}</legend>
            {esOtrosServicios &&
              (lineasServicio.length === 0 ? (
                <p className="nota-campo">No se ha añadido ningún servicio.</p>
              ) : (
                <div className="tabla-scroll">
                  <table className="tabla-empresas">
                    <thead>
                      <tr>
                        <th>Servicio</th>
                        <th>Descripción</th>
                        <th>Cantidad</th>
                        <th>Precio</th>
                        <th>Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineasServicio.map((l, i) => (
                        <tr key={i}>
                          <td>{l.titulo}</td>
                          <td>{l.descripcion}</td>
                          <td>{l.cantidad}</td>
                          <td>{formatearEuros(l.precioUnitario)}</td>
                          <td>{formatearEuros(subtotalServicio(l))}</td>
                        </tr>
                      ))}
                      {horasExtra > 0 && (
                        <tr>
                          <td>Horas extra</td>
                          <td></td>
                          <td>{horasExtra}</td>
                          <td>{formatearEuros(precioHoraExtraValor)}</td>
                          <td>{formatearEuros(horasExtra * precioHoraExtraValor)}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              ))}
            {!esOtrosServicios && esGranizo &&
              (lineas.length === 0 ? (
                <p className="nota-campo">No se ha añadido ningún daño.</p>
              ) : (
                <div className="tabla-scroll">
                  <table className="tabla-empresas">
                    <thead>
                      <tr>
                        <th>Panel</th>
                        <th>S</th>
                        <th>M</th>
                        <th>L</th>
                        <th>XL</th>
                        <th>Factor</th>
                        <th>Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineas.map((l, i) => (
                        <tr key={l.panel}>
                          <td>{l.panel}</td>
                          <td>{l.golpesS || ''}</td>
                          <td>{l.golpesM || ''}</td>
                          <td>{l.golpesL || ''}</td>
                          <td>{l.golpesXl || ''}</td>
                          <td>
                            {l.esCambioPieza
                              ? 'Cambio de pieza'
                              : [l.aluminum && 'ALU', l.pushToPaint && 'PTP', l.pegamento && 'GPR', l.rsv && 'RSV']
                                  .filter(Boolean)
                                  .join(' ')}
                          </td>
                          <td>{formatearEuros(subtotales[i])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            {!esOtrosServicios && !esGranizo &&
              (piezasGolpes.length === 0 ? (
                <p className="nota-campo">No se ha añadido ninguna pieza.</p>
              ) : (
                <div className="tabla-scroll">
                  <table className="tabla-empresas">
                    <thead>
                      <tr>
                        <th>Pieza</th>
                        <th>Nivel</th>
                        <th>Tamaño</th>
                        <th>Intensidad</th>
                        <th>Desmontaje</th>
                        <th>Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {piezasGolpes.flatMap((p) =>
                        p.esCambioPieza
                          ? [
                              <tr key={`${p.panel}::cambio`}>
                                <td>{p.panel}</td>
                                <td></td>
                                <td>Cambio de pieza</td>
                                <td></td>
                                <td></td>
                                <td>{formatearEuros(p.subtotal)}</td>
                              </tr>,
                            ]
                          : p.golpes.map((g, i) => (
                              <tr key={`${p.panel}::${i}`}>
                                <td>{p.panel}</td>
                                <td>N{g.nivel}</td>
                                <td>{etiquetaTamano(g.tamano)}</td>
                                <td>{etiquetaIntensidad(g.intensidad)}</td>
                                <td>{etiquetaDesmontaje(g.desmontaje)}</td>
                                <td>{formatearEuros(g.subtotal)}</td>
                              </tr>
                            ))
                      )}
                    </tbody>
                  </table>
                </div>
              ))}
          </fieldset>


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

          <fieldset>
            <legend>Observaciones</legend>
            <label>
              <textarea
                rows={3}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Notas exclusivas de este presupuesto..."
              />
            </label>
            {fotosObs.length > 0 && (
              <ul className="lista-adjuntos">
                {fotosObs.map((f, i) => (
                  <li key={i} className="adjunto">
                    <div className="adjunto-info">
                      <span>{f.name}</span>
                    </div>
                    <button
                      type="button"
                      className="boton-secundario boton-pequeno"
                      onClick={() => setFotosObs((prev) => prev.filter((_, j) => j !== i))}
                    >
                      Quitar
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <CampoArchivo
              accept={{ 'image/*': [], 'application/pdf': ['.pdf'] }}
              onArchivo={(f) => setFotosObs((prev) => [...prev, f])}
            />
          </fieldset>

          {error && <p className="mensaje-error">{error}</p>}

          <div className="acciones-lista">
            <button type="button" className="boton-secundario" onClick={() => setPaso(2)}>
              ← Editar
            </button>
            <button type="button" disabled={guardando} onClick={handleGuardar}>
              {guardando ? 'Guardando...' : 'Guardar presupuesto'}
            </button>
          </div>
        </div>
      )}

      {paso === 4 && presupuestoGuardado && (
        <div className="tarjeta formulario-ficha">
          <div className="precio-destacado">
            <span>Presupuesto {presupuestoGuardado.num_presupuesto} guardado</span>
            <strong>{formatearEuros(presupuestoGuardado.total_facturar)}</strong>
          </div>
          <div className="acciones-lista">
            <button type="button" className="boton-secundario" disabled={exportando} onClick={handleExportarPdf}>
              {exportando ? 'Generando...' : 'Descargar PDF'}
            </button>
            <button type="button" className="boton-secundario" disabled={exportando} onClick={handlePrevisualizarPdf}>
              {exportando ? 'Generando...' : 'Ver PDF'}
            </button>
            <button type="button" onClick={() => navigate(`/presupuestos/${presupuestoGuardado.id}`)}>
              Ver ficha del presupuesto →
            </button>
          </div>
        </div>
      )}

      {pdfUrl && (
        <PdfPreviewModal
          url={pdfUrl}
          archivo={pdfArchivo}
          titulo={presupuestoGuardado ? `Presupuesto ${presupuestoGuardado.num_presupuesto}` : 'Presupuesto'}
          onCerrar={cerrarPreview}
          onDescargar={handleExportarPdf}
        />
      )}

      {confirmandoCancelar && (
        <Modal titulo="Cancelar presupuesto" onCerrar={() => setConfirmandoCancelar(false)}>
          <p>
            Si cancelas se perderá el presupuesto que estás creando. Esta acción no se puede
            deshacer.
          </p>
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              onClick={() => navigate('/presupuestos')}
            >
              Sí, cancelar
            </button>
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setConfirmandoCancelar(false)}
            >
              Seguir editando
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
