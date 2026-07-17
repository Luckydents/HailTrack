import { repartoCuadra, type Reparto } from '../lib/comisionReparto'

type Parte = 'tecnico' | 'empresa' | 'taller'

interface Props {
  reparto: Reparto
  // Qué partes están presentes (para el aviso de suma y la absorción).
  hayTecnico: boolean
  hayEmpresa: boolean
  // Parte del que mira, para resaltarla (null si su rol no participa).
  resaltar: Parte | null
  soloLectura?: boolean
  onCambiar?: (parte: Parte, valor: number) => void
}

const ETIQUETA: Record<Parte, string> = {
  tecnico: 'Técnico',
  empresa: 'Empresa',
  taller: 'Taller',
}

// Muestra (y opcionalmente edita) el reparto de comisión. Nunca se imprime en el
// PDF: es solo para la ficha. La parte del que mira se resalta.
export function SeccionComisiones({
  reparto,
  hayTecnico,
  hayEmpresa,
  resaltar,
  soloLectura = false,
  onCambiar,
}: Props) {
  const cuadra = repartoCuadra(reparto, { hayTecnico, hayEmpresa })
  const partes: Parte[] = ['tecnico', 'empresa', 'taller']
  const presente: Record<Parte, boolean> = {
    tecnico: hayTecnico,
    empresa: hayEmpresa,
    taller: true,
  }

  return (
    <fieldset className="seccion-comisiones">
      <legend>Comisiones</legend>
      <div className="grid-campos">
        {partes.map((parte) =>
          presente[parte] ? (
            <label key={parte} className={resaltar === parte ? 'comision-propia' : undefined}>
              {ETIQUETA[parte]} (%){resaltar === parte ? ' · tuya' : ''}
              <input
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={reparto[parte]}
                disabled={soloLectura || !onCambiar}
                onChange={(e) => onCambiar?.(parte, Number(e.target.value))}
                onFocus={(e) => e.target.select()}
              />
            </label>
          ) : null
        )}
      </div>
      {!cuadra && (
        <p className="nota-campo aviso-campana">Las comisiones no suman 100%.</p>
      )}
      <p className="nota-campo">Solo visible aquí; nunca sale en el PDF.</p>
    </fieldset>
  )
}
