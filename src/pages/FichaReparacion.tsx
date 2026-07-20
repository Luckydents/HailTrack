import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { uuid } from '../lib/uuid'
import { precioAFacturarDe, formatearEuros } from '../lib/calculo'
import { cargarFicha, crearFicha, guardarFicha } from '../lib/fichaReparacion'
import { subirArchivo, extensionDe, borrarArchivo } from '../lib/storage'
import { capitalizarPalabras } from '../lib/texto'
import { aInputDate, deInputDate, hoyInputDate } from '../lib/fechas'
import {
  reparacionVacia,
  type ReparacionFormulario,
  type Entidad,
  type Presupuesto,
  type CategoriaAdjunto,
  type ColaboracionConContraparte,
  type EstadoPeritaje,
} from '../lib/tipos'
import { snapshotDeEntidad, snapshotDeColaboradora, entidadDesdeSnapshot } from '../lib/snapshotPrueba'
import { useAuth } from '../contexts/AuthContext'
import { CampoFoto } from '../components/CampoFoto'
import { CampoFotoLateral } from '../components/CampoFotoLateral'
import { CampoFotoLateralPendiente } from '../components/CampoFotoLateralPendiente'
import { GaleriaAdjuntos } from '../components/GaleriaAdjuntos'
import { AdjuntosPendientes, type AdjuntoPendiente } from '../components/AdjuntosPendientes'
import { CamposDatosVehiculo } from '../components/CamposDatosVehiculo'
import { SelectorColaboradora } from '../components/SelectorColaboradora'
import { SelectorPerito } from '../components/SelectorPerito'
import { SeccionComisiones } from '../components/SeccionComisiones'
import { BuscadorPresupuestos, type PresupuestoConVehiculo } from '../components/BuscadorPresupuestos'
import { ListaPresupuestos } from '../components/ListaPresupuestos'
import { Modal } from '../components/Modal'

