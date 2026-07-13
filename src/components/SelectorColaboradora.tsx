import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import type { ColaboracionConContraparte } from '../lib/tipos'

interface Props {
  valor: string | null
  onCambiar: (id: string | null) => void
}

// Solo para presupuestos: empresa colaboradora real (cuenta confirmada),
// nunca el catálogo libre "empresas" que usa la ficha de reparación.
export function SelectorColaboradora({ valor, onCambiar }: Props) {
  const [colaboradoras, setColaboradoras] = useState<ColaboracionConContraparte[]>([])

  useEffect(() => {
    supabase.rpc('listar_colaboraciones').then(({ data }) => {
      const filas = (data ?? []) as ColaboracionConContraparte[]
      setColaboradoras(filas.filter((c) => c.estado === 'confirmada'))
    })
  }, [])

  return (
    <label className="campo-colaboradora">
      Empresa colaboradora (opcional)
      <select value={valor ?? ''} onChange={(e) => onCambiar(e.target.value || null)}>
        <option value="">Sin empresa colaboradora</option>
        {colaboradoras.map((c) => (
          <option key={c.contraparte_id} value={c.contraparte_id}>
            {c.contraparte_nombre || c.contraparte_email}
          </option>
        ))}
      </select>
    </label>
  )
}
