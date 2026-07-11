import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { calcularPrecioAFacturar, formatearEuros } from '../lib/calculo'
import { subirArchivo, extensionDe, borrarArchivo } from '../lib/storage'
import { capitalizarPalabras } from '../lib/texto'
import { aInputDatetime, deInputDatetime, aInputDate, deInputDate, hoyInputDate } from '../lib/fechas'
import { cocheVacio, type CocheFormulario, type Entidad, type TipoTrabajo } from '../lib/tipos'
import { useAuth } from '../contexts/AuthContext'
import { CampoFoto } from '../components/CampoFoto'
import { GaleriaAdjuntos } from '../components/GaleriaAdjuntos'
import { AdjuntosPendientes, type AdjuntoPendiente } from '../components/AdjuntosPendientes'
import { SelectorEntidad } from '../components/SelectorEntidad'
import { ListaPresupuestos } from '../components/ListaPresupuestos'
import { Modal } from '../components/Modal'

const TIPOS_TRABAJO: TipoTrabajo[] = ['Granizo', 'Golpe de parking', 'Colisión']

export function FichaCoche() {
  const { id } = useParams()
  const esNuevo = !id
  const navigate = useNavigate()
  const { profile } = useAuth()
  const esEmpresa = profile?.rol === 'empresa'

  const [cocheId] = useState(() => id ?? crypto.randomUUID())
  const [datos, setDatos] = useState<CocheFormulario>(cocheVacio())
  const [campanasPrevias, setCampanasPrevias] = useState<string[]>([])
  const [cargando, setCargando] = useState(!esNuevo)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [adjuntosPendientes, setAdjuntosPendientes] = useState<AdjuntoPendiente[]>([])
  const [porcentajeManual, setPorcentajeManual] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false)
  const [clienteEntidad, setClienteEntidad] = useState<Entidad | null>(null)

  function agregarAdjuntoPendiente(archivo: File, descripcion: string) {
    const previewUrl = URL.createObjectURL(archivo)
    setAdjuntosPendientes((prev) => [
      ...prev,
      { id: crypto.randomUUID(), archivo, descripcion, previewUrl },
    ])
  }

  function eliminarAdjuntoPendiente(id: string) {
    setAdjuntosPendientes((prev) => {
      const objetivo = prev.find((a) => a.id === id)
      if (objetivo) URL.revokeObjectURL(objetivo.previewUrl)
      return prev.filter((a) => a.id !== id)
    })
  }

  useEffect(() => {
    supabase
      .from('coches')
      .select('campana')
      .not('campana', 'is', null)
      .then(({ data }) => {
        if (!data) return
        const unicas = Array.from(new Set(data.map((c) => c.campana).filter(Boolean))) as string[]
        setCampanasPrevias(unicas)
      })
  }, [])

  useEffect(() => {
    if (esNuevo) return

    supabase
      .from('coches')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (error) {
          setError('No se pudo cargar el coche.')
        } else if (data) {
          setDatos(data)
        }
        setCargando(false)
      })
  }, [id, esNuevo])

  function actualizar<K extends keyof CocheFormulario>(campo: K, valor: CocheFormulario[K]) {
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
      .then(({ data }) => setClienteEntidad(data ?? null))
  }, [datos.cliente_id])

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

  async function handleEliminar() {
    if (esNuevo) return

    setEliminando(true)

    const { data: adjuntos } = await supabase
      .from('adjuntos')
      .select('archivo_url')
      .eq('coche_id', cocheId)

    const rutasStorage = [
      ...(adjuntos ?? []).map((a) => a.archivo_url),
      datos.foto_frontal_url,
      datos.foto_trasera_url,
      datos.foto_bastidor_url,
      datos.presupuesto_url,
    ].filter((r): r is string => !!r)

    await Promise.all(rutasStorage.map((ruta) => borrarArchivo(ruta)))

    const { error: errorBorrado } = await supabase.from('coches').delete().eq('id', cocheId)

    if (errorBorrado) {
      setEliminando(false)
      setConfirmandoEliminar(false)
      setError('No se pudo eliminar el coche: ' + errorBorrado.message)
      return
    }

    navigate('/')
  }

  const precioAFacturar = calcularPrecioAFacturar(datos)
  const tienePresupuesto = datos.precio_total != null
  const faltanEmpresaOCliente = !datos.empresa_id || !datos.cliente_id

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (faltanEmpresaOCliente) {
      setError('Empresa y cliente son obligatorios')
      return
    }

    setGuardando(true)

    const payload = {
      ...datos,
      desmontado_por: datos.desmontaje_propio ? '' : datos.desmontado_por,
    }

    const resultado = esNuevo
      ? await supabase
          .from('coches')
          .insert({ id: cocheId, ...payload })
          .select('id')
          .single()
      : await supabase.from('coches').update(payload).eq('id', id).select('id').single()

    if (resultado.error) {
      setGuardando(false)
      setError('No se pudo guardar: ' + resultado.error.message)
      return
    }

    if (esNuevo && adjuntosPendientes.length > 0) {
      for (const pendiente of adjuntosPendientes) {
        try {
          const ruta = `adjuntos/${cocheId}/${pendiente.id}.${extensionDe(pendiente.archivo.name)}`
          await subirArchivo(ruta, pendiente.archivo)
          await supabase.from('adjuntos').insert({
            id: pendiente.id,
            coche_id: cocheId,
            archivo_url: ruta,
            descripcion: pendiente.descripcion || null,
          })
        } catch {
          // Se ignora: el coche ya quedó guardado: el adjunto se puede reintentar desde su ficha.
        }
      }
    }

    setGuardando(false)
    navigate('/')
  }

  if (cargando) return <p className="mensaje-carga">Cargando...</p>

  if (esNuevo && esEmpresa) {
    return (
      <div className="pantalla">
        <header className="cabecera-pagina">
          <Link to="/" className="enlace-volver">
            ← Volver
          </Link>
          <h1>Nuevo coche</h1>
        </header>
        <p className="mensaje-error">No tienes permiso para crear coches.</p>
      </div>
    )
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>{esNuevo ? 'Nuevo coche' : 'Ficha del coche'}</h1>
        {!esNuevo && (
          <div className="acciones-lista">
            <Link to={`/coches/${cocheId}/presupuesto/nuevo`} className="boton-secundario">
              + Nuevo presupuesto
            </Link>
            {!esEmpresa && (
              <button
                type="button"
                className="boton-peligro"
                disabled={eliminando}
                onClick={() => setConfirmandoEliminar(true)}
              >
                {eliminando ? 'Eliminando...' : 'Eliminar coche'}
              </button>
            )}
          </div>
        )}
      </header>

      {confirmandoEliminar && (
        <Modal titulo="Eliminar coche" onCerrar={() => setConfirmandoEliminar(false)}>
          <p>¿Eliminar este coche? Se borrarán también sus adjuntos. Esta acción no se puede deshacer.</p>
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

      <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
        <div className="precio-destacado">
          <span>Precio a facturar</span>
          <strong>{formatearEuros(precioAFacturar)}</strong>
          {!tienePresupuesto && <span className="etiqueta-pendiente">Sin presupuesto</span>}
        </div>

        <fieldset disabled={esEmpresa}>
          <legend>Datos generales</legend>

          <div className="grid-campos grid-cabecera">
            <label>
              Campaña
              <input
                name="campana"
                list="campanas-previas"
                value={datos.campana ?? ''}
                onChange={(e) => actualizar('campana', capitalizarPalabras(e.target.value))}
                placeholder="ej. Bélgica 2026"
              />
              <datalist id="campanas-previas">
                {campanasPrevias.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>

            <label>
              Tipo de trabajo
              <select
                name="tipo_trabajo"
                value={datos.tipo_trabajo}
                onChange={(e) => actualizar('tipo_trabajo', e.target.value as TipoTrabajo)}
              >
                {TIPOS_TRABAJO.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <SelectorEntidad
              tabla="empresas"
              etiqueta="Empresa"
              valor={datos.empresa_id}
              onCambiar={(id, entidad) => {
                actualizar('empresa_id', id)
                if (!porcentajeManual && entidad) actualizar('porcentaje', entidad.porcentaje)
              }}
              requerido
            />

            <SelectorEntidad
              tabla="clientes"
              etiqueta="Cliente"
              valor={datos.cliente_id}
              onCambiar={(id, entidad) => {
                actualizar('cliente_id', id)
                if (!porcentajeManual && entidad) actualizar('porcentaje', entidad.porcentaje)
              }}
              requerido
            />

            <label>
              Porcentaje (%)
              <input
                name="porcentaje"
                type="number"
                step="1"
                value={datos.porcentaje}
                onChange={(e) => {
                  setPorcentajeManual(true)
                  actualizar('porcentaje', Number(e.target.value))
                }}
              />
            </label>
          </div>
        </fieldset>

        <fieldset disabled={esEmpresa}>
          <legend>Datos del coche</legend>

          <div className="grid-campos">
            <label>
              Marca
              <input
                name="marca"
                value={datos.marca ?? ''}
                onChange={(e) => actualizar('marca', e.target.value)}
              />
            </label>
            <label>
              Modelo
              <input
                name="modelo"
                value={datos.modelo ?? ''}
                onChange={(e) => actualizar('modelo', e.target.value)}
              />
            </label>
            <label>
              Color
              <input
                name="color"
                value={datos.color ?? ''}
                onChange={(e) => actualizar('color', e.target.value)}
              />
            </label>
            <label>
              Matrícula
              <input
                name="matricula"
                value={datos.matricula ?? ''}
                onChange={(e) => actualizar('matricula', e.target.value)}
              />
            </label>
            <label>
              Bastidor (VIN)
              <input
                name="bastidor"
                value={datos.bastidor ?? ''}
                onChange={(e) => actualizar('bastidor', e.target.value)}
              />
            </label>
          </div>

          <div className="grid-campos">
            <label>
              Hora inicio
              <input
                name="hora_inicio"
                type="datetime-local"
                value={aInputDatetime(datos.hora_inicio)}
                onChange={(e) => actualizar('hora_inicio', deInputDatetime(e.target.value))}
              />
            </label>
            <label>
              Hora fin
              <input
                name="hora_fin"
                type="datetime-local"
                value={aInputDatetime(datos.hora_fin)}
                onChange={(e) => actualizar('hora_fin', deInputDatetime(e.target.value))}
              />
            </label>
          </div>

          <div className="fotos-coche">
            <CampoFoto
              label="Foto frontal"
              ruta={datos.foto_frontal_url}
              cocheId={cocheId}
              nombreArchivo="frontal"
              soloLectura={esEmpresa}
              onSubido={(ruta) => actualizar('foto_frontal_url', ruta)}
            />
            <CampoFoto
              label="Foto trasera"
              ruta={datos.foto_trasera_url}
              cocheId={cocheId}
              nombreArchivo="trasera"
              soloLectura={esEmpresa}
              onSubido={(ruta) => actualizar('foto_trasera_url', ruta)}
            />
            <CampoFoto
              label="Foto bastidor (VIN)"
              ruta={datos.foto_bastidor_url}
              cocheId={cocheId}
              nombreArchivo="bastidor"
              soloLectura={esEmpresa}
              onSubido={(ruta) => actualizar('foto_bastidor_url', ruta)}
            />
          </div>
        </fieldset>

        <fieldset disabled={esEmpresa}>
          <legend>Presupuesto</legend>
          <p className="nota-campo">
            El presupuesto es opcional al crear el coche. Puedes añadirlo o corregirlo aquí.
          </p>

          <CampoFoto
            label="Foto o PDF del presupuesto"
            ruta={datos.presupuesto_url}
            cocheId={cocheId}
            nombreArchivo="presupuesto"
            accept="image/*,application/pdf"
            soloLectura={esEmpresa}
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
        </fieldset>

        {!esNuevo && (
          <fieldset>
            <legend>Presupuestos</legend>
            <ListaPresupuestos cocheId={cocheId} coche={datos} cliente={clienteEntidad} />
          </fieldset>
        )}

        <fieldset disabled={esEmpresa}>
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

        <fieldset disabled={esEmpresa}>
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
              onAgregar={agregarAdjuntoPendiente}
              onEliminar={eliminarAdjuntoPendiente}
            />
          ) : (
            <GaleriaAdjuntos cocheId={cocheId} soloLectura={esEmpresa} />
          )}
        </fieldset>

        <fieldset disabled={esEmpresa}>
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
            <p className="nota-campo">No se puede facturar un coche sin presupuesto.</p>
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

        {!esEmpresa && faltanEmpresaOCliente && (
          <p className="mensaje-error">Empresa y cliente son obligatorios</p>
        )}
        {error && <p className="mensaje-error">{error}</p>}

        {!esEmpresa && (
          <button type="submit" disabled={guardando || faltanEmpresaOCliente}>
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        )}
      </form>
    </div>
  )
}
