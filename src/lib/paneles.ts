export interface GrupoPaneles {
  vista: string
  paneles: string[]
}

// "Tapa de combustible o carga" aparece en ambos laterales a propósito: según
// el modelo de coche puede estar a un lado o al otro, y el usuario elige cuál.
export const GRUPOS_PANELES: GrupoPaneles[] = [
  {
    vista: 'Vista superior',
    paneles: [
      'Parachoques delantero',
      'Capó',
      'Techo',
      'Techo solar',
      'Maletero alto',
      'Maletero bajo',
      'Parachoques trasero',
    ],
  },
  {
    vista: 'Lateral izquierdo',
    paneles: [
      'Aleta delantera izquierda',
      'Puerta delantera izquierda',
      'Puerta trasera izquierda',
      'Aleta trasera izquierda',
      'Montante izquierdo',
      'Puerta corredera izquierda',
      'Panel lateral izquierdo',
      'Tapa de combustible o carga',
    ],
  },
  {
    vista: 'Lateral derecho',
    paneles: [
      'Aleta delantera derecha',
      'Puerta delantera derecha',
      'Puerta trasera derecha',
      'Aleta trasera derecha',
      'Montante derecho',
      'Puerta corredera derecha',
      'Panel lateral derecho',
      'Tapa de combustible o carga',
    ],
  },
]

export const PANELES = GRUPOS_PANELES.flatMap((g) => g.paneles)

export interface PanelConId {
  id: string
  nombre: string
  vista: string
}

// "Tapa de combustible o carga" se repite en los 2 laterales (mismo nombre),
// así que se identifica con vista+nombre en vez de solo el nombre.
export const PANELES_CON_ID: PanelConId[] = GRUPOS_PANELES.flatMap((g) =>
  g.paneles.map((nombre) => ({ id: `${g.vista}::${nombre}`, nombre, vista: g.vista }))
)
