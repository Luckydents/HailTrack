import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros } from '../lib/calculo'
import type { Presupuesto, Vehiculo } from '../lib/tipos'

// Elegir el presupuesto que usa esta reparación. Busca entre TODOS, de cualquier
// coche, a propósito: el sentido de desenlazar es poder corregir un presupuesto
// equivocado, y el equivocado casi siempre es el de otro vehículo.
//
// Al elegirlo, la ficha se rellena con el coche de ese presupuesto: marca,
// modelo, matrícula y fotos. Lo que el técnico haya escrito a mano
// (observaciones, adjuntos) no se toca.

export type PresupuestoConVehiculo = Presupuesto & { vehiculos: Vehiculo | null }

export function BuscadorPresupuestos({
  onElegir,
}: {
  onElegir: (presupuesto: PresupuestoConVehiculo) => void
}) {
  const [busqueda, setBusqueda] = useState('')
  const [presupuestos, setPresupuestos] = useState<PresupuestoConVehiculo[]>([])

  useEffect(() => {
    supabase
      .from('presupuestos')
      .select('*, vehiculos(*)')
      .order('created_at', { ascending: false })
      .then(({ data }) => setPresupuestos((data ?? []) as unknown as PresupuestoConVehiculo[]))
  }, [])

  const resultados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    if (texto.length < 2) return []
    return presupuestos.filter((p) =>
      [p.vehiculos?.matricula, p.vehiculos?.marca, p.vehiculos?.modelo, p.num_presupuesto]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(texto))
    )
  }, [presupuestos, busqueda])

  return (
    <>
      <p className="nota-campo">
        Busca el presupuesto de este vehículo. Al enlazarlo, la ficha se rellena con sus datos: coche,
        fotos, cliente, empresa y campaña. Si la empresa no usa HailTrack, deja esto en blanco y mete
        el precio a mano más abajo.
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
                  {[p.vehiculos?.matricula, p.vehiculos?.marca, p.vehiculos?.modelo]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span className="nota-campo">Total: {formatearEuros(p.total_facturar)}</span>
              </div>
              <button
                type="button"
                className="boton-secundario boton-pequeno"
                onClick={() => onElegir(p)}
              >
                Enlazar
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
