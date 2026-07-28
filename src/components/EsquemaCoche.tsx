import type { PresupuestoLinea } from '../lib/tipos'
import {
  agregarPorPanel,
  ESTADO_PIEZA_COLOR,
  ESTADO_PIEZA_ETIQUETA,
  type EstadoPieza,
} from '../lib/estadoPieza'
import cocheModelo from '../assets/coche-modelo.png'

// Cada indicador: su posición (cx, cy) y, si va fuera del coche, el punto del
// coche al que apunta la línea (ax, ay). El coche (imagen) ocupa x 60..180,
// y 20..252 dentro del viewBox 0 0 240 288 (con calles arriba/abajo/laterales
// para los indicadores que van separados).
export interface Indicador {
  nombre: string
  cx: number
  cy: number
  ax?: number
  ay?: number
}

// Geometría compartida (la reutiliza también el PDF, ver exportarPresupuestoPdf).
export const ESQUEMA_VIEWBOX = { x: 0, y: -12, w: 240, h: 324 }
export const ESQUEMA_CAR = { x: 60, y: 20, w: 120, h: 232 }
export const ESQUEMA_GRIS = '#59616f'
export const ESQUEMA_RADIO = 13

const CX_IZQ = 26
const CX_DER = 214
const AX_IZQ = 64
const AX_DER = 176

export const DISPLAY: Indicador[] = [
  // Parachoques: fuera del coche (arriba/abajo), con línea al frente/cola.
  { nombre: 'Parachoques delantero', cx: 120, cy: 9, ax: 120, ay: 26 },
  { nombre: 'Parachoques trasero', cx: 120, cy: 286, ax: 120, ay: 252 },
  // Centro, justo encima y centrados sobre su pieza (sin línea).
  { nombre: 'Capó', cx: 120, cy: 52 },
  { nombre: 'Techo', cx: 120, cy: 172 },
  { nombre: 'Maletero alto', cx: 120, cy: 224 },
  { nombre: 'Maletero bajo', cx: 120, cy: 256 },
  // Laterales (incluye montantes): fuera del coche con línea a su zona.
  { nombre: 'Aleta delantera izquierda', cx: CX_IZQ, cy: 70, ax: AX_IZQ, ay: 70 },
  { nombre: 'Aleta delantera derecha', cx: CX_DER, cy: 70, ax: AX_DER, ay: 70 },
  // El montante (pilar) se señala directamente: línea diagonal a la esquina del
  // parabrisas donde está el pilar A.
  { nombre: 'Montante izquierdo', cx: CX_IZQ, cy: 100, ax: 74, ay: 92 },
  { nombre: 'Montante derecho', cx: CX_DER, cy: 100, ax: 166, ay: 92 },
  { nombre: 'Puerta delantera izquierda', cx: CX_IZQ, cy: 134, ax: AX_IZQ, ay: 134 },
  { nombre: 'Puerta delantera derecha', cx: CX_DER, cy: 134, ax: AX_DER, ay: 134 },
  { nombre: 'Puerta trasera izquierda', cx: CX_IZQ, cy: 170, ax: AX_IZQ, ay: 170 },
  { nombre: 'Puerta trasera derecha', cx: CX_DER, cy: 170, ax: AX_DER, ay: 170 },
  { nombre: 'Aleta trasera izquierda', cx: CX_IZQ, cy: 204, ax: AX_IZQ, ay: 204 },
  { nombre: 'Aleta trasera derecha', cx: CX_DER, cy: 204, ax: AX_DER, ay: 204 },
]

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

  const dano = new Map(porPanel.map((ag) => [ag.panel, ag]))
  const enDisplay = new Set(DISPLAY.map((d) => d.nombre))
  // Paneles dañados que no están en el esquema: chips debajo para no perderlos.
  const sinCoordenada = porPanel.filter((ag) => !enDisplay.has(ag.panel))

  return (
    <div className="esquema-coche">
      <svg
        viewBox={`${ESQUEMA_VIEWBOX.x} ${ESQUEMA_VIEWBOX.y} ${ESQUEMA_VIEWBOX.w} ${ESQUEMA_VIEWBOX.h}`}
        width="100%"
        style={{ maxWidth: 340 }}
        role="img"
        aria-label="Esquema de daños del coche"
      >
        <image
          href={cocheModelo}
          x={ESQUEMA_CAR.x}
          y={ESQUEMA_CAR.y}
          width={ESQUEMA_CAR.w}
          height={ESQUEMA_CAR.h}
          preserveAspectRatio="xMidYMid meet"
        />

        {DISPLAY.map((p) => {
          const ag = dano.get(p.nombre)
          const color = ag ? ESTADO_PIEZA_COLOR[ag.estado] : ESQUEMA_GRIS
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
              {p.ax != null && p.ay != null && (
                <line
                  className="esquema-linea"
                  x1={p.cx}
                  y1={p.cy}
                  x2={p.ax}
                  y2={p.ay}
                  strokeWidth="1"
                />
              )}
              <g className="pieza-indicador">
                <circle
                  cx={p.cx}
                  cy={p.cy}
                  r="13"
                  fill={color}
                  fillOpacity={ag ? 1 : 0.55}
                  stroke="rgba(0,0,0,0.45)"
                  strokeWidth="1.5"
                />
                <text
                  x={p.cx}
                  y={p.cy + 4}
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
