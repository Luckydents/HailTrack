// Matriz de precios para presupuestos PDR (HAILTRACK-GO-LIVE.md, sección 3).
// La tabla del documento está calculada a 80€/h; aquí se guarda como HORAS
// por panel (precio_tabla / 80), así una sola matriz sirve para cualquier
// tarifa_hora: precio = horas × tarifa_hora_del_usuario.

export type Tamano = 'S' | 'M' | 'L' | 'XL'

export interface FilaMatriz {
  tamano: Tamano
  cantidad: number
  horas: number
}

export interface GolpesPanel {
  s: number
  m: number
  l: number
  xl: number
}

export interface Factores {
  aluminum: boolean
  pushToPaint: boolean
  pegamento: boolean
}

export interface FactoresValor {
  aluminum: number
  pushToPaint: number
  pegamento: number
}

// Interpola linealmente entre los dos puntos de la matriz más cercanos a
// `cantidad` (extrapola con la pendiente del primer/último tramo fuera del
// rango 1-500 de la tabla original).
export function horasPorPanel(matriz: FilaMatriz[], tamano: Tamano, cantidad: number): number {
  if (cantidad <= 0) return 0

  const filas = matriz.filter((f) => f.tamano === tamano).sort((a, b) => a.cantidad - b.cantidad)
  if (filas.length === 0) return 0

  const exacta = filas.find((f) => f.cantidad === cantidad)
  if (exacta) return exacta.horas

  const primera = filas[0]
  const ultima = filas[filas.length - 1]

  if (cantidad < primera.cantidad) {
    return (cantidad / primera.cantidad) * primera.horas
  }

  if (cantidad > ultima.cantidad) {
    const penultima = filas[filas.length - 2] ?? primera
    const pendiente = (ultima.horas - penultima.horas) / (ultima.cantidad - penultima.cantidad)
    return ultima.horas + pendiente * (cantidad - ultima.cantidad)
  }

  const siguienteIdx = filas.findIndex((f) => f.cantidad > cantidad)
  const anterior = filas[siguienteIdx - 1]
  const siguiente = filas[siguienteIdx]
  const proporcion = (cantidad - anterior.cantidad) / (siguiente.cantidad - anterior.cantidad)
  return anterior.horas + proporcion * (siguiente.horas - anterior.horas)
}

// Suma las horas de los 4 tamaños de un panel, las convierte a precio con la
// tarifa del usuario, y aplica los multiplicadores marcados (se multiplican
// entre sí si hay más de uno activo).
export function calcularSubtotalPanel(
  matriz: FilaMatriz[],
  golpes: GolpesPanel,
  factores: Factores,
  factoresValor: FactoresValor,
  tarifaHora: number
): number {
  const horas =
    horasPorPanel(matriz, 'S', golpes.s) +
    horasPorPanel(matriz, 'M', golpes.m) +
    horasPorPanel(matriz, 'L', golpes.l) +
    horasPorPanel(matriz, 'XL', golpes.xl)

  let precio = horas * tarifaHora
  if (factores.aluminum) precio *= factoresValor.aluminum
  if (factores.pushToPaint) precio *= factoresValor.pushToPaint
  if (factores.pegamento) precio *= factoresValor.pegamento

  return precio
}
