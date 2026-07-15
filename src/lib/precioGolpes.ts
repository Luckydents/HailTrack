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

// El nivel sugerido a partir de criterios objetivos. El técnico puede cambiarlo
// a mano en el modal ("el tiempo manda"), esto solo propone. Cada golpe se
// itemiza por separado, así que el nivel se calcula golpe a golpe.
export function calcularNivelSugerido(args: {
  tamano: TamanoGolpe
  clavado: boolean
}): Nivel {
  let nivel = NIVEL_BASE[args.tamano]

  // N1 exige "no clavado": si está clavado, sube a N2.
  if (args.clavado && nivel === 1) nivel = 2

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
