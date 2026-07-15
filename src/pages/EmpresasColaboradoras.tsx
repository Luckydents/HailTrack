import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import type { ColaboracionConContraparte, EstadoColaboracion } from '../lib/tipos'

const ETIQUETAS_ESTADO: Record<EstadoColaboracion, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
}

function claseBadge(estado: EstadoColaboracion): string {
  if (estado === 'confirmada') return 'badge badge-exito'
  if (estado === 'rechazada') return 'badge badge-error'
  return 'badge badge-alerta'
}

export function EmpresasColaboradoras() {
  const [colaboraciones, setColaboraciones] = useState<ColaboracionConContraparte[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [procesandoId, setProcesandoId] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase.rpc('listar_colaboraciones')

    if (error) setError('No se pudo cargar la lista.')
    else setColaboraciones((data ?? []) as ColaboracionConContraparte[])
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function confirmar(c: ColaboracionConContraparte) {
    setProcesandoId(c.id)
    await supabase.from('colaboraciones').update({ estado: 'confirmada' }).eq('id', c.id)
    setProcesandoId(null)
    await cargar()
  }

  async function rechazar(c: ColaboracionConContraparte) {
    setProcesandoId(c.id)
    await supabase.from('colaboraciones').update({ estado: 'rechazada' }).eq('id', c.id)
    setProcesandoId(null)
    await cargar()
  }

  async function cancelar(c: ColaboracionConContraparte) {
    setProcesandoId(c.id)
    await supabase.from('colaboraciones').delete().eq('id', c.id)
    setProcesandoId(null)
    await cargar()
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Empresas colaboradoras</h1>
      </header>

      {error && <p className="mensaje-error">{error}</p>}
      {cargando && <p className="mensaje-carga">Cargando...</p>}
      {!cargando && colaboraciones.length === 0 && (
        <p>Todavía no tienes ninguna solicitud de colaboración.</p>
      )}

      <ul className="lista-entidades">
        {colaboraciones.map((c) => (
          <li key={c.id} className="tarjeta fila-entidad">
            <div className="fila-entidad-info">
              <strong>{c.contraparte_nombre_cuenta || c.contraparte_email}</strong>
              {c.contraparte_nombre_comercial && (
                <span className="nota-campo">Nombre comercial: {c.contraparte_nombre_comercial}</span>
              )}
              <span className="nota-campo">{c.contraparte_email}</span>
              <span className={claseBadge(c.estado)}>{ETIQUETAS_ESTADO[c.estado]}</span>
            </div>
            <div className="fila-entidad-acciones">
              {c.estado === 'pendiente' && c.soy_invitado ? (
                <>
                  <button
                    type="button"
                    className="boton-pequeno"
                    disabled={procesandoId === c.id}
                    onClick={() => confirmar(c)}
                  >
                    Aceptar
                  </button>
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    disabled={procesandoId === c.id}
                    onClick={() => rechazar(c)}
                  >
                    Denegar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="boton-secundario boton-pequeno"
                  disabled={procesandoId === c.id}
                  onClick={() => cancelar(c)}
                >
                  Cancelar
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
