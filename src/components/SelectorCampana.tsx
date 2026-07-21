import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { Modal } from './Modal'
import type { Campana } from '../lib/tipos'
import { Desplegable } from './Desplegable'

interface Props {
  valor: string | null
  onCambiar: (nombre: string | null) => void
}

export function SelectorCampana({ valor, onCambiar }: Props) {
  const [campanas, setCampanas] = useState<Campana[]>([])
  const [modalAbierto, setModalAbierto] = useState(false)
  const [nombreNuevo, setNombreNuevo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    const { data } = await supabase.from('campanas').select('*').order('nombre', { ascending: true })
    setCampanas(data ?? [])
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  function abrirModal() {
    setError(null)
    setNombreNuevo('')
    setModalAbierto(true)
  }

  async function crear(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)

    const { data, error } = await supabase
      .from('campanas')
      .insert({ nombre: nombreNuevo })
      .select()
      .single()

    setGuardando(false)

    if (error) {
      setError('No se pudo crear: ' + error.message)
      return
    }

    setCampanas((prev) => [...prev, data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
    onCambiar(data.nombre)
    setModalAbierto(false)
  }

  return (
    <div className="selector-entidad">
      <label>
        <span>Campaña</span>
        <Desplegable
          valor={valor ?? ''}
          onCambiar={(v) => onCambiar(v || null)}
          placeholder="Sin campaña"
          opciones={[
            { valor: '', etiqueta: 'Sin campaña' },
            ...campanas.map((c) => ({ valor: c.nombre, etiqueta: c.nombre })),
          ]}
        />
      </label>

      <button type="button" className="boton-enlace" onClick={abrirModal} aria-label="Crear campaña nueva">
        +
      </button>

      {modalAbierto && (
        <Modal titulo="Nueva campaña" onCerrar={() => setModalAbierto(false)}>
          <form className="formulario-ficha" onSubmit={crear}>
            <label>
              Nombre
              <input
                value={nombreNuevo}
                onChange={(e) => setNombreNuevo(e.target.value)}
                required
                autoFocus
              />
            </label>

            {error && <p className="mensaje-error">{error}</p>}

            <div className="acciones-lista">
              <button type="submit" disabled={guardando}>
                {guardando ? 'Creando...' : 'Crear'}
              </button>
              <button type="button" className="boton-secundario" onClick={() => setModalAbierto(false)}>
                Cancelar
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
