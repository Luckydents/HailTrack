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

function subir(nivel: Nivel): Nivel {
  return Math.min(4, nivel + 1) as Nivel
}

// El nivel sugerido a partir de criterios objetivos. El técnico puede cambiarlo
// a mano en el modal ("el tiempo manda"), esto solo propone.
export function calcularNivelSugerido(args: {
  tamano: TamanoGolpe
  clavado: boolean
  numGolpes: number
}): Nivel {
  let nivel = NIVEL_BASE[args.tamano]

  // N1 exige "no clavado": si está clavado, sube a N2.
  if (args.clavado && nivel === 1) nivel = 2

  // Varios golpes en la misma pieza suman tiempo y elevan el nivel. N1 admite
  // hasta 3 golpes sencillos; a partir de 4 sube un nivel.
  if (args.numGolpes > 3) nivel = subir(nivel)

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
