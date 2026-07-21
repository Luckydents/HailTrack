import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { uuid } from '../lib/uuid'
import { Modal } from './Modal'
import { CamposEntidad } from './CamposEntidad'
import { entidadVacia, type Entidad } from '../lib/tipos'
import { Desplegable } from './Desplegable'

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
    // Con colaboradora elegida: los clientes de esa cuenta solo se obtienen por
    // la RPC, que verifica la colaboración confirmada (la RLS ya no expone
    // clientes ajenos en consultas directas).
    if (tabla === 'clientes' && creadoPorFiltro) {
      const { data } = await supabase.rpc('clientes_de_colaborador', {
        colaborador: creadoPorFiltro,
      })
      setEntidades(
        (data ?? []).sort((a: Entidad, b: Entidad) =>
          a.nombre_comercial.localeCompare(b.nombre_comercial)
        )
      )
      return
    }

    let query = supabase.from(tabla).select('*').order('nombre_comercial', { ascending: true })
    if (tabla === 'clientes') {
      // Sin colaboradora: solo los míos (la RLS ya devuelve únicamente los propios).
      const creador = (await supabase.auth.getUser()).data.user?.id ?? null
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

    // Al crear en la cuenta de la colaboradora, la RLS (solo propios) impide
    // leer la fila de vuelta con .select(), así que se genera el id y se
    // construye la entidad localmente. Para los propios se lee normal.
    if (tabla === 'clientes' && creadoPorFiltro) {
      const id = uuid()
      const fila = { ...datosNuevo, id, creado_por: creadoPorFiltro }
      const { error } = await supabase.from('clientes').insert(fila)
      setGuardando(false)
      if (error) {
        setError('No se pudo crear: ' + error.message)
        return
      }
      const entidad = { ...fila, usuario_id: null } as unknown as Entidad
      setEntidades((prev) =>
        [...prev, entidad].sort((a, b) => a.nombre_comercial.localeCompare(b.nombre_comercial))
      )
      onCambiar(entidad.id, entidad)
      setModalAbierto(false)
      return
    }

    const { data, error } = await supabase.from(tabla).insert(datosNuevo).select().single()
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
        <Desplegable
          valor={valor ?? ''}
          onCambiar={(v) => {
            const id = v || null
            const entidad = entidades.find((ent) => ent.id === id) ?? null
            onCambiar(id, entidad)
          }}
          placeholder={
            requerido ? `Selecciona ${etiqueta.toLowerCase()}` : `Sin ${etiqueta.toLowerCase()}`
          }
          opciones={[
            {
              valor: '',
              etiqueta: requerido
                ? `Selecciona ${etiqueta.toLowerCase()}`
                : `Sin ${etiqueta.toLowerCase()}`,
            },
            ...entidades.map((ent) => ({ valor: ent.id, etiqueta: ent.nombre_comercial })),
          ]}
        />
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
