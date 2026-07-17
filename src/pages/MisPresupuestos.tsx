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

type PresupuestoConCoche = Presupuesto & { vehiculos: Vehiculo | null }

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
export function MisPresupuestos() {
  const { session, profile, cargando } = useAuth()
  const [lista, setLista] = useState<PresupuestoConCoche[]>([])
  const [cargandoLista, setCargandoLista] = useState(true)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [generandoPdf, setGenerandoPdf] = useState(false)

  const cargar = useCallback(async () => {
    setCargandoLista(true)
    const { data } = await supabase
      .from('presupuestos')
      .select('*, vehiculos(*)')
      .order('created_at', { ascending: false })
    setLista((data ?? []) as PresupuestoConCoche[])
    setCargandoLista(false)
  }, [])

  useEffect(() => {
    if (session) cargar()
  }, [session, cargar])

  async function cambiarEstatus(
    p: PresupuestoConCoche,
    estado: EstadoPresupuesto,
    trabajo: EstadoTrabajo | ''
  ) {
    await supabase.rpc('cliente_cambiar_estatus', {
      p_id: p.id,
      p_estado: estado,
      p_trabajo_estado: trabajo,
    })
    setLista((prev) =>
      prev.map((x) =>
        x.id === p.id ? { ...x, estado, trabajo_estado: (trabajo || null) as EstadoTrabajo | null } : x
      )
    )
  }

  async function verPdf(p: PresupuestoConCoche) {
    setGenerandoPdf(true)
    const [{ data: lineas }, { data: cliente }, { data: perfil }] = await Promise.all([
      supabase.from('presupuesto_lineas').select('*').eq('presupuesto_id', p.id),
      p.cliente_id
        ? supabase.from('clientes').select('*').eq('id', p.cliente_id).maybeSingle()
        : Promise.resolve({ data: null }),
      p.creado_por
        ? supabase.from('profiles').select('*').eq('id', p.creado_por).maybeSingle()
        : Promise.resolve({ data: null }),
    ])
    const url = await previsualizarPresupuestoPdf(
      p,
      (lineas ?? []) as PresupuestoLinea[],
      p.vehiculos ?? ({} as Vehiculo),
      (cliente ?? null) as Entidad | null,
      (perfil ?? null) as Profile | null,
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
        <button type="button" className="boton-secundario boton-pequeno" onClick={() => supabase.auth.signOut()}>
          Cerrar sesión
        </button>
      </header>

      {profile?.rol !== 'cliente' && (
        <p className="nota-campo">Esta pantalla es para usuarios Cliente.</p>
      )}

      {cargandoLista && <p className="mensaje-carga">Cargando...</p>}
      {!cargandoLista && lista.length === 0 && <p>Todavía no tienes presupuestos.</p>}

      <ul className="lista-entidades">
        {lista.map((p) => (
          <li key={p.id} className="tarjeta">
            <div className="fila-entidad-info">
              <strong>{p.num_presupuesto}</strong>
              <span className="nota-campo">
                {[p.vehiculos?.marca, p.vehiculos?.modelo, p.vehiculos?.matricula]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>

            {p.observaciones && <p className="nota-campo">{p.observaciones}</p>}

            <div className="grid-campos">
              <label>
                Aprobación
                <select
                  value={p.estado}
                  onChange={(e) => cambiarEstatus(p, e.target.value as EstadoPresupuesto, p.trabajo_estado ?? '')}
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
                  value={p.trabajo_estado ?? ''}
                  onChange={(e) => cambiarEstatus(p, p.estado, e.target.value as EstadoTrabajo | '')}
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
              <button type="button" className="boton-secundario" disabled={generandoPdf} onClick={() => verPdf(p)}>
                {generandoPdf ? 'Generando...' : 'Ver PDF'}
              </button>
            </div>
          </li>
        ))}
      </ul>

      {pdfUrl && (
        <Modal titulo="Presupuesto" onCerrar={cerrarPdf}>
          <iframe title="PDF" src={pdfUrl} className="pdf-preview" style={{ width: '100%', height: '70vh', border: 0 }} />
        </Modal>
      )}
    </div>
  )
}
