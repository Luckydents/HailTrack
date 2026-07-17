import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { previsualizarPresupuestoPdf } from '../lib/exportarPresupuestoPdf'
import { Modal } from '../components/Modal'
import type {
  Presupuesto,
  PresupuestoLinea,
  Vehiculo,
  Entidad,
  Profile,
  EstadoPresupuesto,
  EstadoTrabajo,
} from '../lib/tipos'

// Fila de la RPC mis_presupuestos (plano: presupuesto + datos del coche).
interface FilaCliente {
  id: string
  num_presupuesto: string
  estado: EstadoPresupuesto
  trabajo_estado: EstadoTrabajo | null
  observaciones: string | null
  cliente_id: string | null
  marca: string | null
  modelo: string | null
  color: string | null
  matricula: string | null
  bastidor: string | null
  foto_frontal_url: string | null
  foto_trasera_url: string | null
  foto_bastidor_url: string | null
}

const ESTADOS: { valor: EstadoPresupuesto; etiqueta: string }[] = [
  { valor: 'esperando_aprobacion', etiqueta: 'Esperando aprobación' },
  { valor: 'aprobado', etiqueta: 'Aprobado' },
  { valor: 'denegado', etiqueta: 'Denegado' },
]
const ESTADOS_TRABAJO: { valor: EstadoTrabajo | ''; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Sin empezar' },
  { valor: 'en_reparacion', etiqueta: 'En reparación' },
  { valor: 'reparado', etiqueta: 'Reparado' },
  { valor: 'entregado', etiqueta: 'Entregado' },
]

// Pantalla reducida del usuario Cliente: solo sus presupuestos, con PDF, datos del
// coche, observaciones y los dos estatus editables. Sin comisiones ni desglose.
// Los datos llegan por RPC (mis_presupuestos / perfil_creador_de_presupuesto)
// para no depender de políticas RLS que causaban recursión.
export function MisPresupuestos() {
  const { session, profile, cargando } = useAuth()
  const [lista, setLista] = useState<FilaCliente[]>([])
  const [cargandoLista, setCargandoLista] = useState(true)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [generandoPdf, setGenerandoPdf] = useState(false)

  const cargar = useCallback(async () => {
    setCargandoLista(true)
    const { data } = await supabase.rpc('mis_presupuestos')
    setLista((data ?? []) as FilaCliente[])
    setCargandoLista(false)
  }, [])

  useEffect(() => {
    if (session) cargar()
  }, [session, cargar])

  async function cambiarEstatus(
    fila: FilaCliente,
    estado: EstadoPresupuesto,
    trabajo: EstadoTrabajo | ''
  ) {
    await supabase.rpc('cliente_cambiar_estatus', {
      p_id: fila.id,
      p_estado: estado,
      p_trabajo_estado: trabajo,
    })
    setLista((prev) =>
      prev.map((x) =>
        x.id === fila.id
          ? { ...x, estado, trabajo_estado: (trabajo || null) as EstadoTrabajo | null }
          : x
      )
    )
  }

  async function verPdf(fila: FilaCliente) {
    setGenerandoPdf(true)
    const [{ data: pres }, { data: lineas }, clienteResp, { data: perfilRows }] = await Promise.all([
      supabase.from('presupuestos').select('*').eq('id', fila.id).single(),
      supabase.from('presupuesto_lineas').select('*').eq('presupuesto_id', fila.id),
      fila.cliente_id
        ? supabase.from('clientes').select('*').eq('id', fila.cliente_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.rpc('perfil_creador_de_presupuesto', { p_id: fila.id }),
    ])
    const perfil = ((perfilRows ?? []) as Profile[])[0] ?? null
    const coche = {
      marca: fila.marca,
      modelo: fila.modelo,
      color: fila.color,
      matricula: fila.matricula,
      bastidor: fila.bastidor,
      foto_frontal_url: fila.foto_frontal_url,
      foto_trasera_url: fila.foto_trasera_url,
      foto_bastidor_url: fila.foto_bastidor_url,
    } as Vehiculo
    const url = await previsualizarPresupuestoPdf(
      pres as Presupuesto,
      (lineas ?? []) as PresupuestoLinea[],
      coche,
      (clienteResp?.data ?? null) as Entidad | null,
      perfil,
      true
    )
    setGenerandoPdf(false)
    setPdfUrl(url)
  }

  function cerrarPdf() {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    setPdfUrl(null)
  }

  if (cargando) return <p className="mensaje-carga">Cargando...</p>
  if (!session) return <Navigate to="/login" replace />

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <h1>Mis presupuestos</h1>
        <button
          type="button"
          className="boton-secundario boton-pequeno"
          onClick={() => supabase.auth.signOut()}
        >
          Cerrar sesión
        </button>
      </header>

      {profile && profile.rol !== 'cliente' && (
        <p className="nota-campo">Esta pantalla es para usuarios Cliente.</p>
      )}

      {cargandoLista && <p className="mensaje-carga">Cargando...</p>}
      {!cargandoLista && lista.length === 0 && <p>Todavía no tienes presupuestos.</p>}

      <ul className="lista-entidades">
        {lista.map((fila) => (
          <li key={fila.id} className="tarjeta">
            <div className="fila-entidad-info">
              <strong>{fila.num_presupuesto}</strong>
              <span className="nota-campo">
                {[fila.marca, fila.modelo, fila.matricula].filter(Boolean).join(' · ')}
              </span>
            </div>

            {fila.observaciones && <p className="nota-campo">{fila.observaciones}</p>}

            <div className="grid-campos">
              <label>
                Aprobación
                <select
                  value={fila.estado}
                  onChange={(e) =>
                    cambiarEstatus(fila, e.target.value as EstadoPresupuesto, fila.trabajo_estado ?? '')
                  }
                >
                  {ESTADOS.map((s) => (
                    <option key={s.valor} value={s.valor}>
                      {s.etiqueta}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Estado del trabajo
                <select
                  value={fila.trabajo_estado ?? ''}
                  onChange={(e) => cambiarEstatus(fila, fila.estado, e.target.value as EstadoTrabajo | '')}
                >
                  {ESTADOS_TRABAJO.map((s) => (
                    <option key={s.valor} value={s.valor}>
                      {s.etiqueta}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="acciones-lista">
              <button
                type="button"
                className="boton-secundario"
                disabled={generandoPdf}
                onClick={() => verPdf(fila)}
              >
                {generandoPdf ? 'Generando...' : 'Ver PDF'}
              </button>
            </div>
          </li>
        ))}
      </ul>

      {pdfUrl && (
        <Modal titulo="Presupuesto" onCerrar={cerrarPdf}>
          <iframe title="PDF" src={pdfUrl} style={{ width: '100%', height: '70vh', border: 0 }} />
        </Modal>
      )}
    </div>
  )
}
