import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros } from '../lib/calculo'

interface ResultadoPresupuesto {
  id: string
  num_presupuesto: string
  total_facturar: number
  total_desmontaje: number
  coche_id: string
  reparaciones: {
    matricula: string | null
    marca: string | null
    modelo: string | null
  } | null
}

export function BuscadorPresupuestos() {
  const navigate = useNavigate()
  const [busqueda, setBusqueda] = useState('')
  const [presupuestos, setPresupuestos] = useState<ResultadoPresupuesto[]>([])
  const [vinculando, setVinculando] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('presupuestos')
      .select('id, num_presupuesto, total_facturar, total_desmontaje, coche_id, reparaciones!inner(matricula, marca, modelo)')
      .eq('reparaciones.es_reparacion_activa', false)
      .order('created_at', { ascending: false })
      .then(({ data }) => setPresupuestos((data ?? []) as unknown as ResultadoPresupuesto[]))
  }, [])

  const resultados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    if (texto.length < 2) return []
    return presupuestos.filter((p) =>
      [p.reparaciones?.matricula, p.reparaciones?.marca, p.reparaciones?.modelo, p.num_presupuesto]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(texto))
    )
  }, [presupuestos, busqueda])

  async function vincular(p: ResultadoPresupuesto) {
    setVinculando(p.id)
    await supabase.from('reparaciones').update({ es_reparacion_activa: true }).eq('id', p.coche_id)
    // El presupuesto pertenece a otro vehículo, así que hay que ir a su ficha.
    // El aviso deja que la ficha aterrice en la sección de presupuesto en vez de
    // arriba del todo: es donde estaba mirando el usuario.
    navigate(`/reparaciones/${p.coche_id}`, { replace: true, state: { verPresupuesto: true } })
  }

  return (
    <fieldset>
      <p className="nota-campo">
        Si ya tienes un presupuesto para este vehículo, búscalo aquí para crear la ficha de reparación
        vinculada. Si no, rellena los datos manualmente más abajo.
      </p>
      <input
        type="search"
        placeholder="Matrícula, marca, modelo o nº de presupuesto..."
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
      />
      {busqueda.trim().length >= 2 && resultados.length === 0 && (
        <p className="nota-campo">Ningún presupuesto coincide.</p>
      )}
      {resultados.length > 0 && (
        <ul className="lista-adjuntos">
          {resultados.map((p) => (
            <li key={p.id} className="adjunto">
              <div className="adjunto-info">
                <span>
                  <strong>{p.num_presupuesto}</strong> ·{' '}
                  {[p.reparaciones?.matricula, p.reparaciones?.marca, p.reparaciones?.modelo].filter(Boolean).join(' · ')}
                </span>
                <span className="nota-campo">Total: {formatearEuros(p.total_facturar)}</span>
              </div>
              <button
                type="button"
                className="boton-secundario boton-pequeno"
                disabled={vinculando === p.id}
                onClick={() => vincular(p)}
              >
                {vinculando === p.id ? 'Vinculando...' : 'Usar este presupuesto'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}
