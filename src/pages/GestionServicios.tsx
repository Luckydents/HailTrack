import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { Modal } from '../components/Modal'
import { formatearEuros } from '../lib/calculo'
import { servicioVacio, type Servicio, type ServicioFormulario } from '../lib/tipos'
import { EnlaceVolver } from '../components/EnlaceVolver'
import { useSuplantacion } from '../contexts/SuplantacionContext'

export function GestionServicios() {
  const [servicios, setServicios] = useState<Servicio[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [formularioAbierto, setFormularioAbierto] = useState(false)
  const [datos, setDatos] = useState<ServicioFormulario>(servicioVacio())
  const [guardando, setGuardando] = useState(false)

  const [confirmandoId, setConfirmandoId] = useState<string | null>(null)
  const [eliminando, setEliminando] = useState(false)
  const { filtroUsuarioId } = useSuplantacion()

  const cargar = useCallback(async () => {
    setCargando(true)
    // Modo soporte del admin: solo el catálogo de la cuenta elegida.
    // Sin cuenta elegida ve todas, que es lo que le deja RLS.
    let consulta = supabase
      .from('servicios')
      .select('*')
      .order('titulo', { ascending: true })
    if (filtroUsuarioId) consulta = consulta.eq('creado_por', filtroUsuarioId)
    const { data, error } = await consulta
    if (error) setError('No se pudo cargar la lista.')
    else setServicios(data ?? [])
    setCargando(false)
  }, [filtroUsuarioId])

  useEffect(() => {
    cargar()
  }, [cargar])

  function abrirNuevo() {
    setEditandoId(null)
    setDatos(servicioVacio())
    setFormularioAbierto(true)
  }

  function abrirEdicion(s: Servicio) {
    setEditandoId(s.id)
    setDatos({ titulo: s.titulo, descripcion: s.descripcion, precio: s.precio })
    setFormularioAbierto(true)
  }

  function cancelar() {
    setFormularioAbierto(false)
    setEditandoId(null)
  }

  const servicioConfirmando = servicios.find((s) => s.id === confirmandoId) ?? null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    const valores = {
      titulo: datos.titulo,
      descripcion: datos.descripcion || null,
      precio: datos.precio,
    }
    const resultado = editandoId
      ? await supabase.from('servicios').update(valores).eq('id', editandoId)
      : await supabase.from('servicios').insert(valores)
    setGuardando(false)
    if (resultado.error) {
      setError('No se pudo guardar: ' + resultado.error.message)
      return
    }
    setFormularioAbierto(false)
    setEditandoId(null)
    await cargar()
  }

  async function confirmarEliminar(s: Servicio) {
    setEliminando(true)
    await supabase.from('servicios').delete().eq('id', s.id)
    setEliminando(false)
    setConfirmandoId(null)
    await cargar()
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/" />
        <h1>Servicios</h1>
      </header>

      {!formularioAbierto && (
        <div className="acciones-lista">
          <button type="button" className="boton-cta" onClick={abrirNuevo}>
            Nuevo servicio
          </button>
        </div>
      )}

      {error && <p className="mensaje-error">{error}</p>}

      {formularioAbierto && (
        <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
          <fieldset>
            <legend>{editandoId ? 'Editar servicio' : 'Nuevo servicio'}</legend>
            <label>
              Título
              <input
                value={datos.titulo}
                onChange={(e) => setDatos((p) => ({ ...p, titulo: e.target.value }))}
                required
                autoFocus
              />
            </label>
            <label>
              Descripción
              <textarea
                value={datos.descripcion ?? ''}
                onChange={(e) => setDatos((p) => ({ ...p, descripcion: e.target.value }))}
              />
            </label>
            <label>
              Precio (€)
              <input
                type="number"
                step="0.01"
                min={0}
                value={datos.precio}
                onChange={(e) => setDatos((p) => ({ ...p, precio: Number(e.target.value) }))}
                onFocus={(e) => e.target.select()}
                required
              />
            </label>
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

      {!formularioAbierto && (
        <>
          {cargando && <p className="mensaje-carga">Cargando...</p>}
          {!cargando && servicios.length === 0 && <p>Todavía no hay servicios.</p>}

          <ul className="lista-entidades">
            {servicios.map((s) => (
              <li key={s.id} className="tarjeta fila-entidad">
                <div className="fila-entidad-info">
                  <strong>{s.titulo}</strong>
                  <span className="nota-campo">{formatearEuros(s.precio)}</span>
                </div>
                <div className="fila-entidad-acciones">
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => abrirEdicion(s)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => setConfirmandoId(s.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {servicioConfirmando && (
        <Modal titulo="Eliminar servicio" onCerrar={() => setConfirmandoId(null)}>
          <p>
            ¿Eliminar el servicio "{servicioConfirmando.titulo}"? Los presupuestos que ya lo usan no
            se ven afectados (guardan su copia), solo desaparece del catálogo para futuros
            presupuestos.
          </p>
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              disabled={eliminando}
              onClick={() => confirmarEliminar(servicioConfirmando)}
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
