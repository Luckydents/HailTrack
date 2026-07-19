// Bases de datos de referencia para los datos del vehículo (marcas, modelos,
// colores y países de matrícula). Se usan como sugerencias (datalist) tanto al
// crear presupuestos como en las fichas de reparación: el campo sigue siendo
// libre, así que se puede escribir cualquier valor que no esté en la lista.

export const COLORES: string[] = [
  'Blanco',
  'Negro',
  'Gris',
  'Gris antracita',
  'Plata',
  'Azul',
  'Azul marino',
  'Azul cielo',
  'Rojo',
  'Granate',
  'Verde',
  'Verde oscuro',
  'Amarillo',
  'Naranja',
  'Marrón',
  'Beige',
  'Dorado',
  'Bronce',
  'Cobre',
  'Morado',
  'Rosa',
  'Champán',
  'Turquesa',
  'Burdeos',
]

// Marcas de coche más habituales.
export const MARCAS: string[] = [
  'Abarth', 'Alfa Romeo', 'Aston Martin', 'Audi', 'Bentley', 'BMW', 'Citroën',
  'Cupra', 'Dacia', 'DS', 'Ferrari', 'Fiat', 'Ford', 'Honda', 'Hyundai',
  'Infiniti', 'Jaguar', 'Jeep', 'Kia', 'Lamborghini', 'Lancia', 'Land Rover',
  'Lexus', 'Maserati', 'Mazda', 'Mercedes-Benz', 'MG', 'Mini', 'Mitsubishi',
  'Nissan', 'Opel', 'Peugeot', 'Polestar', 'Porsche', 'Renault', 'Seat',
  'Škoda', 'Smart', 'SsangYong', 'Subaru', 'Suzuki', 'Tesla', 'Toyota',
  'Volkswagen', 'Volvo', 'BYD', 'Chevrolet', 'Chrysler', 'Dodge', 'Genesis',
]

// Modelos habituales por marca (no exhaustivo; el campo admite texto libre).
export const MODELOS_POR_MARCA: Record<string, string[]> = {
  Audi: ['A1', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'Q2', 'Q3', 'Q4 e-tron', 'Q5', 'Q7', 'Q8', 'TT', 'e-tron', 'RS3', 'RS6'],
  BMW: ['Serie 1', 'Serie 2', 'Serie 3', 'Serie 4', 'Serie 5', 'Serie 6', 'Serie 7', 'Serie 8', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'i3', 'i4', 'iX', 'Z4', 'M3', 'M4'],
  'Mercedes-Benz': ['Clase A', 'Clase B', 'Clase C', 'Clase E', 'Clase S', 'CLA', 'CLS', 'GLA', 'GLB', 'GLC', 'GLE', 'GLS', 'Clase G', 'EQA', 'EQB', 'EQC', 'EQE', 'EQS'],
  Volkswagen: ['Polo', 'Golf', 'Passat', 'Arteon', 'T-Cross', 'T-Roc', 'Tiguan', 'Touareg', 'Touran', 'Sharan', 'ID.3', 'ID.4', 'ID.5', 'ID.7', 'Up', 'Caddy'],
  Seat: ['Ibiza', 'León', 'Arona', 'Ateca', 'Tarraco', 'Alhambra', 'Mii'],
  Cupra: ['Formentor', 'León', 'Ateca', 'Born', 'Tavascan', 'Terramar'],
  Renault: ['Clio', 'Captur', 'Mégane', 'Arkana', 'Austral', 'Kadjar', 'Koleos', 'Scénic', 'Espace', 'Twingo', 'Zoe', 'Kangoo'],
  Peugeot: ['108', '208', '2008', '308', '3008', '408', '508', '5008', 'Rifter', 'e-208', 'e-2008'],
  Citroën: ['C1', 'C3', 'C3 Aircross', 'C4', 'C4 X', 'C5 Aircross', 'C5 X', 'Berlingo', 'ë-C4'],
  Ford: ['Fiesta', 'Focus', 'Puma', 'Kuga', 'Mondeo', 'EcoSport', 'Explorer', 'Mustang', 'Mustang Mach-E', 'Ranger', 'Transit'],
  Toyota: ['Aygo', 'Yaris', 'Yaris Cross', 'Corolla', 'C-HR', 'RAV4', 'Camry', 'Prius', 'Land Cruiser', 'Highlander', 'bZ4X'],
  Kia: ['Picanto', 'Rio', 'Ceed', 'XCeed', 'Stonic', 'Sportage', 'Sorento', 'Niro', 'EV6', 'EV9', 'Soul'],
  Hyundai: ['i10', 'i20', 'i30', 'Bayon', 'Kona', 'Tucson', 'Santa Fe', 'Ioniq 5', 'Ioniq 6'],
  Nissan: ['Micra', 'Juke', 'Qashqai', 'X-Trail', 'Leaf', 'Ariya', 'Townstar'],
  Opel: ['Corsa', 'Astra', 'Mokka', 'Crossland', 'Grandland', 'Insignia', 'Combo'],
  Fiat: ['500', '500X', '500L', 'Panda', 'Tipo', '600', 'Doblò'],
  Mazda: ['Mazda2', 'Mazda3', 'Mazda6', 'CX-3', 'CX-30', 'CX-5', 'CX-60', 'MX-30', 'MX-5'],
  Volvo: ['XC40', 'XC60', 'XC90', 'S60', 'S90', 'V60', 'V90', 'C40', 'EX30', 'EX90'],
  Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X'],
  Dacia: ['Sandero', 'Duster', 'Jogger', 'Spring', 'Logan'],
  Skoda: ['Fabia', 'Scala', 'Octavia', 'Superb', 'Kamiq', 'Karoq', 'Kodiaq', 'Enyaq'],
  'Škoda': ['Fabia', 'Scala', 'Octavia', 'Superb', 'Kamiq', 'Karoq', 'Kodiaq', 'Enyaq'],
}

