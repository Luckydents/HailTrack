import type { PresupuestoLinea } from '../lib/tipos'
import {
  agregarPorPanel,
  ESTADO_PIEZA_COLOR,
  ESTADO_PIEZA_ETIQUETA,
  type EstadoPieza,
} from '../lib/estadoPieza'
import cocheModelo from '../assets/coche-modelo.png'

type Lado = 'izq' | 'der' | 'centro'

// Paneles que se pintan sobre el coche (vista cenital, frente arriba). Todos
// salen siempre: en gris con 0 si no tienen daño. El coche (imagen) ocupa la
// banda central x 60..180; los laterales van en las calles a cada lado.
const DISPLAY: { nombre: string; y: number; lado: Lado }[] = [
  { nombre: 'Parachoques delantero', y: 14, lado: 'centro' },
  { nombre: 'Capó', y: 50, lado: 'centro' },
  { nombre: 'Aleta delantera izquierda', y: 56, lado: 'izq' },
  { nombre: 'Aleta delantera derecha', y: 56, lado: 'der' },
  { nombre: 'Montante izquierdo', y: 90, lado: 'izq' },
  { nombre: 'Montante derecho', y: 90, lado: 'der' },
  { nombre: 'Techo', y: 118, lado: 'centro' },
  { nombre: 'Puerta delantera izquierda', y: 124, lado: 'izq' },
  { nombre: 'Puerta delantera derecha', y: 124, lado: 'der' },
  { nombre: 'Puerta trasera izquierda', y: 165, lado: 'izq' },
  { nombre: 'Puerta trasera derecha', y: 165, lado: 'der' },
  { nombre: 'Maletero alto', y: 175, lado: 'centro' },
  { nombre: 'Aleta trasera izquierda', y: 205, lado: 'izq' },
  { nombre: 'Aleta trasera derecha', y: 205, lado: 'der' },
  { nombre: 'Maletero bajo', y: 205, lado: 'centro' },
  { nombre: 'Parachoques trasero', y: 236, lado: 'centro' },
]

const LADO_X: Record<Lado, { cx: number; ax: number }> = {
  izq: { cx: 28, ax: 66 },
  der: { cx: 212, ax: 174 },
  centro: { cx: 120, ax: 120 },
}

const GRIS = '#59616f'
const LEYENDA: EstadoPieza[] = ['salvar', 'rsv', 'ptp', 'cambio']

interface Props {
  lineas: PresupuestoLinea[]
  // Con permiso de edición: al pulsar una pieza, se abre su editor.
  onSeleccionarPanel?: (nombre: string) => void
}

// Esquema de daños sobre la imagen cenital del coche: un indicador por pieza
// (color según estado y nº de impactos; gris con 0 si no tiene daño). Si se pasa
// onSeleccionarPanel, las piezas son pulsables para editarlas.
export function EsquemaCoche({ lineas, onSeleccionarPanel }: Props) {
  const porPanel = agregarPorPanel(lineas)
  const editable = !!onSeleccionarPanel

  // Índice de daños por nombre de panel, para pintar el estado y los impactos.
  const dano = new Map(porPanel.map((ag) => [ag.panel, ag]))
  const enDisplay = new Set(DISPLAY.map((d) => d.nombre))
  // Paneles dañados que no están en el esquema (montante, corredera, tapa...):
  // se listan como chips debajo para no perder información.
  const sinCoordenada = porPanel.filter((ag) => !enDisplay.has(ag.panel))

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

        {DISPLAY.map((p) => {
          const { cx, ax } = LADO_X[p.lado]
          const ag = dano.get(p.nombre)
          const color = ag ? ESTADO_PIEZA_COLOR[ag.estado] : GRIS
          const numero = ag ? ag.impactos : 0
          const titulo = ag
            ? `${p.nombre}: ${ESTADO_PIEZA_ETIQUETA[ag.estado]} · ${ag.impactos} impacto${ag.impactos === 1 ? '' : 's'}`
            : `${p.nombre}: sin daño`
          return (
            <g
              key={p.nombre}
              onClick={editable ? () => onSeleccionarPanel!(p.nombre) : undefined}
              style={editable ? { cursor: 'pointer' } : undefined}
            >
              <title>{editable ? `${titulo} · pulsa para editar` : titulo}</title>
              {p.lado !== 'centro' && (
                <line x1={cx} y1={p.y} x2={ax} y2={p.y} stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
              )}
              <g className="pieza-indicador">
                <circle
                  cx={cx}
                  cy={p.y}
                  r="13"
                  fill={color}
                  fillOpacity={ag ? 1 : 0.55}
                  stroke="rgba(0,0,0,0.45)"
                  strokeWidth="1.5"
                />
                <text
                  x={cx}
                  y={p.y + 4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill={ag ? '#0b0b12' : 'rgba(255,255,255,0.85)'}
                >
                  {numero}
                </text>
              </g>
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
