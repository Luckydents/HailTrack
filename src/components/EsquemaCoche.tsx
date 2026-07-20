import type { PresupuestoLinea } from '../lib/tipos'
import {
  agregarPorPanel,
  ESTADO_PIEZA_COLOR,
  ESTADO_PIEZA_ETIQUETA,
  type EstadoPieza,
} from '../lib/estadoPieza'

type Lado = 'izq' | 'der' | 'centro'

// Cada panel: su altura (y) en la vista cenital y de qué lado va el indicador.
// Los del centro (capó, techo, maletero...) se dibujan sobre la carrocería; los
// laterales, en la calle a izquierda/derecha con una línea que apunta a su zona.
const PANELES: Record<string, { y: number; lado: Lado }> = {
  'Parachoques delantero': { y: 40, lado: 'centro' },
  Capó: { y: 92, lado: 'centro' },
  'Aleta delantera izquierda': { y: 96, lado: 'izq' },
  'Aleta delantera derecha': { y: 96, lado: 'der' },
  'Montante izquierdo': { y: 138, lado: 'izq' },
  'Montante derecho': { y: 138, lado: 'der' },
  'Techo solar': { y: 178, lado: 'centro' },
  Techo: { y: 214, lado: 'centro' },
  'Puerta delantera izquierda': { y: 180, lado: 'izq' },
  'Puerta delantera derecha': { y: 180, lado: 'der' },
  'Puerta corredera izquierda': { y: 222, lado: 'izq' },
  'Puerta corredera derecha': { y: 222, lado: 'der' },
  'Puerta trasera izquierda': { y: 264, lado: 'izq' },
  'Puerta trasera derecha': { y: 264, lado: 'der' },
  'Panel lateral izquierdo': { y: 250, lado: 'izq' },
  'Panel lateral derecho': { y: 250, lado: 'der' },
  'Aleta trasera izquierda': { y: 300, lado: 'izq' },
  'Aleta trasera derecha': { y: 300, lado: 'der' },
  'Maletero alto': { y: 316, lado: 'centro' },
  Maletero: { y: 348, lado: 'centro' },
  'Parachoques posterior': { y: 400, lado: 'centro' },
}

// x del círculo (cx) y punto de anclaje en la carrocería (ax) según el lado.
const LADO_X: Record<Lado, { cx: number; ax: number }> = {
  izq: { cx: 30, ax: 66 },
  der: { cx: 210, ax: 174 },
  centro: { cx: 120, ax: 120 },
}

const LEYENDA: EstadoPieza[] = ['salvar', 'rsv', 'ptp', 'cambio']

// Esquema del coche (vista cenital, frente arriba) con un indicador por pieza
// dañada: color según estado (verde salvar, amarillo reserva, naranja a pintura,
// rojo cambio) y el nº de impactos. Se ve en el creador y en la ficha.
export function EsquemaCoche({ lineas }: { lineas: PresupuestoLinea[] }) {
  const porPanel = agregarPorPanel(lineas)
  if (porPanel.length === 0) return null

  const sinCoordenada = porPanel.filter((ag) => !PANELES[ag.panel])

  return (
    <div className="esquema-coche">
      <svg
        viewBox="0 0 240 430"
        width="100%"
        style={{ maxWidth: 340 }}
        role="img"
        aria-label="Esquema de daños del coche"
      >
        <defs>
          <linearGradient id="carroceria" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#c9ced6" />
            <stop offset="0.5" stopColor="#eef1f5" />
            <stop offset="1" stopColor="#b9bfc8" />
          </linearGradient>
          <linearGradient id="cristal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2b3444" />
            <stop offset="1" stopColor="#171d28" />
          </linearGradient>
        </defs>

        {/* Ruedas (asoman por los lados) */}
        <rect x="52" y="96" width="10" height="34" rx="4" fill="#15181f" />
        <rect x="178" y="96" width="10" height="34" rx="4" fill="#15181f" />
        <rect x="52" y="300" width="10" height="34" rx="4" fill="#15181f" />
        <rect x="178" y="300" width="10" height="34" rx="4" fill="#15181f" />

        {/* Carrocería */}
        <path
          d="M120 14
             C150 14 168 30 171 60
             L175 120 L177 300
             C177 342 168 378 150 398
             C141 408 131 414 120 414
             C109 414 99 408 90 398
             C72 378 63 342 63 300
             L65 120 L69 60
             C72 30 90 14 120 14 Z"
          fill="url(#carroceria)"
          stroke="rgba(0,0,0,0.35)"
          strokeWidth="1.5"
        />

        {/* Faros y pilotos */}
        <path d="M74 40 q10 -8 22 -6 l0 8 q-11 -1 -20 6 Z" fill="#e9eef6" opacity="0.9" />
        <path d="M166 40 q-10 -8 -22 -6 l0 8 q11 -1 20 6 Z" fill="#e9eef6" opacity="0.9" />
        <rect x="78" y="392" width="26" height="7" rx="3" fill="#c0392b" opacity="0.85" />
        <rect x="136" y="392" width="26" height="7" rx="3" fill="#c0392b" opacity="0.85" />

        {/* Parabrisas, techo, luneta */}
        <path d="M80 128 L160 128 L150 158 L90 158 Z" fill="url(#cristal)" />
        <rect x="86" y="162" width="68" height="86" rx="8" fill="#1c2430" />
        <path d="M90 252 L150 252 L160 286 L80 286 Z" fill="url(#cristal)" />

        {/* Espejos retrovisores */}
        <path d="M69 150 l-12 4 l2 8 l11 -3 Z" fill="url(#carroceria)" stroke="rgba(0,0,0,0.3)" />
        <path d="M171 150 l12 4 l-2 8 l-11 -3 Z" fill="url(#carroceria)" stroke="rgba(0,0,0,0.3)" />

        {/* Indicadores de daño por panel */}
        {porPanel.map((ag) => {
          const p = PANELES[ag.panel]
          if (!p) return null
          const { cx, ax } = LADO_X[p.lado]
          const color = ESTADO_PIEZA_COLOR[ag.estado]
          return (
            <g key={ag.panel}>
              <title>{`${ag.panel}: ${ESTADO_PIEZA_ETIQUETA[ag.estado]} · ${ag.impactos} impacto${ag.impactos === 1 ? '' : 's'}`}</title>
              {p.lado !== 'centro' && (
                <line x1={cx} y1={p.y} x2={ax} y2={p.y} stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
              )}
              <circle cx={cx} cy={p.y} r="15" fill={color} stroke="rgba(0,0,0,0.4)" strokeWidth="1.5" />
              <text
                x={cx}
                y={p.y + 5}
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                fill="#0b0b12"
              >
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
