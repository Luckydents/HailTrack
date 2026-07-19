import type { PresupuestoLinea } from '../lib/tipos'
import {
  agregarPorPanel,
  ESTADO_PIEZA_COLOR,
  ESTADO_PIEZA_ETIQUETA,
  type EstadoPieza,
} from '../lib/estadoPieza'

// Posición aproximada de cada panel en una vista cenital del coche (frente
// arriba). Los paneles sin coordenada se muestran como chips debajo.
const POS: Record<string, { x: number; y: number }> = {
  'Parachoques delantero': { x: 110, y: 24 },
  Capó: { x: 110, y: 70 },
  'Aleta delantera izquierda': { x: 48, y: 78 },
  'Aleta delantera derecha': { x: 172, y: 78 },
  'Montante izquierdo': { x: 44, y: 120 },
  'Montante derecho': { x: 176, y: 120 },
  'Techo solar': { x: 110, y: 120 },
  Techo: { x: 110, y: 160 },
  'Puerta delantera izquierda': { x: 44, y: 150 },
  'Puerta delantera derecha': { x: 176, y: 150 },
  'Puerta trasera izquierda': { x: 44, y: 190 },
  'Puerta trasera derecha': { x: 176, y: 190 },
  'Puerta corredera izquierda': { x: 44, y: 170 },
  'Puerta corredera derecha': { x: 176, y: 170 },
  'Panel lateral izquierdo': { x: 44, y: 215 },
  'Panel lateral derecho': { x: 176, y: 215 },
  'Aleta trasera izquierda': { x: 48, y: 235 },
  'Aleta trasera derecha': { x: 172, y: 235 },
  'Maletero alto': { x: 110, y: 250 },
  Maletero: { x: 110, y: 285 },
  'Parachoques posterior': { x: 110, y: 316 },
}

const LEYENDA: EstadoPieza[] = ['salvar', 'rsv', 'ptp', 'cambio']

// Esquema del coche con un indicador de color por pieza dañada (verde salvar,
// amarillo reserva de pintura, naranja a pintura, rojo cambio) y el número total
// de impactos en cada una. Se ve en el creador y en la ficha del presupuesto.
export function EsquemaCoche({ lineas }: { lineas: PresupuestoLinea[] }) {
  const porPanel = agregarPorPanel(lineas)
  if (porPanel.length === 0) return null

  const sinCoordenada = porPanel.filter((ag) => !POS[ag.panel])

  return (
    <div className="esquema-coche">
      <svg viewBox="0 0 220 340" width="100%" style={{ maxWidth: 320 }} role="img"
        aria-label="Esquema de daños del coche">
        {/* Carrocería (vista cenital, frente arriba) */}
        <rect x="30" y="14" width="160" height="312" rx="46" fill="rgba(255,255,255,0.04)"
          stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
        {/* Parabrisas y luneta */}
        <path d="M55 96 L165 96 L150 120 L70 120 Z" fill="rgba(120,180,255,0.10)"
          stroke="rgba(255,255,255,0.15)" />
        <path d="M70 200 L150 200 L165 224 L55 224 Z" fill="rgba(120,180,255,0.10)"
          stroke="rgba(255,255,255,0.15)" />

        {porPanel.map((ag) => {
          const pos = POS[ag.panel]
          if (!pos) return null
          return (
            <g key={ag.panel}>
              <title>{`${ag.panel}: ${ESTADO_PIEZA_ETIQUETA[ag.estado]} · ${ag.impactos} impacto${ag.impactos === 1 ? '' : 's'}`}</title>
              <circle cx={pos.x} cy={pos.y} r="12" fill={ESTADO_PIEZA_COLOR[ag.estado]}
                stroke="rgba(0,0,0,0.35)" strokeWidth="1" />
              <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize="11" fontWeight="700"
                fill="#0b0b12">
                {ag.impactos}
              </text>
            </g>
          )
        })}
      </svg>

      <div className="esquema-leyenda">
        {LEYENDA.map((e) => (
          <span key={e} className="esquema-leyenda-item">
            <span className="esquema-punto" style={{ background: ESTADO_PIEZA_COLOR[e] }} />
            {ESTADO_PIEZA_ETIQUETA[e]}
          </span>
        ))}
      </div>

      {sinCoordenada.length > 0 && (
        <p className="nota-campo">
          {sinCoordenada
            .map((ag) => `${ag.panel}: ${ESTADO_PIEZA_ETIQUETA[ag.estado]} (${ag.impactos})`)
            .join(' · ')}
        </p>
      )}
    </div>
  )
}
