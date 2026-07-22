import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Desplegable } from '../components/Desplegable'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { formatearEuros } from '../lib/calculo'
import { Modal } from '../components/Modal'
import { PdfPreviewModal } from '../components/PdfPreviewModal'
import {
  descargarFacturaPdf,
  previsualizarFacturaPdf,
  archivoFacturaPdf,
  type FacturaLineaPdf,
} from '../lib/exportarFacturaPdf'

type EstadoFactura = 'sin_enviar' | 'enviada' | 'por_cobrar' | 'cobrada'

const ETIQUETA_ESTADO: Record<EstadoFactura, string> = {
  sin_enviar: 'Sin enviar',
  enviada: 'Enviada',
  por_cobrar: 'Por cobrar',
  cobrada: 'Cobrada',
}

const ESTADOS: EstadoFactura[] = ['sin_enviar', 'enviada', 'por_cobrar', 'cobrada']

interface Factura {
  id: string
  numero: string
  cliente_nombre: string | null
  estado: EstadoFactura
  impuestos_pct: number
  total_base: number
  total: number
  cuenta_bancaria: string | null
  notas: string | null
  fecha: string
}

interface LineaManual {
  concepto: string
  cantidad: number
  precio_unitario: number
}

interface PresupuestoElegible {
  id: string
  num_presupuesto: string
  total_facturar: number
  cliente_id: string | null
  empresa_id: string | null
  matricula: string | null
}

function claseBadge(estado: EstadoFactura): string {
  if (estado === 'cobrada') return 'badge badge-exito'
  if (estado === 'por_cobrar') return 'badge badge-alerta'
  if (estado === 'enviada') return 'badge'
  return 'badge badge-error'
}

