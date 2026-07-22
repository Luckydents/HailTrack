import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { CampoPrefijo } from './CampoPrefijo'
import { Modal } from './Modal'

// Ajuste de parámetros generales de presupuestos (botón engranaje en la pantalla
// Presupuestos). Edita los factores/tarifas de granizo del perfil, que el
// creador de presupuestos lee automáticamente. El aviso deja claro que el cambio
// solo afecta a los presupuestos NUEVOS (los ya guardados llevan su snapshot).
export function ParametrosPresupuestoModal({ onCerrar }: { onCerrar: () => void }) {
  const { session, profile } = useAuth()

  const [tarifaHora, setTarifaHora] = useState(String(profile?.tarifa_hora ?? 0))
  const [factorAlu, setFactorAlu] = useState(String(profile?.factor_aluminum ?? 1))
  const [factorPtp, setFactorPtp] = useState(String(profile?.factor_push_to_paint ?? 1))
  const [factorGpr, setFactorGpr] = useState(String(profile?.factor_pegamento ?? 1))
  const [impuestos, setImpuestos] = useState(String(profile?.impuestos_pct ?? 0))

  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exito, setExito] = useState(false)

  async function guardar() {
    if (!session) return
    setError(null)
    setGuardando(true)
    const { error: err } = await supabase
      .from('profiles')
      .update({
        tarifa_hora: Number(tarifaHora) || 0,
        factor_aluminum: Number(factorAlu) || 0,
        factor_push_to_paint: Number(factorPtp) || 0,
        factor_pegamento: Number(factorGpr) || 0,
        impuestos_pct: Number(impuestos) || 0,
      })
      .eq('id', session.user.id)
    setGuardando(false)
    if (err) {
      setError('No se pudo guardar: ' + err.message)
      return
    }
    setExito(true)
  }

  return (
    <Modal titulo="⚙️ Parámetros de presupuestos" onCerrar={onCerrar}>
      <div className="formulario-ficha">
        <p className="mensaje-alerta">
          Estos parámetros solo se aplican a los presupuestos NUEVOS. Los ya guardados conservan los
          valores con los que se crearon.
        </p>

        <label>
          Precio por hora (€)
          <input
            type="number"
            step="0.01"
            min={0}
            value={tarifaHora}
            onChange={(e) => setTarifaHora(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <div className="grid-campos">
          <label>
            Factor ALU
            <input
              type="number"
              step="0.01"
              min={0}
              value={factorAlu}
              onChange={(e) => setFactorAlu(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <label>
            Factor PTP
            <input
              type="number"
              step="0.01"
              min={0}
              value={factorPtp}
              onChange={(e) => setFactorPtp(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <label>
            Factor GPR
            <input
              type="number"
              step="0.01"
              min={0}
              value={factorGpr}
              onChange={(e) => setFactorGpr(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          </label>
        </div>
        <label>
          Impuestos (%)
          <input
            type="number"
            step="0.01"
            min={0}
            max={100}
            value={impuestos}
            onChange={(e) => setImpuestos(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        </label>

        <fieldset>
          <legend>Numeración</legend>
          <CampoPrefijo
            rpc="cambiar_prefijo_presupuestos"
            nombrePlural="presupuestos"
            valorInicial={profile?.prefijo_presupuesto ?? ''}
            porDefecto="PRS"
          />
        </fieldset>

        {error && <p className="mensaje-error">{error}</p>}
        {exito && <p className="nota-campo">Parámetros guardados. Se aplicarán a los nuevos presupuestos.</p>}

        <div className="acciones-lista">
          <button type="button" onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando...' : 'Guardar parámetros'}
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cerrar
          </button>
        </div>
      </div>
    </Modal>
  )
}