// Países (con su código de matrícula) más habituales en Europa.
export const PAISES: { nombre: string; codigo: string }[] = [
  { nombre: 'España', codigo: 'E' },
  { nombre: 'Andorra', codigo: 'AND' },
  { nombre: 'Francia', codigo: 'F' },
  { nombre: 'Portugal', codigo: 'P' },
  { nombre: 'Alemania', codigo: 'D' },
  { nombre: 'Italia', codigo: 'I' },
  { nombre: 'Reino Unido', codigo: 'GB' },
  { nombre: 'Suiza', codigo: 'CH' },
  { nombre: 'Bélgica', codigo: 'B' },
  { nombre: 'Países Bajos', codigo: 'NL' },
  { nombre: 'Luxemburgo', codigo: 'L' },
  { nombre: 'Austria', codigo: 'A' },
  { nombre: 'Irlanda', codigo: 'IRL' },
  { nombre: 'Dinamarca', codigo: 'DK' },
  { nombre: 'Suecia', codigo: 'S' },
  { nombre: 'Noruega', codigo: 'N' },
  { nombre: 'Finlandia', codigo: 'FIN' },
  { nombre: 'Polonia', codigo: 'PL' },
  { nombre: 'Chequia', codigo: 'CZ' },
  { nombre: 'Eslovaquia', codigo: 'SK' },
  { nombre: 'Hungría', codigo: 'H' },
  { nombre: 'Rumanía', codigo: 'RO' },
  { nombre: 'Bulgaria', codigo: 'BG' },
  { nombre: 'Grecia', codigo: 'GR' },
  { nombre: 'Croacia', codigo: 'HR' },
  { nombre: 'Eslovenia', codigo: 'SLO' },
  { nombre: 'Lituania', codigo: 'LT' },
  { nombre: 'Letonia', codigo: 'LV' },
  { nombre: 'Estonia', codigo: 'EST' },
  { nombre: 'Marruecos', codigo: 'MA' },
]

// Modelos sugeridos para una marca (tolerante a mayúsculas/acentos aproximados).
export function modelosDeMarca(marca: string | null | undefined): string[] {
  if (!marca) return []
  const m = marca.trim()
  if (MODELOS_POR_MARCA[m]) return MODELOS_POR_MARCA[m]
  const clave = Object.keys(MODELOS_POR_MARCA).find(
    (k) => k.toLowerCase() === m.toLowerCase()
  )
  return clave ? MODELOS_POR_MARCA[clave] : []
}
