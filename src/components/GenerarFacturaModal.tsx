import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from './Modal'
import { Desplegable } from './Desplegable'
import { useAuth } from '../contexts/AuthContext'
import { formatearEuros } from '../lib/calculo'
import {
  cargarDestinatario,
  cargarFacturables,
  conceptoDePresupuesto,
  crearFacturaDesdePresupuestos,
  decidirDestinatario,
  parteDesdePerfil,
  presupuestosYaFacturados,
  type ParteFactura,
  type PresupuestoFacturable,
} from '../lib/facturacion'

interface Props {
  // Presupuestos a facturar. Se pasan los ids: el modal carga lo que necesita,
  // así ninguna pantalla tiene que saber qué campos hacen falta.
  presupuestoIds: string[]
  onCerrar: () => void
  onCreada?: (facturaId: string) => void
}

/**
 * Modal único de "Generar factura". Lo usan la ficha y el listado de
 * presupuestos, la ficha y el listado de reparaciones, y la pantalla de
 * Facturas. Toda la lógica vive en src/lib/facturacion.ts.
 */
export function GenerarFacturaModal({ presupuestoIds, onCerrar, onCreada }: Props) {
  const { profile, session } = useAuth()
  const navigate = useNavigate()
  const miId = session?.user.id ?? null

  const [presupuestos, setPresupuestos] = useState<PresupuestoFacturable[]>([])
  const [yaFacturados, setYaFacturados] = useState<string[]>([])
  const [destinatario, setDestinatario] = useState<ParteFactura | null>(null)
  const [cargando, setCargando] = useState(true)
  const [impuestos, setImpuestos] = useState(String(profile?.factura_impuestos_pct ?? 0))
  const [cuenta, setCuenta] = useState((profile?.cuentas_bancarias as string[])?.[0] ?? '')
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cuentas = (profile?.cuentas_bancarias as string[]) ?? []

  // Los ids llegan casi siempre como array literal, que cambia de identidad en
  // cada render. Se depende de su contenido, no del array.
  const claveIds = presupuestoIds.join(',')

  useEffect(() => {
    let activo = true
    setCargando(true)
    ;(async () => {
      const ids = claveIds ? claveIds.split(',') : []
      const lista = await cargarFacturables(ids)
      const facturados = await presupuestosYaFacturados(ids)
      if (!activo) return
      setPresupuestos(lista)
      setYaFacturados(facturados)
      const pendientes = lista.filter((p) => !facturados.includes(p.id))
      if (pendientes.length > 0) {
        const parte = await cargarDestinatario(decidirDestinatario(pendientes[0], miId))
        if (activo) setDestinatario(parte)
      }
      if (activo) setCargando(false)
    })()
    return () => {
      activo = false
    }
  }, [claveIds, miId])

  const pendientes = presupuestos.filter((p) => !yaFacturados.includes(p.id))
  const destinos = pendientes.map((p) => decidirDestinatario(p, miId))
  const mismoDestino =
    destinos.length === 0 ||
    destinos.every((d) => d.tipo === destinos[0].tipo && d.refId === destinos[0].refId)

  const base = pendientes.reduce((s, p) => s + (p.total_facturar ?? 0), 0)
  const total = base * (1 + (Number(impuestos) || 0) / 100)
  const emisor = parteDesdePerfil(profile)

  async function generar() {
    setError(null)
    setGuardando(true)
    try {
      const factura = await crearFacturaDesdePresupuestos({
        presupuestos: pendientes,
        perfil: profile,
        miId,
        impuestosPct: Number(impuestos) || 0,
        cuentaBancaria: cuenta,
        notas,
      })
      setGuardando(false)
      if (onCreada) onCreada(factura.id)
      else navigate('/facturas')
      onCerrar()
    } catch (e) {
      setGuardando(false)
      setError(e instanceof Error ? e.message : 'No se pudo generar la factura.')
    }
  }

  return (
    <Modal titulo="Generar factura" onCerrar={onCerrar}>
      <div className="formulario-ficha">
        {cargando && <p className="mensaje-carga">Cargando presupuestos...</p>}

        {!cargando && (
          <>
            <div className="partes-factura">
              <div className="parte-factura">
                <span className="nota-campo">Emisor</span>
                <strong>{emisor.nombre || '—'}</strong>
                {emisor.direccion.map((l) => (
                  <span key={l} className="nota-campo">
                    {l}
                  </span>
                ))}
              </div>
              <div className="parte-factura">
                <span className="nota-campo">Destinatario</span>
                <strong>{destinatario?.nombre || '—'}</strong>
                {destinatario?.cif_nif && (
                  <span className="nota-campo">CIF/NIF: {destinatario.cif_nif}</span>
                )}
                {(destinatario?.direccion ?? []).map((l) => (
                  <span key={l} className="nota-campo">
                    {l}
                  </span>
                ))}
              </div>
            </div>

            {yaFacturados.length > 0 && (
              <p className="mensaje-alerta">
                {pendientes.length === 0
                  ? 'Estos presupuestos ya están facturados.'
                  : `${yaFacturados.length} presupuesto(s) ya facturado(s) se han descartado.`}
              </p>
            )}

            {!mismoDestino && (
              <p className="mensaje-error">
                Los presupuestos elegidos no se facturan al mismo destinatario. Genera una factura
                por cada uno.
              </p>
            )}

            {pendientes.length > 0 && (
              <ul className="lista-adjuntos">
                {pendientes.map((p) => (
                  <li key={p.id} className="adjunto">
                    <span>{conceptoDePresupuesto(p)}</span>
                    <span className="nota-campo">{formatearEuros(p.total_facturar)}</span>
                  </li>
                ))}
              </ul>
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
          </>
        )}

        {error && <p className="mensaje-error">{error}</p>}

        <div className="acciones-lista">
          <button
            type="button"
            className="boton-cta"
            disabled={cargando || guardando || pendientes.length === 0 || !mismoDestino}
            onClick={generar}
          >
            {guardando ? 'Generando...' : 'Generar factura'}
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </div>
    </Modal>
  )
}
