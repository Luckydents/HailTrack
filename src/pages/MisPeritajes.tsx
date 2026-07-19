import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { previsualizarPresupuestoPdf } from '../lib/exportarPresupuestoPdf'
import { entidadDesdeSnapshot } from '../lib/snapshotPrueba'
import { Modal } from '../components/Modal'
import type { Presupuesto, PresupuestoLinea, Vehiculo, Profile, Entidad, EstadoPeritaje } from '../lib/tipos'

interface FilaPerito {
  id: string
  presupuesto_id: string | null
  num_presupuesto: string | null
  estado_peritaje: EstadoPeritaje
  observaciones: string | null
  cliente_snapshot: Entidad | null
  marca: string | null
  modelo: string | null
  color: string | null
  matricula: string | null
  bastidor: string | null
  foto_frontal_url: string | null
  foto_trasera_url: string | null
  foto_bastidor_url: string | null
  empresa_nombre: string | null
}

interface Solicitud { colaboracion_id: string; invitador_nombre: string | null }
interface EmpresaColab {
  invitador_id: string
  nombre: string | null
  email: string | null
  telefono: string | null
  persona_contacto: string | null
}

const ESTADOS: { valor: EstadoPeritaje; etiqueta: string }[] = [
  { valor: 'pendiente', etiqueta: 'Pendiente' },
  { valor: 'aprobado', etiqueta: 'Aprobado' },
  { valor: 'rechazado', etiqueta: 'Rechazado' },
]

export function MisPeritajes() {
  const { session, profile, cargando } = useAuth()
  const [lista, setLista] = useState<FilaPerito[]>([])
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([])
  const [empresas, setEmpresas] = useState<EmpresaColab[]>([])
  const [cargandoLista, setCargandoLista] = useState(true)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [generandoPdf, setGenerandoPdf] = useState(false)

  const cargar = useCallback(async () => {
    setCargandoLista(true)
    const [{ data: reps }, { data: sols }, { data: emps }] = await Promise.all([
      supabase.rpc('mis_reparaciones_perito'),
      supabase.rpc('mis_solicitudes_perito'),
      supabase.rpc('mis_empresas_colaboradoras_perito'),
    ])
    setLista((reps ?? []) as FilaPerito[])
    setSolicitudes((sols ?? []) as Solicitud[])
    setEmpresas((emps ?? []) as EmpresaColab[])
    setCargandoLista(false)
  }, [])

  useEffect(() => {
    if (session) cargar()
  }, [session, cargar])

  async function cambiarEstado(fila: FilaPerito, estado: EstadoPeritaje) {
    await supabase.rpc('perito_cambiar_estado_peritaje', { p_reparacion: fila.id, p_estado: estado })
    setLista((prev) => prev.map((x) => (x.id === fila.id ? { ...x, estado_peritaje: estado } : x)))
  }

  async function responder(colaboracionId: string, aceptar: boolean) {
    await supabase.rpc('perito_responder_solicitud', {
      p_colaboracion: colaboracionId,
      p_aceptar: aceptar,
    })
    await cargar()
  }

  async function verPdf(fila: FilaPerito) {
    setGenerandoPdf(true)
    const [{ data: pres }, { data: lineas }, { data: perfilRows }] = await Promise.all([
      supabase.rpc('presupuesto_de_reparacion_perito', { p_reparacion: fila.id }),
      supabase.rpc('lineas_de_reparacion_perito', { p_reparacion: fila.id }),
      supabase.rpc('perfil_creador_de_reparacion_perito', { p_reparacion: fila.id }),
    ])
    const presupuesto = ((pres ?? []) as Presupuesto[])[0] ?? null
    const perfil = ((perfilRows ?? []) as Profile[])[0] ?? null
    if (!presupuesto) {
      setGenerandoPdf(false)
      return
    }
    const coche = {
      marca: fila.marca, modelo: fila.modelo, color: fila.color, matricula: fila.matricula,
      bastidor: fila.bastidor, foto_frontal_url: fila.foto_frontal_url,
      foto_trasera_url: fila.foto_trasera_url, foto_bastidor_url: fila.foto_bastidor_url,
    } as Vehiculo
    const url = await previsualizarPresupuestoPdf(
      presupuesto,
      (lineas ?? []) as PresupuestoLinea[],
      coche,
      entidadDesdeSnapshot(fila.cliente_snapshot),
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
        <h1>Mis peritajes</h1>
        <button type="button" className="boton-secundario boton-pequeno" onClick={() => supabase.auth.signOut()}>
          Cerrar sesión
        </button>
      </header>

      {profile && profile.rol !== 'perito' && (
        <p className="nota-campo">Esta pantalla es para usuarios Perito.</p>
      )}

      {cargandoLista && <p className="mensaje-carga">Cargando...</p>}
      {!cargandoLista && lista.length === 0 && <p>Todavía no tienes reparaciones asignadas.</p>}

      {solicitudes.length > 0 && (
        <section>
          <h2>Solicitudes de colaboración</h2>
          <ul className="lista-entidades">
            {solicitudes.map((s) => (
              <li key={s.colaboracion_id} className="tarjeta">
                <p><strong>{s.invitador_nombre ?? 'Una empresa'}</strong> quiere colaborar contigo.</p>
                <div className="acciones-lista">
                  <button type="button" onClick={() => responder(s.colaboracion_id, true)}>Aceptar</button>
                  <button type="button" className="boton-secundario" onClick={() => responder(s.colaboracion_id, false)}>
                    Denegar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {empresas.length > 0 && (
        <section>
          <h2>Empresas colaboradoras</h2>
          <ul className="lista-entidades">
            {empresas.map((e) => (
              <li key={e.invitador_id} className="tarjeta fila-entidad">
                <div className="fila-entidad-info">
                  <strong>{e.nombre ?? '—'}</strong>
                  {e.persona_contacto && (
                    <span className="nota-campo">Contacto: {e.persona_contacto}</span>
                  )}
                  {e.email && <span className="nota-campo">{e.email}</span>}
                  {e.telefono && <span className="nota-campo">Tel: {e.telefono}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ul className="lista-entidades">
        {lista.map((fila) => (
          <li key={fila.id} className="tarjeta">
            <div className="fila-entidad-info">
              <strong>{fila.num_presupuesto ?? 'Sin presupuesto'}</strong>
              <span className="nota-campo">
                {[fila.marca, fila.modelo, fila.matricula].filter(Boolean).join(' · ')}
              </span>
            </div>
            {fila.empresa_nombre && <p className="nota-campo">Empresa: {fila.empresa_nombre}</p>}
            {fila.observaciones && <p className="nota-campo">{fila.observaciones}</p>}
            <label>
              Peritaje
              <select value={fila.estado_peritaje} onChange={(e) => cambiarEstado(fila, e.target.value as EstadoPeritaje)}>
                {ESTADOS.map((s) => (
                  <option key={s.valor} value={s.valor}>{s.etiqueta}</option>
                ))}
              </select>
            </label>
            <div className="acciones-lista">
              <button type="button" className="boton-secundario" disabled={generandoPdf || !fila.presupuesto_id} onClick={() => verPdf(fila)}>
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
