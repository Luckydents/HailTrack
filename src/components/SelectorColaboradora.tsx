import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import type { ColaboracionConContraparte, Rol } from '../lib/tipos'
import { Desplegable } from './Desplegable'

interface Props {
  valor: string | null
  onCambiar: (id: string | null) => void
  // Filtra por rol de la contraparte (p. ej. solo empresas, o solo técnicos).
  rolFiltro?: Rol
  etiqueta?: string
  vacio?: string
}

// Colaboradores confirmados (cuentas reales, no el catálogo libre "empresas").
// Con rolFiltro se limita a técnicos o a empresas.
export function SelectorColaboradora({
  valor,
  onCambiar,
  rolFiltro,
  etiqueta = 'Empresa colaboradora (opcional)',
  vacio = 'Sin empresa colaboradora',
}: Props) {
  const [colaboradoras, setColaboradoras] = useState<ColaboracionConContraparte[]>([])

  useEffect(() => {
    supabase.rpc('listar_colaboraciones').then(({ data }) => {
      const filas = (data ?? []) as ColaboracionConContraparte[]
      setColaboradoras(
        filas.filter(
          (c) => c.estado === 'confirmada' && (!rolFiltro || c.contraparte_rol === rolFiltro)
        )
      )
    })
  }, [rolFiltro])

  return (
    <label className="campo-colaboradora">
      {etiqueta}
      <Desplegable
        valor={valor ?? ''}
        onCambiar={(v) => onCambiar(v || null)}
        placeholder={vacio}
        opciones={[
          { valor: '', etiqueta: vacio },
          ...colaboradoras.map((c) => ({
            valor: c.contraparte_id,
            etiqueta: c.contraparte_nombre || c.contraparte_email,
          })),
        ]}
      />
    </label>
  )
}