export function FichaReparacion() {
  const { id } = useParams()
  const esNuevo = !id
  const navigate = useNavigate()
  const location = useLocation()
  const seccionPresupuesto = useRef<HTMLFieldSetElement>(null)
  const { profile } = useAuth()
  const esEmpresa = profile?.rol === 'empresa'

  const [cocheId] = useState(() => id ?? uuid())
  // El vehículo vive en su propia tabla. En una ficha nueva todavía no existe,
  // así que se reserva un id ahora y se crea al guardar, junto con la reparación.
  const [vehiculoId, setVehiculoId] = useState<string | null>(null)
  const [datos, setDatos] = useState<ReparacionFormulario>(reparacionVacia())
  const [cargando, setCargando] = useState(!esNuevo)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [adjuntosPendientes, setAdjuntosPendientes] = useState<AdjuntoPendiente[]>([])
  const [porcentajeManual, setPorcentajeManual] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false)
  const [clienteEntidad, setClienteEntidad] = useState<Entidad | null>(null)
  const [clienteSnapshotGuardado, setClienteSnapshotGuardado] = useState<Entidad | null>(null)
  const [presupuestosVinculados, setPresupuestosVinculados] = useState<Presupuesto[]>([])
  // Quién creó esta reparación (de la fila cargada). Una ficha nueva es mía.
  const [creadoPor, setCreadoPor] = useState<string | null>(null)
  // Flags de borrado compartido (de la fila cargada).
  const [ocultaCreador, setOcultaCreador] = useState(false)
  const [ocultaTecnico, setOcultaTecnico] = useState(false)
  // Confirmación al guardar cuando se asigna un técnico nuevo.
  const [confirmandoTecnico, setConfirmandoTecnico] = useState(false)
  const [tecnicoOriginal, setTecnicoOriginal] = useState<string | null>(null)
  const [archivoLateralIzq, setArchivoLateralIzq] = useState<File | null>(null)
  const [archivoLateralDer, setArchivoLateralDer] = useState<File | null>(null)
  const [estadoPeritaje, setEstadoPeritaje] = useState<EstadoPeritaje>('pendiente')

  // Antes de guardar la ficha por primera vez, cocheId todavía no existe como
  // fila real en la tabla — no se puede insertar en "adjuntos" (su FK
  // apuntaría a nada). Se guardan en memoria y se suben de verdad justo
  // después de crear la reparación (mismo patrón que ya usaban los adjuntos
  // generales de "Observaciones y adjuntos").
  function agregarPendiente(setter: typeof setAdjuntosPendientes, archivo: File, descripcion: string) {
    const previewUrl = URL.createObjectURL(archivo)
    setter((prev) => [...prev, { id: uuid(), archivo, descripcion, previewUrl }])
  }

  function eliminarPendiente(setter: typeof setAdjuntosPendientes, id: string) {
    setter((prev) => {
      const objetivo = prev.find((a) => a.id === id)
      if (objetivo) URL.revokeObjectURL(objetivo.previewUrl)
      return prev.filter((a) => a.id !== id)
    })
  }

  useEffect(() => {
    if (esNuevo) return

    cargarFicha(id!).then((ficha) => {
      if (!ficha) {
        setError('No se pudo cargar la ficha de reparación.')
      } else {
        setDatos(ficha.datos)
        setVehiculoId(ficha.vehiculo?.id ?? null)
        setCreadoPor(ficha.reparacion.creado_por ?? null)
        setOcultaCreador(ficha.reparacion.oculta_creador ?? false)
        setOcultaTecnico(ficha.reparacion.oculta_tecnico ?? false)
        setTecnicoOriginal(ficha.reparacion.tecnico_colaborador_id ?? null)
        setClienteSnapshotGuardado(entidadDesdeSnapshot(ficha.reparacion.cliente_snapshot))
        setEstadoPeritaje(ficha.reparacion.estado_peritaje)
      }
      setCargando(false)
    })
  }, [id, esNuevo])

  function actualizar<K extends keyof ReparacionFormulario>(campo: K, valor: ReparacionFormulario[K]) {
    setDatos((prev) => ({ ...prev, [campo]: valor }))
  }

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
      .then(({ data }) => setClienteEntidad(data ?? clienteSnapshotGuardado))
  }, [datos.cliente_id, clienteSnapshotGuardado])

  // Los presupuestos DEL VEHÍCULO: son los candidatos a enlazar. El que esté
  // enlazado ahora mismo sale de datos.presupuesto_id.
  const cargarPresupuestos = useCallback(async () => {
    if (esNuevo || !vehiculoId) return
    const { data } = await supabase
      .from('presupuestos')
      .select('*')
      .eq('vehiculo_id', vehiculoId)
      .order('created_at', { ascending: false })
    setPresupuestosVinculados((data ?? []) as Presupuesto[])
  }, [vehiculoId, esNuevo])

  useEffect(() => {
    cargarPresupuestos()
  }, [cargarPresupuestos])

  // Al vincular un presupuesto se navega a la ficha de su vehículo, y la ficha
  // aterrizaría arriba del todo. Se devuelve al usuario a la sección donde
  // estaba trabajando, ya con el presupuesto cargado.
  const irAPresupuesto = Boolean((location.state as { verPresupuesto?: boolean } | null)?.verPresupuesto)

  useEffect(() => {
    if (!irAPresupuesto || cargando || !seccionPresupuesto.current) return
    seccionPresupuesto.current.scrollIntoView({ block: 'center', behavior: 'auto' })
    navigate(location.pathname, { replace: true, state: null })
  }, [irAPresupuesto, cargando, navigate, location.pathname])

  function marcarEnviado(marcado: boolean) {
    if (marcado && !datos.facturado) {
      setError('Debe estar facturado primero')
      return
    }
    setError(null)
    setDatos((prev) => ({
      ...prev,
      enviado: marcado,
      fecha_enviado: marcado && !prev.fecha_enviado ? deInputDate(hoyInputDate()) : prev.fecha_enviado,
    }))
  }

  function marcarPagado(marcado: boolean) {
    if (marcado && !datos.facturado) {
      setError('Debe estar facturado primero')
      return
    }
    setError(null)
    setDatos((prev) => ({
      ...prev,
      pagado: marcado,
      fecha_pagado: marcado && !prev.fecha_pagado ? deInputDate(hoyInputDate()) : prev.fecha_pagado,
    }))
  }

  // Borrar la reparación ya no puede llevarse el presupuesto por delante: son
  // filas distintas. Se borra el trabajo y lo suyo (sus adjuntos y el PDF del
  // presupuesto externo). El vehículo solo desaparece si no le queda nada más
  // colgando; si tiene presupuestos u otra reparación, se queda con sus fotos.
  async function handleEliminar() {
    if (esNuevo) return

    setEliminando(true)

    const soyCreador = creadoPor === profile?.id
    const soyTecnico = datos.tecnico_colaborador_id === profile?.id
    const hayTecnicoColab = !!datos.tecnico_colaborador_id

    // Empresa colaboradora (solo vista): solo se quita de su propia lista.
    if (!soyCreador && !soyTecnico && datos.empresa_colaboradora_id === profile?.id) {
      await supabase.from('reparaciones').update({ oculta_empresa_colab: true }).eq('id', cocheId)
      setEliminando(false)
      setConfirmandoEliminar(false)
      navigate('/')
      return
    }

    // Borrado compartido: es definitivo solo si soy dueño único (sin técnico
    // colaborador) o si la otra parte dueña ya la había ocultado. Si no, oculto
    // mi lado y la ficha sigue existiendo para la otra parte.
    const otraYaBorro = soyCreador ? ocultaTecnico : ocultaCreador
    const definitivo = !hayTecnicoColab || otraYaBorro
    if (!definitivo) {
      const campo = soyCreador ? 'oculta_creador' : 'oculta_tecnico'
      await supabase.from('reparaciones').update({ [campo]: true }).eq('id', cocheId)
      setEliminando(false)
      setConfirmandoEliminar(false)
      navigate('/')
      return
    }

    const { data: adjuntosReparacion } = await supabase
      .from('adjuntos')
      .select('archivo_url')
      .eq('reparacion_id', cocheId)

    const rutasReparacion = [
      ...(adjuntosReparacion ?? []).map((a) => a.archivo_url),
      datos.presupuesto_url,
    ].filter((r): r is string => !!r)

    await Promise.all(rutasReparacion.map((ruta) => borrarArchivo(ruta)))

    const { error: errorBorrado } = await supabase.from('reparaciones').delete().eq('id', cocheId)

    if (errorBorrado) {
      setEliminando(false)
      setConfirmandoEliminar(false)
      setError('No se pudo eliminar la ficha: ' + errorBorrado.message)
      return
    }

    const [{ count: presupuestosRestantes }, { count: reparacionesRestantes }] = await Promise.all([
      supabase
        .from('presupuestos')
        .select('id', { count: 'exact', head: true })
        .eq('vehiculo_id', vehiculoId),
      supabase
        .from('reparaciones')
        .select('id', { count: 'exact', head: true })
        .eq('vehiculo_id', vehiculoId),
    ])

    if ((presupuestosRestantes ?? 0) === 0 && (reparacionesRestantes ?? 0) === 0) {
      const { data: adjuntosVehiculo } = await supabase
        .from('adjuntos')
        .select('archivo_url')
        .eq('vehiculo_id', vehiculoId)

      const rutasVehiculo = [
        ...(adjuntosVehiculo ?? []).map((a) => a.archivo_url),
        datos.foto_frontal_url,
        datos.foto_trasera_url,
        datos.foto_bastidor_url,
      ].filter((r): r is string => !!r)

      await Promise.all(rutasVehiculo.map((ruta) => borrarArchivo(ruta)))
      await supabase.from('vehiculos').delete().eq('id', vehiculoId)
    }

    navigate('/')
  }

  // El presupuesto ENLAZADO, no "el más reciente del coche". Un vehículo puede
  // tener varios; la reparación usa el que dice presupuesto_id.
  const presupuestoVinculado =
    presupuestosVinculados.find((p) => p.id === datos.presupuesto_id) ?? null
  // Con un presupuesto enlazado, los datos generales, del coche, del presupuesto
  // y las comisiones vienen del presupuesto: no se editan desde la ficha de
  // reparación (se cambian en la ficha del presupuesto y se propagan aquí).
  const datosBloqueados = presupuestoVinculado != null
  const precioAFacturar = precioAFacturarDe(datos, presupuestoVinculado)

  // Propagación: al abrir una reparación con presupuesto enlazado, sus datos
  // generales, colaboradora y comisiones se sincronizan desde el presupuesto,
  // así los cambios hechos en la ficha del presupuesto se reflejan aquí.
  const idPresuSincronizado = useRef<string | null>(null)
  useEffect(() => {
    if (!presupuestoVinculado) {
      idPresuSincronizado.current = null
      return
    }
    if (idPresuSincronizado.current === presupuestoVinculado.id) return
    idPresuSincronizado.current = presupuestoVinculado.id
    setDatos((prev) => ({
      ...prev,
      cliente_id: presupuestoVinculado.cliente_id,
      empresa_id: presupuestoVinculado.empresa_id,
      campana: presupuestoVinculado.campana,
      empresa_colaboradora_id: presupuestoVinculado.empresa_colaboradora_id,
      tipo_trabajo: presupuestoVinculado.tipo_trabajo,
      comision_tecnico_pct: presupuestoVinculado.comision_tecnico_pct,
      comision_empresa_pct: presupuestoVinculado.comision_empresa_pct,
      comision_taller_pct: presupuestoVinculado.comision_taller_pct,
    }))
  }, [presupuestoVinculado])
  const tienePresupuesto = presupuestoVinculado != null || datos.precio_total != null
  const esReparacionActiva = !esNuevo
  // Una empresa puede editar SUS reparaciones (las que creó), pero no las que
  // solo ve por figurar como pagadora/colaboradora. Una ficha nueva es suya.
  // Los demás roles (técnico, admin...) editan según su RLS, sin bloqueo de UI.
  const esPropia = esNuevo || creadoPor === profile?.id || datos.tecnico_colaborador_id === profile?.id
  const soloLectura = esEmpresa && !esPropia

  // Roles del que mira respecto a esta reparación (para el borrado compartido).
  const soyCreador = creadoPor === profile?.id
  const soyTecnicoColab = !esNuevo && datos.tecnico_colaborador_id === profile?.id
  const soyEmpresaColab =
    !esNuevo && !soyCreador && !soyTecnicoColab && datos.empresa_colaboradora_id === profile?.id
  const hayTecnicoColab = !!datos.tecnico_colaborador_id
  // Mensaje del modal de borrado según quién borra.
  const avisoBorrado = soyEmpresaColab
    ? 'Solo se quita de tu lista; la ficha seguirá existiendo con todos sus datos para las partes.'
    : hayTecnicoColab && soyCreador && !ocultaTecnico
      ? 'La ficha seguirá existiendo con todos sus datos para el técnico. Para borrarla del todo, también debe borrarla él.'
      : hayTecnicoColab && soyTecnicoColab && !ocultaCreador
        ? 'La reparación seguirá existiendo con todos sus datos para la empresa. Para borrarla del todo, también debe borrarla ella.'
        : '¿Eliminar esta reparación? Se borrarán también sus adjuntos. Esta acción no se puede deshacer.'
  // La empresa (catálogo o colaboradora) es siempre opcional — solo el
  // cliente es obligatorio para guardar la ficha.
  const faltaCliente = !datos.cliente_id

  // El pagador se hereda del presupuesto al enlazar, pero se puede cambiar. Si
  // ya no coincide, la ficha lo dice: nunca en silencio.
  const pagadorDiscrepa =
    presupuestoVinculado != null &&
    (presupuestoVinculado.empresa_id ?? null) !== (datos.empresa_id ?? null)

  // Enlazar: el presupuesto TRAE SU COCHE. La ficha se rellena con el vehículo
  // del presupuesto (marca, modelo, matrícula, fotos) y hereda sus generales
  // (pagador y campaña). Es lo que hace útil poder cambiar de presupuesto: si te
  // equivocaste, enlazar el correcto corrige de golpe todos esos datos.
  //
  // Lo que NO se toca: observaciones y adjuntos. Los escribe el técnico delante
  // del coche, en tiempo real, así que siempre son los buenos.
  function enlazarPresupuesto(p: PresupuestoConVehiculo) {
    setVehiculoId(p.vehiculo_id)
    // El presupuesto enlazado tiene que estar en la lista para que
    // presupuestoVinculado lo encuentre y se muestre su tarjeta. En una ficha
    // nueva cargarPresupuestos no lo trae (sale antes por esNuevo), así que sin
    // esto el botón "Enlazar" no hacía nada visible.
    setPresupuestosVinculados((prev) => [p, ...prev.filter((x) => x.id !== p.id)])
    setDatos((prev) => ({
      ...prev,
      presupuesto_id: p.id,
      empresa_id: p.empresa_id,
      cliente_id: p.cliente_id,
      empresa_colaboradora_id: p.empresa_colaboradora_id,
      campana: p.campana,
      marca: p.vehiculos?.marca ?? '',
      modelo: p.vehiculos?.modelo ?? '',
      color: p.vehiculos?.color ?? '',
      matricula: p.vehiculos?.matricula ?? '',
      bastidor: p.vehiculos?.bastidor ?? '',
      pais: p.vehiculos?.pais ?? '',
      foto_frontal_url: p.vehiculos?.foto_frontal_url ?? null,
      foto_trasera_url: p.vehiculos?.foto_trasera_url ?? null,
      foto_bastidor_url: p.vehiculos?.foto_bastidor_url ?? null,
    }))
  }

  // Desenlazar: se va todo lo que vino del presupuesto — su coche, sus fotos y
  // sus generales. La ficha se queda sin vehículo hasta que se enlace otro
  // presupuesto o se tecleen los datos a mano.
  //
  // Sobreviven las observaciones, los adjuntos, las horas y la facturación: eso
  // es del trabajo, no del presupuesto. Y el presupuesto tampoco se borra.
  function desenlazarPresupuesto() {
    setVehiculoId(null)
    setDatos((prev) => ({
      ...prev,
      presupuesto_id: null,
      empresa_id: null,
      cliente_id: null,
      empresa_colaboradora_id: null,
      campana: '',
      marca: '',
      modelo: '',
      color: '',
      matricula: '',
      bastidor: '',
      pais: '',
      foto_frontal_url: null,
      foto_trasera_url: null,
      foto_bastidor_url: null,
    }))
  }

  // Los adjuntos de "Observaciones y adjuntos" son DE LA REPARACIÓN: por eso
  // sobreviven al desenlazar un presupuesto.
  async function subirPendientes(pendientes: AdjuntoPendiente[], categoria: CategoriaAdjunto | null) {
    for (const pendiente of pendientes) {
      try {
        const subcarpeta = categoria ? `/${categoria}` : ''
        const ruta = `adjuntos/${cocheId}${subcarpeta}/${pendiente.id}.${extensionDe(pendiente.archivo.name)}`
        await subirArchivo(ruta, pendiente.archivo)
        await supabase.from('adjuntos').insert({
          id: pendiente.id,
          reparacion_id: cocheId,
          archivo_url: ruta,
          descripcion: pendiente.descripcion || null,
          categoria,
        })
      } catch {
        // Se ignora: la ficha ya quedó guardada: el adjunto se puede reintentar desde su ficha.
      }
    }
  }

  // Las fotos laterales, en cambio, son DEL VEHÍCULO: siguen al coche, no al
  // trabajo, así que las ve también su presupuesto.
  async function subirFotoLateral(archivo: File | null, categoria: CategoriaAdjunto) {
    if (!archivo) return
    try {
      const id = uuid()
      const ruta = `adjuntos/${vehiculoId}/${categoria}/${id}.${extensionDe(archivo.name)}`
      await subirArchivo(ruta, archivo)
      await supabase.from('adjuntos').insert({
        id,
        vehiculo_id: vehiculoId,
        archivo_url: ruta,
        categoria,
      })
    } catch {
      // Se ignora: la ficha ya quedó guardada: la foto se puede reintentar desde su ficha.
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (faltaCliente) {
      setError('El cliente es obligatorio')
      return
    }

    // Al asignar un técnico nuevo (al crear o al añadirlo después), se confirma
    // antes de guardar.
    if (datos.tecnico_colaborador_id && datos.tecnico_colaborador_id !== tecnicoOriginal) {
      setConfirmandoTecnico(true)
      return
    }

    await guardar()
  }

  async function guardar() {
    setConfirmandoTecnico(false)
    setGuardando(true)

    const payload: ReparacionFormulario = {
      ...datos,
      desmontado_por: datos.desmontaje_propio ? '' : datos.desmontado_por,
    }

    // El formulario es uno, pero las tablas son dos: guardarFicha las separa.
    // Si la ficha se quedó sin vehículo (presupuesto desenlazado, o presupuesto
    // externo tecleado a mano), el guardado crea uno con lo que haya escrito.
    const resultado = esNuevo
      ? await crearFicha(vehiculoId, cocheId, payload)
      : await guardarFicha(cocheId, vehiculoId, payload)

    if (resultado.error) {
      setGuardando(false)
      setError(resultado.error)
      return
    }

    setVehiculoId(resultado.vehiculoId)

    // Snapshot de prueba: congela cliente + empresa colaboradora en la reparación,
    // por si B cancela la colaboración o borra sus datos. Solo sobreescribe con
    // datos vivos; si no hay (colaboración cancelada), conserva el ya guardado.
    try {
      const clienteSnap = snapshotDeEntidad(clienteEntidad)
      let colabSnap = null
      if (datos.empresa_colaboradora_id) {
        const { data } = await supabase.rpc('listar_colaboraciones')
        const fila = ((data ?? []) as ColaboracionConContraparte[]).find(
          (c) => c.contraparte_id === datos.empresa_colaboradora_id
        )
        colabSnap = snapshotDeColaboradora(fila ?? null)
      }
      const patch: Record<string, unknown> = {}
      if (clienteSnap) patch.cliente_snapshot = clienteSnap
      if (colabSnap) patch.empresa_colaboradora_snapshot = colabSnap
      if (Object.keys(patch).length > 0) {
        await supabase.from('reparaciones').update(patch).eq('id', cocheId)
      }
    } catch {
      // No bloquear el guardado por un fallo del snapshot.
    }

    if (esNuevo) {
      await subirPendientes(adjuntosPendientes, null)
      await subirFotoLateral(archivoLateralIzq, 'lateral_izquierdo')
      await subirFotoLateral(archivoLateralDer, 'lateral_derecho')
    }

    setGuardando(false)
    navigate('/')
  }

  if (cargando) return <p className="mensaje-carga">Cargando...</p>

  return (
    <div className="pantalla">
      <header className="cabecera-pagina cabecera-ficha">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>{esNuevo ? 'Nueva ficha de reparación' : 'Ficha de reparación'}</h1>
        {!esNuevo && !soloLectura && (
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              disabled={eliminando}
              onClick={() => setConfirmandoEliminar(true)}
            >
              {eliminando ? 'Eliminando...' : 'Eliminar reparación'}
            </button>
          </div>
        )}
      </header>

      {confirmandoEliminar && (
        <Modal titulo="Eliminar reparación" onCerrar={() => setConfirmandoEliminar(false)}>
          <p>{avisoBorrado}</p>
          <div className="acciones-lista">
            <button type="button" className="boton-peligro" disabled={eliminando} onClick={handleEliminar}>
              {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setConfirmandoEliminar(false)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}

      {confirmandoTecnico && (
        <Modal titulo="Confirmar técnico" onCerrar={() => setConfirmandoTecnico(false)}>
          <p>
            Vas a asignar un técnico colaborador a esta reparación. Comprueba que es el técnico
            correcto: podrá editar la ficha, y para borrarla definitivamente deberá borrarla tanto la
            empresa como el técnico.
          </p>
          <div className="acciones-lista">
            <button type="button" disabled={guardando} onClick={guardar}>
              {guardando ? 'Guardando...' : 'Sí, es correcto'}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setConfirmandoTecnico(false)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}

      <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
        {!esNuevo && !esReparacionActiva && (
          <p className="nota-campo">
            Este vehículo todavía no tiene ficha de reparación — solo existe el presupuesto. Pulsa
            "Crear ficha de reparación" arriba cuando quieras empezarla.
          </p>
        )}

        <div className="precio-destacado">
          <span>Precio a facturar</span>
          <strong>{formatearEuros(precioAFacturar)}</strong>
          {!tienePresupuesto && <span className="etiqueta-pendiente">Sin presupuesto</span>}
        </div>

        {datosBloqueados && (
          <p className="nota-campo mensaje-info">
            Los datos generales, del coche y las comisiones vienen del presupuesto enlazado. Para
            cambiarlos, edita la ficha del presupuesto y se actualizarán aquí.
          </p>
        )}

        <CamposDatosVehiculo
          datos={datos}
          actualizar={actualizar}
          vehiculoId={vehiculoId ?? cocheId}
          soloLectura={soloLectura || datosBloqueados}
          porcentajeManual={porcentajeManual}
          setPorcentajeManual={setPorcentajeManual}
          contexto={esReparacionActiva ? 'reparacion' : 'presupuesto'}
          extraFotos={
            <div className="fotos-coche">
              {!vehiculoId ? (
                <CampoFotoLateralPendiente
                  label="Foto lateral izquierdo"
                  archivo={archivoLateralIzq}
                  onCambiar={setArchivoLateralIzq}
                />
              ) : (
                <CampoFotoLateral
                  label="Foto lateral izquierdo"
                  vehiculoId={vehiculoId ?? undefined}
                  categoria="lateral_izquierdo"
                  soloLectura={soloLectura || datosBloqueados}
                />
              )}
              {!vehiculoId ? (
                <CampoFotoLateralPendiente
                  label="Foto lateral derecho"
                  archivo={archivoLateralDer}
                  onCambiar={setArchivoLateralDer}
                />
              ) : (
                <CampoFotoLateral
                  label="Foto lateral derecho"
                  vehiculoId={vehiculoId ?? undefined}
                  categoria="lateral_derecho"
                  soloLectura={soloLectura || datosBloqueados}
                />
              )}
            </div>
          }
        />

        <fieldset disabled={soloLectura} ref={seccionPresupuesto}>
          <legend>Presupuesto</legend>

          {pagadorDiscrepa && (
            <p className="nota-campo aviso-pagador">
              La empresa a la que facturas no coincide con la del presupuesto enlazado. Se factura a
              quien diga esta ficha, no el presupuesto.
            </p>
          )}

          {/* Con presupuesto enlazado: su tarjeta, con Desenlazar junto al PDF.
              Sin él: solo el buscador — nada de dejar el número y el precio del
              presupuesto suelto por ahí, que parecía que seguía enganchado. */}
          {presupuestoVinculado ? (
            <ListaPresupuestos
              presupuestos={[presupuestoVinculado]}
              coche={datos}
              cliente={clienteEntidad}
              onCambio={cargarPresupuestos}
              permitirEliminar={false}
              onDesenlazar={desenlazarPresupuesto}
            />
          ) : (
            <>
              <BuscadorPresupuestos onElegir={enlazarPresupuesto} />

              <CampoFoto
                label="Foto o PDF del presupuesto"
                ruta={datos.presupuesto_url}
                carpetaId={cocheId}
                nombreArchivo="presupuesto"
                accept="image/*,application/pdf"
                soloLectura={soloLectura}
                onSubido={(ruta) => actualizar('presupuesto_url', ruta)}
              />

              <div className="grid-campos">
                <label>
                  Nº presupuesto
                  <input
                    name="num_presupuesto"
                    value={datos.num_presupuesto ?? ''}
                    onChange={(e) => actualizar('num_presupuesto', e.target.value || null)}
                  />
                </label>
                <label>
                  Precio total (€)
                  <input
                    name="precio_total"
                    type="number"
                    step="0.01"
                    value={datos.precio_total ?? ''}
                    onChange={(e) =>
                      actualizar('precio_total', e.target.value === '' ? null : Number(e.target.value))
                    }
                  />
                </label>
                <label>
                  Precio desmontaje (€)
                  <input
                    name="precio_desmontaje"
                    type="number"
                    step="0.01"
                    value={datos.precio_desmontaje ?? ''}
                    onChange={(e) =>
                      actualizar(
                        'precio_desmontaje',
                        e.target.value === '' ? null : Number(e.target.value)
                      )
                    }
                  />
                </label>
              </div>
            </>
          )}
        </fieldset>

        {(
          <fieldset disabled={soloLectura}>
            <legend>Colaboración</legend>
            <SelectorColaboradora
              valor={datos.tecnico_colaborador_id}
              onCambiar={(id) => actualizar('tecnico_colaborador_id', id)}
              rolFiltro="tecnico"
              etiqueta="Técnico colaborador (opcional)"
              vacio="Sin técnico colaborador"
            />
            <fieldset disabled={datosBloqueados} className="fieldset-plano">
              <SelectorColaboradora
                valor={datos.empresa_colaboradora_id}
                onCambiar={(id) => actualizar('empresa_colaboradora_id', id)}
                rolFiltro="empresa"
                etiqueta="Empresa colaboradora (opcional)"
                vacio="Sin empresa colaboradora"
              />
            </fieldset>
            <SelectorColaboradora
              valor={datos.segundo_tecnico_id}
              onCambiar={(id) => actualizar('segundo_tecnico_id', id)}
              rolFiltro="tecnico"
              etiqueta="Segundo técnico (opcional)"
              vacio="Sin segundo técnico"
            />
            {datos.segundo_tecnico_id && (
              <>
                <label>
                  Reparto entre los dos técnicos
                  <select
                    value={datos.modo_dos_tecnicos ?? '50_50'}
                    onChange={(e) =>
                      actualizar('modo_dos_tecnicos', e.target.value as '50_50' | 'tecnico_desmontador')
                    }
                  >
                    <option value="50_50">50 / 50 (trabajan a medias)</option>
                    <option value="tecnico_desmontador">Técnico + Desmontador</option>
                  </select>
                </label>
                {datos.modo_dos_tecnicos === 'tecnico_desmontador' && (
                  <label>
                    % del desmontaje para el desmontador
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={datos.desmontador_desmontaje_pct}
                      onChange={(e) =>
                        actualizar('desmontador_desmontaje_pct', Number(e.target.value))
                      }
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                )}
              </>
            )}
            <SelectorPerito
              valor={datos.perito_usuario_id}
              onCambiar={(id) => actualizar('perito_usuario_id', id)}
              empresaColaboradoraId={datos.empresa_colaboradora_id}
            />
            {datos.perito_usuario_id && (
              <p className="nota-campo">
                Peritaje:{' '}
                <strong>
                  {{ pendiente: 'Pendiente', aprobado: 'Aprobado', rechazado: 'Rechazado' }[estadoPeritaje]}
                </strong>
              </p>
            )}
            <p className="nota-campo">
              El técnico colaborador podrá editar esta ficha. La empresa colaboradora solo la ve.
            </p>
          </fieldset>
        )}

        {(
          <SeccionComisiones
            reparto={{
              tecnico: datos.comision_tecnico_pct,
              empresa: datos.comision_empresa_pct,
              taller: datos.comision_taller_pct,
            }}
            hayTecnico
            hayEmpresa
            resaltar={
              profile?.rol === 'tecnico' ? 'tecnico' : profile?.rol === 'empresa' ? 'empresa' : null
            }
            soloLectura={soloLectura || datosBloqueados}
            onCambiar={(parte, valor) =>
              actualizar(
                parte === 'tecnico'
                  ? 'comision_tecnico_pct'
                  : parte === 'empresa'
                    ? 'comision_empresa_pct'
                    : 'comision_taller_pct',
                valor
              )
            }
          />
        )}

        {esReparacionActiva && (
          <fieldset disabled={soloLectura}>
            <legend>Desmontaje</legend>
            <label className="etiqueta-checkbox">
              <input
                name="desmontaje_propio"
                type="checkbox"
                checked={datos.desmontaje_propio ?? true}
                onChange={(e) => actualizar('desmontaje_propio', e.target.checked)}
              />
              Desmontaje hecho por mí
            </label>

            {!datos.desmontaje_propio && (
              <label>
                Técnico de desmontaje
                <input
                  name="desmontado_por"
                  value={datos.desmontado_por ?? ''}
                  onChange={(e) => actualizar('desmontado_por', capitalizarPalabras(e.target.value))}
                />
              </label>
            )}
          </fieldset>
        )}

        <fieldset disabled={soloLectura}>
          <legend>Observaciones y adjuntos</legend>
          <label>
            <textarea
              name="observaciones"
              rows={3}
              value={datos.observaciones ?? ''}
              onChange={(e) => actualizar('observaciones', e.target.value)}
              placeholder="Incidencias, estado previo, acuerdos verbales..."
            />
          </label>

          {esNuevo ? (
            <AdjuntosPendientes
              adjuntos={adjuntosPendientes}
              onAgregar={(archivo, descripcion) => agregarPendiente(setAdjuntosPendientes, archivo, descripcion)}
              onEliminar={(id) => eliminarPendiente(setAdjuntosPendientes, id)}
            />
          ) : (
            <GaleriaAdjuntos reparacionId={cocheId} soloLectura={soloLectura} />
          )}
        </fieldset>

        {esReparacionActiva && (
          <fieldset disabled={soloLectura}>
            <legend>Facturación y cobro</legend>
            <div className="checks-fila">
              <label className="etiqueta-checkbox">
                <input
                  name="facturado"
                  type="checkbox"
                  checked={datos.facturado}
                  disabled={!tienePresupuesto}
                  onChange={(e) => actualizar('facturado', e.target.checked)}
                />
                Facturado
              </label>

              <label className="etiqueta-checkbox">
                <input
                  name="enviado"
                  type="checkbox"
                  checked={datos.enviado}
                  onChange={(e) => marcarEnviado(e.target.checked)}
                />
                Enviado
              </label>

              <label className="etiqueta-checkbox">
                <input
                  name="pagado"
                  type="checkbox"
                  checked={datos.pagado}
                  onChange={(e) => marcarPagado(e.target.checked)}
                />
                Pagado
              </label>
            </div>

            {!tienePresupuesto && (
              <p className="nota-campo">No se puede facturar una reparación sin presupuesto.</p>
            )}

            <div className="grid-campos">
              {datos.enviado && (
                <label>
                  Fecha de envío
                  <input
                    name="fecha_enviado"
                    type="date"
                    value={aInputDate(datos.fecha_enviado)}
                    onChange={(e) => actualizar('fecha_enviado', deInputDate(e.target.value))}
                  />
                </label>
              )}
              {datos.pagado && (
                <label>
                  Fecha de cobro
                  <input
                    name="fecha_pagado"
                    type="date"
                    value={aInputDate(datos.fecha_pagado)}
                    onChange={(e) => actualizar('fecha_pagado', deInputDate(e.target.value))}
                  />
                </label>
              )}
            </div>

            {datos.facturado && (
              <label>
                Nº factura
                <input
                  name="num_factura"
                  value={datos.num_factura ?? ''}
                  onChange={(e) => actualizar('num_factura', e.target.value)}
                />
              </label>
            )}
          </fieldset>
        )}

        {!soloLectura && faltaCliente && (
          <p className="mensaje-error">El cliente es obligatorio</p>
        )}
        {error && <p className="mensaje-error">{error}</p>}

        {!soloLectura && (
          <button type="submit" disabled={guardando || faltaCliente}>
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        )}
      </form>
    </div>
  )
}
