import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { Modal } from '../components/Modal'
import type { Campana } from '../lib/tipos'
import { EnlaceVolver } from '../components/EnlaceVolver'
import { useSuplantacion } from '../contexts/SuplantacionContext'

export function GestionCampanas() {
  const [campanas, setCampanas] = useState<Campana[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [formularioAbierto, setFormularioAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)

  const [confirmandoId, setConfirmandoId] = useState<string | null>(null)
  const [eliminando, setEliminando] = useState(false)
  const { filtroUsuarioId } = useSuplantacion()

  const cargar = useCallback(async () => {
    setCargando(true)
    // Modo soporte del admin: solo el catálogo de la cuenta elegida.
    // Sin cuenta elegida ve todas, que es lo que le deja RLS.
    let consulta = supabase
      .from('campanas')
      .select('*')
      .order('nombre', { ascending: true })
    if (filtroUsuarioId) consulta = consulta.eq('creado_por', filtroUsuarioId)
    const { data, error } = await consulta

    if (error) setError('No se pudo cargar la lista.')
    else setCampanas(data ?? [])
    setCargando(false)
  }, [filtroUsuarioId])

  useEffect(() => {
    cargar()
  }, [cargar])

  function abrirNuevo() {
    setEditandoId(null)
    setNombre('')
    setFormularioAbierto(true)
  }

  function abrirEdicion(campana: Campana) {
    setEditandoId(campana.id)
    setNombre(campana.nombre)
    setFormularioAbierto(true)
  }

  function cancelar() {
    setFormularioAbierto(false)
    setEditandoId(null)
  }

  const campanaConfirmando = campanas.find((c) => c.id === confirmandoId) ?? null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)

    const resultado = editandoId
      ? await supabase.from('campanas').update({ nombre }).eq('id', editandoId)
      : await supabase.from('campanas').insert({ nombre })

    setGuardando(false)

    if (resultado.error) {
      setError('No se pudo guardar: ' + resultado.error.message)
      return
    }

    setFormularioAbierto(false)
    setEditandoId(null)
    await cargar()
  }

  async function confirmarEliminar(campana: Campana) {
    setEliminando(true)
    await supabase.from('campanas').delete().eq('id', campana.id)
    setEliminando(false)
    setConfirmandoId(null)
    await cargar()
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/" />
        <h1>Gestión de campañas</h1>
      </header>

      {!formularioAbierto && (
        <div className="acciones-lista">
          <button type="button" className="boton-cta" onClick={abrirNuevo}>
            Nueva campaña
          </button>
        </div>
      )}

      {error && <p className="mensaje-error">{error}</p>}

      {formularioAbierto && (
        <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
          <fieldset>
            <legend>{editandoId ? 'Editar campaña' : 'Nueva campaña'}</legend>
            <label>
              Nombre
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                required
                autoFocus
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
          {!cargando && campanas.length === 0 && <p>Todavía no hay campañas.</p>}

          <ul className="lista-entidades">
            {campanas.map((c) => (
              <li key={c.id} className="tarjeta fila-entidad">
                <div className="fila-entidad-info">
                  <strong>{c.nombre}</strong>
                </div>
                <div className="fila-entidad-acciones">
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => abrirEdicion(c)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => setConfirmandoId(c.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {campanaConfirmando && (
        <Modal titulo="Eliminar campaña" onCerrar={() => setConfirmandoId(null)}>
          <p>
            ¿Eliminar la campaña "{campanaConfirmando.nombre}"? Las reparaciones que ya la usan no se
            ven afectadas, solo desaparece del desplegable para futuras reparaciones.
          </p>
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              disabled={eliminando}
              onClick={() => confirmarEliminar(campanaConfirmando)}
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
