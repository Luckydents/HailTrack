// Motor de precios para presupuestos de "Golpes y colisiones" (niveles 1-4).
// Reglas y precios: docs/superpowers/specs/2026-07-15-presupuesto-golpes-colisiones-design.md
// y el documento "2. Tarifas.docx". Funciones puras, sin React ni base de datos.

export type TamanoGolpe = 'pequeno' | 'mediano' | 'grande' | 'muy_grande'
export type Acceso = 'buen_acceso' | 'panelado_interior' | 'complejo'
export type Nivel = 1 | 2 | 3 | 4

const NIVEL_BASE: Record<TamanoGolpe, Nivel> = {
  pequeno: 1,
  mediano: 2,
  grande: 3,
  muy_grande: 4,
}

// Intensidad del golpe: reemplaza al antiguo "clavado" e integra la dificultad
// extraordinaria. Aporta porcentaje (extra técnico) y decide el salto de nivel.
export type Intensidad = 'leve' | 'normal' | 'clavado' | 'dificultad_extraordinaria'

export function porcentajeIntensidad(i: Intensidad): number {
  if (i === 'clavado') return 15
  if (i === 'dificultad_extraordinaria') return 20
  return 0
}

export function etiquetaIntensidad(i: string | null): string {
  switch (i) {
    case 'leve':
      return 'Leve'
    case 'normal':
      return 'Normal'
    case 'clavado':
      return 'Clavado'
    case 'dificultad_extraordinaria':
      return 'Dificultad extraordinaria'
    default:
      return ''
  }
}

// El nivel sugerido a partir de criterios objetivos. El técnico puede cambiarlo
// a mano en el modal ("el tiempo manda"), esto solo propone. Cada golpe se
// itemiza por separado, así que el nivel se calcula golpe a golpe.
export function calcularNivelSugerido(args: {
  tamano: TamanoGolpe
  intensidad: Intensidad
}): Nivel {
  let nivel = NIVEL_BASE[args.tamano]

  // N1 exige "no clavado": clavado (o más) sube a N2.
  const clavadoOMas =
    args.intensidad === 'clavado' || args.intensidad === 'dificultad_extraordinaria'
  if (clavadoOMas && nivel === 1) nivel = 2

  return nivel
}

export function precioNivel(args: {
  nivel: Nivel
  acceso: Acceso
  horasAdicionales: number
}): number {
  switch (args.nivel) {
    case 1:
      return 150
    case 2:
      return args.acceso === 'buen_acceso' ? 250 : 300
    case 3:
      return 450
    case 4:
      return 550 + 100 * Math.max(0, args.horasAdicionales)
  }
}

// ============================================================ Extras técnicos
// (documento "Extras técnicos.docx"). Acumulables: se suman los porcentajes de
// los marcados y se aplican sobre el precio base del golpe.

export type LineaNervio = 'ninguno' | 'leve' | 'medio' | 'grave'

export interface ExtrasGolpe {
  aluminio: boolean
  lineaNervio: LineaNervio
  gprOnly: boolean
  soloVarilla: boolean
  estirado: boolean
  accesoTecnico: boolean
}

export function extrasVacios(): ExtrasGolpe {
  return {
    aluminio: false,
    lineaNervio: 'ninguno',
    gprOnly: false,
    soloVarilla: false,
    estirado: false,
    accesoTecnico: false,
  }
}

// Suma de los porcentajes de los extras marcados. precio = base * (1 + %/100).
export function porcentajeExtras(e: ExtrasGolpe): number {
  let p = 0
  if (e.aluminio) p += 25
  if (e.lineaNervio === 'leve') p += 5
  else if (e.lineaNervio === 'medio') p += 10
  else if (e.lineaNervio === 'grave') p += 15
  if (e.gprOnly) p += 20
  if (e.soloVarilla) p += 20
  if (e.estirado) p += 20
  if (e.accesoTecnico) p += 5
  return p
}

// =============================================================== Descuentos
// (documento "Extras técnicos.docx"). Se aplican SIEMPRE después de los extras.
// Compra-venta y referidos son excluyentes entre sí (se elige uno u otro).

export type DescuentoTipo = 'ninguno' | 'compra_venta' | 'referidos'

export function porcentajeDescuentoNombrado(tipo: DescuentoTipo): number {
  if (tipo === 'compra_venta') return 20
  if (tipo === 'referidos') return 5
  return 0
}
