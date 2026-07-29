import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { CamposEntidad } from './CamposEntidad'
import { Modal } from './Modal'
import { entidadVacia, type Entidad, type EntidadFormulario } from '../lib/tipos'
import { EnlaceVolver } from './EnlaceVolver'
import { useSuplantacion } from '../contexts/SuplantacionContext'

interface Props {
  tabla: 'empresas' | 'clientes'
  columnaFk: 'empresa_id' | 'cliente_id'
  etiqueta: string
  etiquetaPlural: string
  // Contenido extra bajo la cabecera (p. ej. "Clientes con usuario").
  encabezadoExtra?: import('react').ReactNode
  // Título de la sección del catálogo (p. ej. "Empresas (catálogo)").
  tituloCatalogo?: string
}

export function GestionEntidades({
  tabla,
  columnaFk,
  etiqueta,
  etiquetaPlural,
  encabezadoExtra,
  tituloCatalogo,
}: Props) {
  const nuevaPalabra = tabla === 'empresas' ? 'Nueva' : 'Nuevo'
  const estaEntidad = tabla === 'empresas' ? 'esta empresa' : 'este cliente'

  const [entidades, setEntidades] = useState<Entidad[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')

  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [formularioAbierto, setFormularioAbierto] = useState(false)
  const [datos, setDatos] = useState<EntidadFormulario>(entidadVacia())
  const [guardando, setGuardando] = useState(false)

  const [confirmandoId, setConfirmandoId] = useState<string | null>(null)
  const [eliminando, setEliminando] = useState(false)
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null)
  const { filtroUsuarioId } = useSuplantacion()

  const cargar = useCallback(async () => {
    setCargando(true)
    // Modo soporte del admin: solo el catálogo de la cuenta elegida.
    // Sin cuenta elegida ve todas, que es lo que le deja RLS.
    let consulta = supabase
      .from(tabla)
      .select('*')
      .order('nombre_comercial', { ascending: true })
    if (filtroUsuarioId) consulta = consulta.eq('creado_por', filtroUsuarioId)
    const { data, error } = await consulta

    if (error) setError('No se pudo cargar la lista.')
    else setEntidades(data ?? [])
    setCargando(false)
  }, [tabla, filtroUsuarioId])

  useEffect(() => {
    cargar()
  }, [cargar])

  function actualizar<K extends keyof EntidadFormulario>(campo: K, valor: EntidadFormulario[K]) {
    setDatos((prev) => ({ ...prev, [campo]: valor }))
  }

  function abrirNuevo() {
    setEditandoId(null)
    setDatos(entidadVacia())
    setFormularioAbierto(true)
  }

  function abrirEdicion(entidad: Entidad) {
    setEditandoId(entidad.id)
    setDatos(entidad)
    setFormularioAbierto(true)
  }

  function cancelar() {
    setFormularioAbierto(false)
    setEditandoId(null)
  }

  const entidadConfirmando = entidades.find((e) => e.id === confirmandoId) ?? null

  const entidadesFiltradas = busqueda.trim()
    ? entidades.filter((e) => e.nombre_comercial.toLowerCase().includes(busqueda.trim().toLowerCase()))
    : entidades

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)

    const resultado = editandoId
      ? await supabase.from(tabla).update(datos).eq('id', editandoId)
      : await supabase.from(tabla).insert(datos)

    setGuardando(false)

    if (resultado.error) {
      setError('No se pudo guardar: ' + resultado.error.message)
      return
    }

    setFormularioAbierto(false)
    setEditandoId(null)
    await cargar()
  }

  async function confirmarEliminar(entidad: Entidad) {
    setErrorEliminar(null)
    setEliminando(true)
    const { count } = await supabase
      .from('reparaciones')
      .select('id', { count: 'exact', head: true })
      .eq(columnaFk, entidad.id)

    if (count && count > 0) {
      setErrorEliminar(
        `No se puede eliminar: hay ${count} reparación${count === 1 ? '' : 'es'} asignada${count === 1 ? '' : 's'} a ${entidad.nombre_comercial}.`
      )
      setEliminando(false)
      setConfirmandoId(null)
      return
    }

    await supabase.from(tabla).delete().eq('id', entidad.id)
    setEliminando(false)
    setConfirmandoId(null)
    await cargar()
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/" />
        <h1>Gestión de {etiquetaPlural.toLowerCase()}</h1>
      </header>

      {encabezadoExtra}

      {tituloCatalogo && !formularioAbierto && <h2>{tituloCatalogo}</h2>}

      {!formularioAbierto && (
        <div className="acciones-lista">
          <button type="button" className="boton boton-cta" onClick={abrirNuevo}>
            {nuevaPalabra} {etiqueta.toLowerCase()} (catálogo)
          </button>
        </div>
      )}

      {error && <p className="mensaje-error">{error}</p>}
      {errorEliminar && <p className="mensaje-error">{errorEliminar}</p>}

      {formularioAbierto && (
        <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
          <fieldset>
            <legend>
              {editandoId ? `Editar ${etiqueta.toLowerCase()}` : `${nuevaPalabra} ${etiqueta.toLowerCase()}`}
            </legend>

            <CamposEntidad
              datos={datos}
              actualizar={actualizar}
              parteDestacada={tabla === 'clientes' ? 'cliente' : 'empresa'}
            />
          </fieldset>

          <div className="acciones-lista">
            <button type="submit" disabled={guardando}>
              {guardando ? 'Guardando...' : 'Guardar'}
            </button>
            <button type="button" className="boton-secundario" onClick={cancelar}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {!formularioAbierto && entidades.length > 0 && (
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder={`Buscar ${etiquetaPlural.toLowerCase()} por nombre...`}
          className="buscador-entidades"
        />
      )}

      {!formularioAbierto && (
        <>
          {cargando && <p className="mensaje-carga">Cargando...</p>}
          {!cargando && entidades.length === 0 && <p>Todavía no hay {etiquetaPlural.toLowerCase()}.</p>}
          {!cargando && entidades.length > 0 && entidadesFiltradas.length === 0 && (
            <p className="nota-campo">Ninguna coincide con "{busqueda}".</p>
          )}

          <ul className="lista-entidades">
            {entidadesFiltradas.map((entidad) => (
              <li key={entidad.id} className="tarjeta fila-entidad">
                <div className="fila-entidad-info">
                  <strong>{entidad.nombre_comercial}</strong>
                  <span className="nota-campo">
                    {tabla === 'clientes' ? entidad.comision_cliente_pct : entidad.comision_empresa_pct}
                    %{entidad.cif_nif ? ` · ${entidad.cif_nif}` : ''}
                  </span>
                </div>
                <div className="fila-entidad-acciones">
                  <button type="button" className="boton-secundario boton-pequeno" onClick={() => abrirEdicion(entidad)}>
                    Editar
                  </button>
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => setConfirmandoId(entidad.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {entidadConfirmando && (
        <Modal titulo={`Eliminar ${etiqueta.toLowerCase()}`} onCerrar={() => setConfirmandoId(null)}>
          <p>
            ¿Eliminar {estaEntidad}? Se borrarán también todos sus datos.
          </p>
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              disabled={eliminando}
              onClick={() => confirmarEliminar(entidadConfirmando)}
            >
              {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setConfirmandoId(null)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
