import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { Modal } from '../components/Modal'
import type { Descuento } from '../lib/tipos'
import { EnlaceVolver } from '../components/EnlaceVolver'
import { useSuplantacion } from '../contexts/SuplantacionContext'

export function GestionDescuentos() {
  const [descuentos, setDescuentos] = useState<Descuento[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [formularioAbierto, setFormularioAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [porcentaje, setPorcentaje] = useState(0)
  const [guardando, setGuardando] = useState(false)

  const [confirmandoId, setConfirmandoId] = useState<string | null>(null)
  const [eliminando, setEliminando] = useState(false)
  const { filtroUsuarioId } = useSuplantacion()

  const cargar = useCallback(async () => {
    setCargando(true)
    // Modo soporte del admin: solo el catálogo de la cuenta elegida.
    // Sin cuenta elegida ve todas, que es lo que le deja RLS.
    let consulta = supabase
      .from('descuentos')
      .select('*')
      .order('nombre', { ascending: true })
    if (filtroUsuarioId) consulta = consulta.eq('creado_por', filtroUsuarioId)
    const { data, error } = await consulta

    if (error) setError('No se pudo cargar la lista.')
    else setDescuentos(data ?? [])
    setCargando(false)
  }, [filtroUsuarioId])

  useEffect(() => {
    cargar()
  }, [cargar])

  function abrirNuevo() {
    setEditandoId(null)
    setNombre('')
    setPorcentaje(0)
    setFormularioAbierto(true)
  }

  function abrirEdicion(d: Descuento) {
    setEditandoId(d.id)
    setNombre(d.nombre)
    setPorcentaje(d.porcentaje)
    setFormularioAbierto(true)
  }

  function cancelar() {
    setFormularioAbierto(false)
    setEditandoId(null)
  }

  const descuentoConfirmando = descuentos.find((d) => d.id === confirmandoId) ?? null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)

    const valores = { nombre, porcentaje }
    const resultado = editandoId
      ? await supabase.from('descuentos').update(valores).eq('id', editandoId)
      : await supabase.from('descuentos').insert(valores)

    setGuardando(false)

    if (resultado.error) {
      setError('No se pudo guardar: ' + resultado.error.message)
      return
    }

    setFormularioAbierto(false)
    setEditandoId(null)
    await cargar()
  }

  async function confirmarEliminar(d: Descuento) {
    setEliminando(true)
    await supabase.from('descuentos').delete().eq('id', d.id)
    setEliminando(false)
    setConfirmandoId(null)
    await cargar()
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/" />
        <h1>Descuentos</h1>
      </header>

      {!formularioAbierto && (
        <div className="acciones-lista">
          <button type="button" className="boton-cta" onClick={abrirNuevo}>
            Nuevo descuento
          </button>
        </div>
      )}

      {error && <p className="mensaje-error">{error}</p>}

      {formularioAbierto && (
        <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
          <fieldset>
            <legend>{editandoId ? 'Editar descuento' : 'Nuevo descuento'}</legend>
            <label>
              Nombre
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} required autoFocus />
            </label>
            <label>
              Porcentaje (%)
              <input
                type="number"
                step="0.01"
                min={0}
                max={100}
                value={porcentaje}
                onChange={(e) => setPorcentaje(Number(e.target.value))}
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
          {!cargando && descuentos.length === 0 && <p>Todavía no hay descuentos.</p>}

          <ul className="lista-entidades">
            {descuentos.map((d) => (
              <li key={d.id} className="tarjeta fila-entidad">
                <div className="fila-entidad-info">
                  <strong>{d.nombre}</strong>
                  <span className="nota-campo">−{d.porcentaje}%</span>
                </div>
                <div className="fila-entidad-acciones">
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => abrirEdicion(d)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => setConfirmandoId(d.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {descuentoConfirmando && (
        <Modal titulo="Eliminar descuento" onCerrar={() => setConfirmandoId(null)}>
          <p>
            ¿Eliminar el descuento "{descuentoConfirmando.nombre}"? Los presupuestos que ya lo usan
            no se ven afectados (guardan su porcentaje), solo desaparece del desplegable para futuros
            presupuestos.
          </p>
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              disabled={eliminando}
              onClick={() => confirmarEliminar(descuentoConfirmando)}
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
