import type { PresupuestoLinea } from '../lib/tipos'
import {
  agregarPorPanel,
  ESTADO_PIEZA_COLOR,
  ESTADO_PIEZA_ETIQUETA,
  type EstadoPieza,
} from '../lib/estadoPieza'
import cocheModelo from '../assets/coche-modelo.png'

type Lado = 'izq' | 'der' | 'centro'

// El coche (imagen) ocupa la banda central x 60..180; a los lados quedan calles
// para los indicadores de los paneles laterales. y va de 8 (frontal) a 240
// (trasera). Cada panel: su altura y de qué lado sale el indicador.
const PANELES: Record<string, { y: number; lado: Lado }> = {
  'Parachoques delantero': { y: 18, lado: 'centro' },
  Capó: { y: 48, lado: 'centro' },
  'Aleta delantera izquierda': { y: 55, lado: 'izq' },
  'Aleta delantera derecha': { y: 55, lado: 'der' },
  'Montante izquierdo': { y: 101, lado: 'izq' },
  'Montante derecho': { y: 101, lado: 'der' },
  'Techo solar': { y: 120, lado: 'centro' },
  Techo: { y: 140, lado: 'centro' },
  'Puerta delantera izquierda': { y: 114, lado: 'izq' },
  'Puerta delantera derecha': { y: 114, lado: 'der' },
  'Puerta corredera izquierda': { y: 140, lado: 'izq' },
  'Puerta corredera derecha': { y: 140, lado: 'der' },
  'Puerta trasera izquierda': { y: 166, lado: 'izq' },
  'Puerta trasera derecha': { y: 166, lado: 'der' },
  'Panel lateral izquierdo': { y: 150, lado: 'izq' },
  'Panel lateral derecho': { y: 150, lado: 'der' },
  'Aleta trasera izquierda': { y: 196, lado: 'izq' },
  'Aleta trasera derecha': { y: 196, lado: 'der' },
  'Maletero alto': { y: 192, lado: 'centro' },
  Maletero: { y: 212, lado: 'centro' },
  'Parachoques posterior': { y: 234, lado: 'centro' },
}

// x del círculo (cx) y punto de anclaje en el coche (ax) según el lado.
const LADO_X: Record<Lado, { cx: number; ax: number }> = {
  izq: { cx: 28, ax: 66 },
  der: { cx: 212, ax: 174 },
  centro: { cx: 120, ax: 120 },
}

const LEYENDA: EstadoPieza[] = ['salvar', 'rsv', 'ptp', 'cambio']

// Esquema de daños sobre una imagen cenital del coche: un indicador por pieza
// dañada, con color según estado (verde salvar, amarillo reserva, naranja a
// pintura, rojo cambio) y el nº de impactos. Se ve en el creador y en la ficha.
export function EsquemaCoche({ lineas }: { lineas: PresupuestoLinea[] }) {
  const porPanel = agregarPorPanel(lineas)
  if (porPanel.length === 0) return null

  const sinCoordenada = porPanel.filter((ag) => !PANELES[ag.panel])

  return (
    <div className="esquema-coche">
      <svg
        viewBox="0 0 240 252"
        width="100%"
        style={{ maxWidth: 340 }}
        role="img"
        aria-label="Esquema de daños del coche"
      >
        <image href={cocheModelo} x="60" y="8" width="120" height="232" preserveAspectRatio="xMidYMid meet" />

        {porPanel.map((ag) => {
          const p = PANELES[ag.panel]
          if (!p) return null
          const { cx, ax } = LADO_X[p.lado]
          const color = ESTADO_PIEZA_COLOR[ag.estado]
          return (
            <g key={ag.panel}>
              <title>{`${ag.panel}: ${ESTADO_PIEZA_ETIQUETA[ag.estado]} · ${ag.impactos} impacto${ag.impactos === 1 ? '' : 's'}`}</title>
              {p.lado !== 'centro' && (
                <line x1={cx} y1={p.y} x2={ax} y2={p.y} stroke="rgba(255,255,255,0.30)" strokeWidth="1" />
              )}
              <circle cx={cx} cy={p.y} r="13" fill={color} stroke="rgba(0,0,0,0.45)" strokeWidth="1.5" />
              <text x={cx} y={p.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0b0b12">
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
