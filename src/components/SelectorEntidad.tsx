import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { Modal } from './Modal'
import { CamposEntidad } from './CamposEntidad'
import { entidadVacia, type Entidad } from '../lib/tipos'

interface Props {
  tabla: 'empresas' | 'clientes'
  etiqueta: string
  valor: string | null
  onCambiar: (id: string | null, entidad: Entidad | null) => void
  requerido?: boolean
  // Cuando viene (solo clientes): el desplegable muestra únicamente los clientes
  // de esa cuenta (empresa colaboradora), y "+" los crea en su cuenta.
  creadoPorFiltro?: string | null
}

export function SelectorEntidad({ tabla, etiqueta, valor, onCambiar, requerido = false, creadoPorFiltro = null }: Props) {
  const generoFemenino = tabla === 'empresas'
  const nuevaPalabra = generoFemenino ? 'nueva' : 'nuevo'
  const nuevaPalabraCapital = generoFemenino ? 'Nueva' : 'Nuevo'

  const [entidades, setEntidades] = useState<Entidad[]>([])
  const [modalAbierto, setModalAbierto] = useState(false)
  const [datosNuevo, setDatosNuevo] = useState(entidadVacia())
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    let query = supabase.from(tabla).select('*').order('nombre_comercial', { ascending: true })
    if (tabla === 'clientes') {
      // Con colaboradora: sus clientes. Sin colaboradora: solo los míos. La RLS
      // deja ver también los de las colaboradoras confirmadas, pero en el
      // selector solo queremos los propios salvo que se elija una colaboradora.
      const creador = creadoPorFiltro ?? (await supabase.auth.getUser()).data.user?.id ?? null
      if (creador) query = query.eq('creado_por', creador)
    }
    const { data } = await query
    setEntidades(data ?? [])
  }, [tabla, creadoPorFiltro])

  useEffect(() => {
    cargar()
  }, [cargar])

  function actualizarNuevo<K extends keyof typeof datosNuevo>(
    campo: K,
    val: (typeof datosNuevo)[K]
  ) {
    setDatosNuevo((prev) => ({ ...prev, [campo]: val }))
  }

  function abrirModal() {
    setError(null)
    setDatosNuevo(entidadVacia())
    setModalAbierto(true)
  }

  async function crear(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)

    const fila =
      tabla === 'clientes' && creadoPorFiltro
        ? { ...datosNuevo, creado_por: creadoPorFiltro }
        : datosNuevo
    const { data, error } = await supabase.from(tabla).insert(fila).select().single()
    setGuardando(false)

    if (error) {
      setError('No se pudo crear: ' + error.message)
      return
    }

    setEntidades((prev) =>
      [...prev, data].sort((a, b) => a.nombre_comercial.localeCompare(b.nombre_comercial))
    )
    onCambiar(data.id, data)
    setModalAbierto(false)
  }

  return (
    <div className="selector-entidad">
      <label>
        <span>
          {etiqueta}
          {requerido && <span className="asterisco-requerido"> *</span>}
        </span>
        <select
          value={valor ?? ''}
          onChange={(e) => {
            const id = e.target.value || null
            const entidad = entidades.find((ent) => ent.id === id) ?? null
            onCambiar(id, entidad)
          }}
        >
          <option value="">
            {requerido ? `Selecciona ${etiqueta.toLowerCase()}` : `Sin ${etiqueta.toLowerCase()}`}
          </option>
          {entidades.map((ent) => (
            <option key={ent.id} value={ent.id}>
              {ent.nombre_comercial}
            </option>
          ))}
        </select>
      </label>

      <button type="button" className="boton-enlace" onClick={abrirModal} aria-label={`Crear ${etiqueta.toLowerCase()} ${nuevaPalabra}`}>
        +
      </button>

      {modalAbierto && (
        <Modal
          titulo={`${nuevaPalabraCapital} ${etiqueta.toLowerCase()}`}
          onCerrar={() => setModalAbierto(false)}
        >
          <form className="formulario-ficha" onSubmit={crear}>
            {tabla === 'clientes' && creadoPorFiltro && (
              <p className="mensaje-info">
                Este cliente se creará en la cuenta de la empresa colaboradora.
              </p>
            )}
            <fieldset>
              <CamposEntidad datos={datosNuevo} actualizar={actualizarNuevo} />
            </fieldset>

            {error && <p className="mensaje-error">{error}</p>}

            <div className="acciones-lista">
              <button type="submit" disabled={guardando}>
                {guardando ? 'Creando...' : 'Crear'}
              </button>
              <button
                type="button"
                className="boton-secundario"
                onClick={() => setModalAbierto(false)}
              >
                Cancelar
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
