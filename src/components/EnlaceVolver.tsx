import { useNavigate } from 'react-router-dom'

interface Props {
  // Adónde ir cuando no hay pantalla anterior dentro de la app (entrada directa
  // por URL, recarga, enlace compartido). Es el destino "lógico" de la pantalla.
  a: string
  etiqueta?: string
}

// "Volver" devuelve a la pantalla anterior de verdad, no siempre a la misma.
// Se entra a una ficha desde Reparaciones, desde Presupuestos, desde Vehículos o
// desde un buscador, y mandar siempre al mismo sitio obligaba a rehacer el
// camino.
//
// react-router numera las entradas del historial en history.state.idx: si el
// índice es mayor que 0 hay una pantalla anterior propia de la app y se puede
// retroceder. Si es 0 (o no existe) la app es la primera entrada de esta pestaña
// y retroceder sacaría al usuario fuera, así que se usa el destino de respaldo.
export function EnlaceVolver({ a, etiqueta = '← Volver' }: Props) {
  const navigate = useNavigate()

  function volver() {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(a, { replace: true })
  }

  return (
    <button type="button" className="enlace-volver" onClick={volver}>
      {etiqueta}
    </button>
  )
}
