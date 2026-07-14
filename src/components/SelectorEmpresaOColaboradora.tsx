import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { Modal } from './Modal'
import { CamposEntidad } from './CamposEntidad'
import { entidadVacia, type ColaboracionConContraparte, type Entidad } from '../lib/tipos'

interface Props {
  empresaId: string | null
  empresaColaboradoraId: string | null
  onCambiarEmpresa: (id: string | null, entidad: Entidad | null) => void
  onCambiarColaboradora: (id: string | null) => void
}

const PREFIJO_CATALOGO = 'catalogo:'
const PREFIJO_COLABORADORA = 'colaboradora:'

// Un mismo buscador para "Empresa" (catálogo libre, simple información) y
// "Empresa colaboradora" (cuenta real confirmada) — son conceptos distintos
// y se guardan en columnas distintas y mutuamente excluyentes
// (coches.empresa_id / coches.empresa_colaboradora_id), pero Pau pidió
// poder buscarlas juntas siempre que la colaboradora quede identificada
// como tal en la lista.
export function SelectorEmpresaOColaboradora({
  empresaId,
  empresaColaboradoraId,
  onCambiarEmpresa,
  onCambiarColaboradora,
}: Props) {
  const [empresas, setEmpresas] = useState<Entidad[]>([])
  const [colaboradoras, setColaboradoras] = useState<ColaboracionConContraparte[]>([])
  const [modalAbierto, setModalAbierto] = useState(false)
  const [datosNuevo, setDatosNuevo] = useState(entidadVacia())
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('empresas')
      .select('*')
      .order('nombre_comercial', { ascending: true })
      .then(({ data }) => setEmpresas(data ?? []))
    supabase.rpc('listar_colaboraciones').then(({ data }) => {
      const filas = (data ?? []) as ColaboracionConContraparte[]
      setColaboradoras(filas.filter((c) => c.estado === 'confirmada'))
    })
  }, [])

  const valorActual = empresaColaboradoraId
    ? `${PREFIJO_COLABORADORA}${empresaColaboradoraId}`
    : empresaId
      ? `${PREFIJO_CATALOGO}${empresaId}`
      : ''

  function manejarCambio(valor: string) {
    if (!valor) {
      onCambiarEmpresa(null, null)
      onCambiarColaboradora(null)
      return
    }
    if (valor.startsWith(PREFIJO_COLABORADORA)) {
      onCambiarColaboradora(valor.slice(PREFIJO_COLABORADORA.length))
      onCambiarEmpresa(null, null)
      return
    }
    const id = valor.slice(PREFIJO_CATALOGO.length)
    onCambiarEmpresa(id, empresas.find((e) => e.id === id) ?? null)
    onCambiarColaboradora(null)
  }

  function actualizarNuevo<K extends keyof typeof datosNuevo>(campo: K, val: (typeof datosNuevo)[K]) {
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

    const { data, error } = await supabase.from('empresas').insert(datosNuevo).select().single()
    setGuardando(false)

    if (error) {
      setError('No se pudo crear: ' + error.message)
      return
    }

    setEmpresas((prev) =>
      [...prev, data].sort((a, b) => a.nombre_comercial.localeCompare(b.nombre_comercial))
    )
    onCambiarEmpresa(data.id, data)
    onCambiarColaboradora(null)
    setModalAbierto(false)
  }

  return (
    <div className="selector-entidad">
      <label>
        <span>Empresa</span>
        <select value={valorActual} onChange={(e) => manejarCambio(e.target.value)}>
          <option value="">Sin empresa</option>
          {empresas.length > 0 && (
            <optgroup label="Empresas">
              {empresas.map((ent) => (
                <option key={ent.id} value={`${PREFIJO_CATALOGO}${ent.id}`}>
                  {ent.nombre_comercial}
                </option>
              ))}
            </optgroup>
          )}
          {colaboradoras.length > 0 && (
            <optgroup label="Empresas colaboradoras">
              {colaboradoras.map((c) => (
                <option key={c.contraparte_id} value={`${PREFIJO_COLABORADORA}${c.contraparte_id}`}>
                  🤝 {c.contraparte_nombre || c.contraparte_email} (colaboradora)
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>

      <button type="button" className="boton-enlace" onClick={abrirModal} aria-label="Crear empresa nueva">
        +
      </button>

      {modalAbierto && (
        <Modal titulo="Nueva empresa" onCerrar={() => setModalAbierto(false)}>
          <form className="formulario-ficha" onSubmit={crear}>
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