export function Facturas() {
  const { profile } = useAuth()
  const [facturas, setFacturas] = useState<Factura[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')

  const [modalNueva, setModalNueva] = useState(false)
  const [modalAjustes, setModalAjustes] = useState(false)
  const [detalle, setDetalle] = useState<Factura | null>(null)
  const [editar, setEditar] = useState<Factura | null>(null)
  const [eliminar, setEliminar] = useState<Factura | null>(null)
  const [borrando, setBorrando] = useState(false)
  const [vistaPdf, setVistaPdf] = useState<{ url: string; archivo: File } | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase
      .from('facturas')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) setError('No se pudieron cargar las facturas.')
    else setFacturas((data ?? []) as Factura[])
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function cambiarEstado(f: Factura, estado: EstadoFactura) {
    await supabase.from('facturas').update({ estado }).eq('id', f.id)
    await cargar()
    if (detalle?.id === f.id) setDetalle({ ...f, estado })
  }

  async function confirmarEliminar() {
    if (!eliminar) return
    setBorrando(true)
    // El borrado cascada (0088) limpia factura_lineas y factura_presupuestos.
    await supabase.from('facturas').delete().eq('id', eliminar.id)
    setBorrando(false)
    setEliminar(null)
    setDetalle(null)
    await cargar()
  }

  async function lineasDe(f: Factura): Promise<FacturaLineaPdf[]> {
    const { data } = await supabase.from('factura_lineas').select('*').eq('factura_id', f.id)
    return (data ?? []) as FacturaLineaPdf[]
  }

  async function verPdf(f: Factura) {
    const lineas = await lineasDe(f)
    const datos = { ...f }
    const url = previsualizarFacturaPdf(datos, lineas, profile)
    const archivo = archivoFacturaPdf(datos, lineas, profile)
    setVistaPdf({ url, archivo })
  }

  async function descargar(f: Factura) {
    const lineas = await lineasDe(f)
    descargarFacturaPdf({ ...f }, lineas, profile)
  }

  const filtradas = facturas.filter(
    (f) =>
      !busqueda.trim() ||
      f.numero.toLowerCase().includes(busqueda.trim().toLowerCase()) ||
      (f.cliente_nombre ?? '').toLowerCase().includes(busqueda.trim().toLowerCase())
  )

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Facturas</h1>
        <div className="acciones-lista">
          <button
            type="button"
            className="boton-secundario"
            onClick={() => setModalAjustes(true)}
            aria-label="Ajustes de facturación"
            title="Ajustes de facturación"
          >
            ⚙️
          </button>
          <button type="button" className="boton-cta" onClick={() => setModalNueva(true)}>
            Nueva factura
          </button>
        </div>
      </header>

      {error && <p className="mensaje-error">{error}</p>}

      {facturas.length > 0 && (
        <input
          type="search"
          className="buscador-entidades"
          placeholder="Buscar por número o cliente..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      )}

      {cargando && <p className="mensaje-carga">Cargando...</p>}
      {!cargando && facturas.length === 0 && <p>Todavía no hay facturas.</p>}

      <ul className="lista-entidades">
        {filtradas.map((f) => (
          <li key={f.id} className="tarjeta tarjeta-vehiculo">
            <button type="button" className="fila-entidad boton-plano" onClick={() => setDetalle(f)}>
              <div className="fila-entidad-info">
                <strong>{f.numero}</strong>
                <span className="nota-campo">
                  {[f.cliente_nombre, new Date(f.fecha).toLocaleDateString('es-ES')]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span className={claseBadge(f.estado)}>{ETIQUETA_ESTADO[f.estado]}</span>
              </div>
              <strong>{formatearEuros(f.total)}</strong>
            </button>
          </li>
        ))}
      </ul>

      {modalNueva && (
        <NuevaFacturaModal
          impuestosDefecto={profile?.factura_impuestos_pct ?? 0}
          cuentas={(profile?.cuentas_bancarias as string[]) ?? []}
          onCerrar={() => setModalNueva(false)}
          onCreada={async () => {
            setModalNueva(false)
            await cargar()
          }}
        />
      )}

      {modalAjustes && (
        <AjustesFacturaModal onCerrar={() => setModalAjustes(false)} />
      )}

      {detalle && (
        <DetalleFacturaModal
          factura={detalle}
          onCerrar={() => setDetalle(null)}
          onCambiarEstado={(e) => cambiarEstado(detalle, e)}
          onVer={() => verPdf(detalle)}
          onDescargar={() => descargar(detalle)}
          onEditar={() => {
            setEditar(detalle)
            setDetalle(null)
          }}
          onEliminar={() => setEliminar(detalle)}
        />
      )}

      {editar && (
        <EditarFacturaModal
          factura={editar}
          cuentas={(profile?.cuentas_bancarias as string[]) ?? []}
          onCerrar={() => setEditar(null)}
          onGuardada={async () => {
            setEditar(null)
            await cargar()
          }}
        />
      )}

      {eliminar && (
        <Modal titulo="Eliminar factura" onCerrar={() => setEliminar(null)}>
          <p>
            ¿Eliminar la factura {eliminar.numero}? Se borran también sus líneas y el vínculo con
            los presupuestos. Esta acción no se puede deshacer.
          </p>
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              disabled={borrando}
              onClick={confirmarEliminar}
            >
              {borrando ? 'Eliminando...' : 'Sí, eliminar'}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setEliminar(null)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}

      {vistaPdf && (
        <PdfPreviewModal
          url={vistaPdf.url}
          archivo={vistaPdf.archivo}
          titulo="Factura"
          onCerrar={() => setVistaPdf(null)}
          onDescargar={() => detalle && descargar(detalle)}
        />
      )}
    </div>
  )
}

// ---------- Nueva factura ----------
function NuevaFacturaModal({
  impuestosDefecto,
  cuentas,
  onCerrar,
  onCreada,
}: {
  impuestosDefecto: number
  cuentas: string[]
  onCerrar: () => void
  onCreada: () => void
}) {
  const [modo, setModo] = useState<'clasica' | 'presupuestos'>('clasica')
  const [clienteNombre, setClienteNombre] = useState('')
  const [impuestos, setImpuestos] = useState(String(impuestosDefecto))
  const [cuenta, setCuenta] = useState(cuentas[0] ?? '')
  const [notas, setNotas] = useState('')
  const [lineas, setLineas] = useState<LineaManual[]>([{ concepto: '', cantidad: 1, precio_unitario: 0 }])

  const [presupuestos, setPresupuestos] = useState<PresupuestoElegible[]>([])
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const [busqueda, setBusqueda] = useState('')

  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (modo !== 'presupuestos') return
    // Se excluyen los presupuestos ya vinculados a una factura (por RLS, solo los
    // míos) para no poder facturar dos veces el mismo. Si se borra esa factura,
    // el vínculo cae en cascada y el presupuesto vuelve a estar disponible.
    Promise.all([
      supabase
        .from('presupuestos')
        .select('id, num_presupuesto, total_facturar, cliente_id, empresa_id, vehiculos(matricula)')
        .order('created_at', { ascending: false }),
      supabase.from('factura_presupuestos').select('presupuesto_id'),
    ]).then(([{ data }, { data: fp }]) => {
      const yaFacturados = new Set(
        ((fp ?? []) as { presupuesto_id: string }[]).map((r) => r.presupuesto_id)
      )
      setPresupuestos(
        ((data ?? []) as unknown as (PresupuestoElegible & {
          vehiculos: { matricula: string | null } | null
        })[])
          .map((p) => ({ ...p, matricula: p.vehiculos?.matricula ?? null }))
          .filter((p) => !yaFacturados.has(p.id))
      )
    })
  }, [modo])

  const baseManual = lineas.reduce((s, l) => s + l.cantidad * l.precio_unitario, 0)
  const basePresupuestos = presupuestos
    .filter((p) => elegidos.has(p.id))
    .reduce((s, p) => s + p.total_facturar, 0)
  const base = modo === 'clasica' ? baseManual : basePresupuestos
  const total = base * (1 + (Number(impuestos) || 0) / 100)

  function toggle(id: string) {
    setElegidos((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  const resultados = presupuestos.filter(
    (p) =>
      !busqueda.trim() ||
      p.num_presupuesto.toLowerCase().includes(busqueda.trim().toLowerCase()) ||
      (p.matricula ?? '').toLowerCase().includes(busqueda.trim().toLowerCase())
  )

  // En "desde presupuestos" todos deben ser del mismo cliente o la misma empresa.
  const elegidosArr = presupuestos.filter((p) => elegidos.has(p.id))
  const mismoDestino =
    elegidosArr.length === 0 ||
    elegidosArr.every((p) => p.cliente_id === elegidosArr[0].cliente_id) ||
    elegidosArr.every((p) => p.empresa_id === elegidosArr[0].empresa_id)

  async function crear(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (modo === 'presupuestos' && !mismoDestino) {
      setError('Todos los presupuestos deben ser del mismo cliente o la misma empresa.')
      return
    }
    if (modo === 'presupuestos' && elegidos.size === 0) {
      setError('Elige al menos un presupuesto.')
      return
    }
    setGuardando(true)

    const pct = Number(impuestos) || 0
    const { data: fac, error: err } = await supabase
      .from('facturas')
      .insert({
        cliente_nombre: clienteNombre || null,
        cliente_id: modo === 'presupuestos' ? elegidosArr[0]?.cliente_id ?? null : null,
        empresa_id: modo === 'presupuestos' ? elegidosArr[0]?.empresa_id ?? null : null,
        impuestos_pct: pct,
        total_base: base,
        total,
        cuenta_bancaria: cuenta || null,
        notas: notas || null,
      })
      .select('id')
      .single()

    if (err || !fac) {
      setGuardando(false)
      setError('No se pudo crear la factura: ' + (err?.message ?? ''))
      return
    }

    if (modo === 'clasica') {
      const filas = lineas
        .filter((l) => l.concepto.trim())
        .map((l) => ({
          factura_id: fac.id,
          concepto: l.concepto,
          cantidad: l.cantidad,
          precio_unitario: l.precio_unitario,
          subtotal: l.cantidad * l.precio_unitario,
        }))
      if (filas.length) await supabase.from('factura_lineas').insert(filas)
    } else {
      await supabase
        .from('factura_presupuestos')
        .insert(elegidosArr.map((p) => ({ factura_id: fac.id, presupuesto_id: p.id })))
      // Una línea por presupuesto para el desglose del PDF.
      await supabase.from('factura_lineas').insert(
        elegidosArr.map((p) => ({
          factura_id: fac.id,
          concepto: `Presupuesto ${p.num_presupuesto}`,
          cantidad: 1,
          precio_unitario: p.total_facturar,
          subtotal: p.total_facturar,
        }))
      )
    }

    setGuardando(false)
    onCreada()
  }

  return (
    <Modal titulo="Nueva factura" onCerrar={onCerrar}>
      <form className="formulario-ficha" onSubmit={crear}>
        <div className="acciones-lista">
          <button
            type="button"
            className={modo === 'clasica' ? '' : 'boton-secundario'}
            onClick={() => setModo('clasica')}
          >
            Clásica
          </button>
          <button
            type="button"
            className={modo === 'presupuestos' ? '' : 'boton-secundario'}
            onClick={() => setModo('presupuestos')}
          >
            Desde presupuestos
          </button>
        </div>

        <label>
          Cliente (nombre)
          <input value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)} />
        </label>

        {modo === 'clasica' ? (
          <>
            {lineas.map((l, i) => (
              <div key={i} className="grid-campos">
                <label>
                  Concepto
                  <input
                    value={l.concepto}
                    onChange={(e) =>
                      setLineas((p) => p.map((x, j) => (j === i ? { ...x, concepto: e.target.value } : x)))
                    }
                  />
                </label>
                <label>
                  Cantidad
                  <input
                    type="number"
                    value={l.cantidad}
                    onChange={(e) =>
                      setLineas((p) =>
                        p.map((x, j) => (j === i ? { ...x, cantidad: Number(e.target.value) } : x))
                      )
                    }
                  />
                </label>
                <label>
                  Precio (€)
                  <input
                    type="number"
                    value={l.precio_unitario}
                    onChange={(e) =>
                      setLineas((p) =>
                        p.map((x, j) => (j === i ? { ...x, precio_unitario: Number(e.target.value) } : x))
                      )
                    }
                  />
                </label>
              </div>
            ))}
            <button
              type="button"
              className="boton-secundario boton-pequeno"
              onClick={() => setLineas((p) => [...p, { concepto: '', cantidad: 1, precio_unitario: 0 }])}
            >
              + Añadir línea
            </button>
          </>
        ) : (
          <>
            <input
              type="search"
              placeholder="Buscar presupuesto por número o matrícula..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
            <ul className="lista-adjuntos">
              {resultados.map((p) => (
                <li key={p.id} className="adjunto">
                  <label className="etiqueta-checkbox">
                    <input type="checkbox" checked={elegidos.has(p.id)} onChange={() => toggle(p.id)} />
                    <strong>{p.num_presupuesto}</strong>
                    {p.matricula ? ` · ${p.matricula}` : ''}
                  </label>
                  <span className="nota-campo">{formatearEuros(p.total_facturar)}</span>
                </li>
              ))}
            </ul>
            {!mismoDestino && (
              <p className="mensaje-alerta">
                Los presupuestos elegidos no son del mismo cliente/empresa.
              </p>
            )}
          </>
        )}

        <div className="grid-campos">
          <label>
            Impuestos (%)
            <input
              type="number"
              step="0.01"
              value={impuestos}
              onChange={(e) => setImpuestos(e.target.value)}
            />
          </label>
          <label>
            Cuenta bancaria
            <Desplegable
              valor={cuenta}
              onCambiar={setCuenta}
              placeholder="Ninguna"
              opciones={[
                { valor: '', etiqueta: 'Ninguna' },
                ...cuentas.map((c) => ({ valor: c, etiqueta: c })),
              ]}
            />
          </label>
        </div>

        <label>
          Notas
          <input value={notas} onChange={(e) => setNotas(e.target.value)} />
        </label>

        <p className="nota-campo">
          Base: {formatearEuros(base)} · Total: <strong>{formatearEuros(total)}</strong>
        </p>

        {error && <p className="mensaje-error">{error}</p>}

        <div className="acciones-lista">
          <button type="submit" disabled={guardando}>
            {guardando ? 'Creando...' : 'Crear factura'}
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ---------- Detalle ----------
function DetalleFacturaModal({
  factura,
  onCerrar,
  onCambiarEstado,
  onVer,
  onDescargar,
  onEditar,
  onEliminar,
}: {
  factura: Factura
  onCerrar: () => void
  onCambiarEstado: (e: EstadoFactura) => void
  onVer: () => void
  onDescargar: () => void
  onEditar: () => void
  onEliminar: () => void
}) {
  const [presupuestos, setPresupuestos] = useState<{ id: string; num: string }[]>([])
  const [lineas, setLineas] = useState<FacturaLineaPdf[]>([])
  const [avisoEnviar, setAvisoEnviar] = useState(false)

  useEffect(() => {
    supabase
      .from('factura_presupuestos')
      .select('presupuesto_id, presupuestos(num_presupuesto)')
      .eq('factura_id', factura.id)
      .then(({ data }) =>
        setPresupuestos(
          ((data ?? []) as unknown as { presupuesto_id: string; presupuestos: { num_presupuesto: string } | null }[]).map(
            (r) => ({ id: r.presupuesto_id, num: r.presupuestos?.num_presupuesto ?? '' })
          )
        )
      )
    supabase
      .from('factura_lineas')
      .select('concepto, cantidad, precio_unitario, subtotal')
      .eq('factura_id', factura.id)
      .then(({ data }) => setLineas((data ?? []) as FacturaLineaPdf[]))
  }, [factura.id])

  return (
    <Modal titulo={`Factura ${factura.numero}`} onCerrar={onCerrar}>
      <div className="formulario-ficha factura-digital">
        <p className="nota-campo">{new Date(factura.fecha).toLocaleDateString('es-ES')}</p>
        {factura.cliente_nombre && (
          <p>
            <strong>Cliente:</strong> {factura.cliente_nombre}
          </p>
        )}

        <div className="tabla-scroll">
          <table className="tabla-empresas">
            <thead>
              <tr>
                <th>Concepto</th>
                <th>Cantidad</th>
                <th>Precio</th>
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {lineas.map((l, i) => (
                <tr key={i}>
                  <td>{l.concepto}</td>
                  <td>{l.cantidad}</td>
                  <td>{formatearEuros(l.precio_unitario)}</td>
                  <td>{formatearEuros(l.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="nota-campo">Base: {formatearEuros(factura.total_base)}</p>
        <p className="nota-campo">
          Impuestos ({factura.impuestos_pct}%):{' '}
          {formatearEuros(factura.total - factura.total_base)}
        </p>
        <p>
          <strong>TOTAL: {formatearEuros(factura.total)}</strong>
        </p>
        {factura.cuenta_bancaria && (
          <p className="nota-campo">Cuenta: {factura.cuenta_bancaria}</p>
        )}
        {factura.notas && <p className="nota-campo">{factura.notas}</p>}

        <label>
          Estado
          <Desplegable
            valor={factura.estado}
            onCambiar={(v) => onCambiarEstado(v as EstadoFactura)}
            opciones={ESTADOS.map((e) => ({ valor: e, etiqueta: ETIQUETA_ESTADO[e] }))}
          />
        </label>

        {presupuestos.length > 0 && (
          <div>
            <p className="nota-campo">Presupuestos facturados:</p>
            <ul className="lista-adjuntos">
              {presupuestos.map((p) => (
                <li key={p.id} className="adjunto">
                  <Link to={`/presupuestos/${p.id}`}>{p.num}</Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="acciones-lista">
          <button type="button" onClick={onVer}>
            Ver PDF
          </button>
          <button type="button" className="boton-secundario" onClick={onDescargar}>
            Descargar
          </button>
          <button type="button" className="boton-secundario" onClick={onEditar}>
            Editar
          </button>
          <button type="button" className="boton-secundario" onClick={() => setAvisoEnviar(true)}>
            Enviar
          </button>
          <button type="button" className="boton-peligro" onClick={onEliminar}>
            Eliminar
          </button>
        </div>
        {avisoEnviar && (
          <p className="nota-campo mensaje-info">
            El envío por email requiere configurar el correo de facturación (Ajustes) y un proveedor
            de email. De momento usa Descargar o Compartir desde "Ver PDF".
          </p>
        )}
      </div>
    </Modal>
  )
}

// ---------- Editar ----------
function EditarFacturaModal({
  factura,
  cuentas,
  onCerrar,
  onGuardada,
}: {
  factura: Factura
  cuentas: string[]
  onCerrar: () => void
  onGuardada: () => void
}) {
  const [clienteNombre, setClienteNombre] = useState(factura.cliente_nombre ?? '')
  const [impuestos, setImpuestos] = useState(String(factura.impuestos_pct))
  const [cuenta, setCuenta] = useState(factura.cuenta_bancaria ?? '')
  const [notas, setNotas] = useState(factura.notas ?? '')
  const [lineas, setLineas] = useState<LineaManual[]>([])
  const [cargandoLineas, setCargandoLineas] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('factura_lineas')
      .select('concepto, cantidad, precio_unitario')
      .eq('factura_id', factura.id)
      .then(({ data }) => {
        setLineas(
          ((data ?? []) as LineaManual[]).map((l) => ({
            concepto: l.concepto,
            cantidad: l.cantidad,
            precio_unitario: l.precio_unitario,
          }))
        )
        setCargandoLineas(false)
      })
  }, [factura.id])

  const base = lineas.reduce((s, l) => s + l.cantidad * l.precio_unitario, 0)
  const total = base * (1 + (Number(impuestos) || 0) / 100)

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)

    const pct = Number(impuestos) || 0
    const { error: err } = await supabase
      .from('facturas')
      .update({
        cliente_nombre: clienteNombre || null,
        impuestos_pct: pct,
        total_base: base,
        total,
        cuenta_bancaria: cuenta || null,
        notas: notas || null,
      })
      .eq('id', factura.id)

    if (err) {
      setGuardando(false)
      setError('No se pudo guardar: ' + err.message)
      return
    }

    // Reemplaza las líneas: se borran las viejas y se insertan las editadas.
    await supabase.from('factura_lineas').delete().eq('factura_id', factura.id)
    const filas = lineas
      .filter((l) => l.concepto.trim())
      .map((l) => ({
        factura_id: factura.id,
        concepto: l.concepto,
        cantidad: l.cantidad,
        precio_unitario: l.precio_unitario,
        subtotal: l.cantidad * l.precio_unitario,
      }))
    if (filas.length) await supabase.from('factura_lineas').insert(filas)

    setGuardando(false)
    onGuardada()
  }

  return (
    <Modal titulo={`Editar factura ${factura.numero}`} onCerrar={onCerrar}>
      <form className="formulario-ficha" onSubmit={guardar}>
        <label>
          Cliente (nombre)
          <input value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)} />
        </label>

        {cargandoLineas ? (
          <p className="mensaje-carga">Cargando líneas...</p>
        ) : (
          <>
            {lineas.map((l, i) => (
              <div key={i} className="factura-linea-editar">
                <div className="grid-campos">
                  <label>
                    Concepto
                    <input
                      value={l.concepto}
                      onChange={(e) =>
                        setLineas((p) =>
                          p.map((x, j) => (j === i ? { ...x, concepto: e.target.value } : x))
                        )
                      }
                    />
                  </label>
                  <label>
                    Cantidad
                    <input
                      type="number"
                      value={l.cantidad}
                      onChange={(e) =>
                        setLineas((p) =>
                          p.map((x, j) => (j === i ? { ...x, cantidad: Number(e.target.value) } : x))
                        )
                      }
                    />
                  </label>
                  <label>
                    Precio (€)
                    <input
                      type="number"
                      value={l.precio_unitario}
                      onChange={(e) =>
                        setLineas((p) =>
                          p.map((x, j) =>
                            j === i ? { ...x, precio_unitario: Number(e.target.value) } : x
                          )
                        )
                      }
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className="boton-enlace"
                  onClick={() => setLineas((p) => p.filter((_, j) => j !== i))}
                >
                  Quitar línea
                </button>
              </div>
            ))}
            <button
              type="button"
              className="boton-secundario boton-pequeno"
              onClick={() => setLineas((p) => [...p, { concepto: '', cantidad: 1, precio_unitario: 0 }])}
            >
              Añadir línea
            </button>
          </>
        )}

        <div className="grid-campos">
          <label>
            Impuestos (%)
            <input
              type="number"
              step="0.01"
              value={impuestos}
              onChange={(e) => setImpuestos(e.target.value)}
            />
          </label>
          <label>
            Cuenta bancaria
            <Desplegable
              valor={cuenta}
              onCambiar={setCuenta}
              placeholder="Ninguna"
              opciones={[
                { valor: '', etiqueta: 'Ninguna' },
                ...cuentas.map((c) => ({ valor: c, etiqueta: c })),
              ]}
            />
          </label>
        </div>

        <label>
          Notas
          <input value={notas} onChange={(e) => setNotas(e.target.value)} />
        </label>

        <p className="nota-campo">
          Base: {formatearEuros(base)} · Total: <strong>{formatearEuros(total)}</strong>
        </p>

        {error && <p className="mensaje-error">{error}</p>}

        <div className="acciones-lista">
          <button type="submit" disabled={guardando}>
            {guardando ? 'Guardando...' : 'Guardar cambios'}
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ---------- Ajustes ----------
function AjustesFacturaModal({ onCerrar }: { onCerrar: () => void }) {
  const { session, profile } = useAuth()
  const [impuestos, setImpuestos] = useState(String(profile?.factura_impuestos_pct ?? 0))
  const [email, setEmail] = useState(profile?.factura_email ?? '')
  const [cuentas, setCuentas] = useState<string[]>((profile?.cuentas_bancarias as string[]) ?? [])
  const [nueva, setNueva] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [exito, setExito] = useState(false)

  async function guardar() {
    if (!session) return
    setGuardando(true)
    await supabase
      .from('profiles')
      .update({
        factura_impuestos_pct: Number(impuestos) || 0,
        factura_email: email || null,
        cuentas_bancarias: cuentas,
      })
      .eq('id', session.user.id)
    setGuardando(false)
    setExito(true)
  }

  return (
    <Modal titulo="⚙️ Ajustes de facturación" onCerrar={onCerrar}>
      <div className="formulario-ficha">
        <label>
          Impuestos por defecto (%)
          <input
            type="number"
            step="0.01"
            value={impuestos}
            onChange={(e) => setImpuestos(e.target.value)}
          />
        </label>
        <label>
          Email de envío de facturas
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>

        <fieldset className="fieldset-plano">
          <legend>Cuentas bancarias</legend>
          <ul className="lista-adjuntos">
            {cuentas.map((c, i) => (
              <li key={i} className="adjunto">
                <span>{c}</span>
                <button
                  type="button"
                  className="boton-secundario boton-pequeno"
                  onClick={() => setCuentas((p) => p.filter((_, j) => j !== i))}
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
          <div className="acciones-lista">
            <input
              placeholder="IBAN / número de cuenta"
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
            />
            <button
              type="button"
              className="boton-secundario"
              onClick={() => {
                if (nueva.trim()) {
                  setCuentas((p) => [...p, nueva.trim()])
                  setNueva('')
                }
              }}
            >
              Añadir
            </button>
          </div>
        </fieldset>

        {exito && <p className="nota-campo">Ajustes guardados.</p>}
        <div className="acciones-lista">
          <button type="button" onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cerrar
          </button>
        </div>
      </div>
    </Modal>
  )
}
