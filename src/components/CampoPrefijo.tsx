import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { normalizarPrefijo } from '../lib/texto'
import { Modal } from './Modal'

interface Props {
  // RPC que aplica el cambio. Ambas tienen la misma firma (p_prefijo, p_retroactivo).
  rpc: 'cambiar_prefijo_presupuestos' | 'cambiar_prefijo_facturas'
  // Cómo se llama lo que se numera, en plural y minúscula ("presupuestos").
  nombrePlural: string
  valorInicial: string
  porDefecto: string
  onCambiado?: () => void
}

/**
 * Prefijo de numeración (3 letras) de presupuestos o de facturas.
 *
 * Es un bloque autónomo con su propio botón: cambiar una serie de numeración no
 * es un ajuste más que se guarda de paso, tiene su propia confirmación porque
 * puede renumerar documentos ya emitidos.
 */
export function CampoPrefijo({ rpc, nombrePlural, valorInicial, porDefecto, onCambiado }: Props) {
  const [prefijo, setPrefijo] = useState(normalizarPrefijo(valorInicial))
  const [original, setOriginal] = useState(normalizarPrefijo(valorInicial))
  const [confirmando, setConfirmando] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)

  const muestra = prefijo || porDefecto
  const cambiado = prefijo !== original

  function pedirConfirmacion() {
    setError(null)
    setExito(null)
    if (prefijo.length !== 3) {
      setError('El prefijo debe tener exactamente 3 letras.')
      return
    }
    setConfirmando(true)
  }

  async function aplicar(retroactivo: boolean) {
    setConfirmando(false)
    setAplicando(true)
    const { error: errorRpc } = await supabase.rpc(rpc, {
      p_prefijo: prefijo,
      p_retroactivo: retroactivo,
    })
    setAplicando(false)
    if (errorRpc) {
      setError('No se pudo cambiar el prefijo: ' + errorRpc.message)
      return
    }
    setOriginal(prefijo)
    setExito(
      retroactivo
        ? `Prefijo cambiado y ${nombrePlural} existentes renumerados.`
        : `Prefijo cambiado. Se aplicará a los ${nombrePlural} nuevos.`
    )
    onCambiado?.()
  }

  return (
    <>
      <label>
        Prefijo de {nombrePlural} (3 letras)
        <input
          value={prefijo}
          onChange={(e) => setPrefijo(normalizarPrefijo(e.target.value))}
          maxLength={3}
          placeholder={`Ej: ${porDefecto}`}
        />
        <span className="nota-campo">
          Se numeran {muestra}000001, {muestra}000002…
        </span>
      </label>

      {cambiado && (
        <div className="acciones-lista">
          <button
            type="button"
            className="boton-secundario boton-pequeno"
            disabled={aplicando}
            onClick={pedirConfirmacion}
          >
            {aplicando ? 'Aplicando...' : 'Aplicar prefijo'}
          </button>
          <button
            type="button"
            className="boton-enlace"
            onClick={() => {
              setPrefijo(original)
              setError(null)
            }}
          >
            Descartar
          </button>
        </div>
      )}

      {error && <p className="mensaje-error">{error}</p>}
      {exito && <p className="nota-campo">{exito}</p>}

      {confirmando && (
        <Modal titulo={`⚠️ Cambiar prefijo de ${nombrePlural}`} onCerrar={() => setConfirmando(false)}>
          <p>
            Vas a cambiar el prefijo de <strong>{original || porDefecto}</strong> a{' '}
            <strong>{prefijo}</strong>. ¿Cómo quieres aplicarlo?
          </p>
          <p className="nota-campo">
            "Solo futuros": los nuevos empezarán en {prefijo}000001 y los actuales conservan su
            número. "Renumerar todos": se reescriben también los {nombrePlural} ya existentes con el
            nuevo prefijo. Esta última no se puede deshacer.
          </p>
          <div className="acciones-lista">
            <button type="button" disabled={aplicando} onClick={() => aplicar(false)}>
              Solo futuros
            </button>
            <button
              type="button"
              className="boton-peligro"
              disabled={aplicando}
              onClick={() => aplicar(true)}
            >
              Renumerar todos
            </button>
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setConfirmando(false)}
            >
              Cancelar
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
