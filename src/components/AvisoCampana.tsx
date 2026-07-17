import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { sugerirCampana, campanasQueDifieren } from '../lib/campanaSugerida'
import type { Entidad } from '../lib/tipos'

interface Props {
  campanaElegida: string | null
  cliente: Entidad | null
  empresa: Entidad | null
  // Recarga las entidades del padre tras actualizar una por defecto, para que el
  // aviso desaparezca.
  onActualizado: () => void | Promise<void>
}

// Avisa cuando cliente y empresa tienen campañas por defecto distintas (y el
// campo está vacío), y cuando la campaña elegida difiere de una por defecto,
// ofreciendo actualizar esa por defecto.
export function AvisoCampana({ campanaElegida, cliente, empresa, onActualizado }: Props) {
  const [guardando, setGuardando] = useState(false)

  const { conflicto } = sugerirCampana({
    clienteCampana: cliente?.campana ?? null,
    empresaCampana: empresa?.campana ?? null,
    actual: campanaElegida,
  })

  const difieren = campanasQueDifieren({
    elegida: campanaElegida,
    clienteCampana: cliente?.campana ?? null,
    empresaCampana: empresa?.campana ?? null,
  })

  async function actualizar(destinos: Array<'clientes' | 'empresas'>) {
    setGuardando(true)
    for (const tabla of destinos) {
      const id = tabla === 'clientes' ? cliente?.id : empresa?.id
      if (id) await supabase.from(tabla).update({ campana: campanaElegida }).eq('id', id)
    }
    setGuardando(false)
    await onActualizado()
  }

  if (conflicto) {
    return (
      <p className="nota-campo aviso-campana">
        El cliente ({cliente?.nombre_comercial}) y la empresa ({empresa?.nombre_comercial}) tienen
        campañas por defecto distintas. Elige la campaña a mano.
      </p>
    )
  }

  if (!difieren.cliente && !difieren.empresa) return null

  const quien = [difieren.cliente && 'cliente', difieren.empresa && 'empresa']
    .filter(Boolean)
    .join(' y ')

  return (
    <div className="nota-campo aviso-campana">
      <span>Difiere de la campaña por defecto de: {quien}.</span>
      <div className="acciones-lista">
        {difieren.cliente && (
          <button
            type="button"
            className="boton-secundario boton-pequeno"
            disabled={guardando}
            onClick={() => actualizar(['clientes'])}
          >
            Actualizar cliente
          </button>
        )}
        {difieren.empresa && (
          <button
            type="button"
            className="boton-secundario boton-pequeno"
            disabled={guardando}
            onClick={() => actualizar(['empresas'])}
          >
            Actualizar empresa
          </button>
        )}
        {difieren.cliente && difieren.empresa && (
          <button
            type="button"
            className="boton-secundario boton-pequeno"
            disabled={guardando}
            onClick={() => actualizar(['clientes', 'empresas'])}
          >
            Actualizar ambos
          </button>
        )}
      </div>
    </div>
  )
}
