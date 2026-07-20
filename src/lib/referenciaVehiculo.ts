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

// Modelos habituales por marca (amplio; el campo admite texto libre).
export const MODELOS_POR_MARCA: Record<string, string[]> = {
  Abarth: ['500', '595', '695', '124 Spider', '600e'],
  'Alfa Romeo': ['Giulietta', 'Giulia', 'Stelvio', 'Tonale', 'MiTo', 'Junior', '4C'],
  'Aston Martin': ['Vantage', 'DB11', 'DB12', 'DBS', 'DBX'],
  Audi: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'Q2', 'Q3', 'Q4 e-tron', 'Q5', 'Q6 e-tron', 'Q7', 'Q8', 'TT', 'R8', 'e-tron', 'e-tron GT', 'A4 Allroad', 'A6 Allroad', 'RS3', 'RS4', 'RS5', 'RS6', 'RS7', 'S3', 'S4', 'SQ5'],
  Bentley: ['Continental GT', 'Flying Spur', 'Bentayga'],
  BMW: ['Serie 1', 'Serie 2', 'Serie 2 Active Tourer', 'Serie 3', 'Serie 4', 'Serie 5', 'Serie 6', 'Serie 7', 'Serie 8', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'i3', 'i4', 'i5', 'i7', 'iX', 'iX1', 'iX2', 'iX3', 'Z4', 'M2', 'M3', 'M4', 'M5', 'X3 M', 'X5 M'],
  BYD: ['Atto 3', 'Dolphin', 'Seal', 'Seal U', 'Han', 'Tang'],
  Chevrolet: ['Spark', 'Aveo', 'Cruze', 'Camaro', 'Corvette', 'Captiva', 'Orlando'],
  Chrysler: ['300C', 'Voyager', 'PT Cruiser'],
  Citroën: ['C1', 'C2', 'C3', 'C3 Aircross', 'C4', 'C4 X', 'C4 Cactus', 'C5', 'C5 Aircross', 'C5 X', 'C6', 'C8', 'Berlingo', 'SpaceTourer', 'Xsara', 'Xsara Picasso', 'C3 Picasso', 'C4 Picasso', 'Grand C4 Picasso', 'ë-C4', 'ë-C3', 'Saxo', 'DS3', 'DS4', 'DS5'],
  Cupra: ['Formentor', 'León', 'Ateca', 'Born', 'Tavascan', 'Terramar'],
  Dacia: ['Sandero', 'Sandero Stepway', 'Duster', 'Jogger', 'Spring', 'Logan', 'Lodgy', 'Dokker'],
  Dodge: ['Charger', 'Challenger', 'Durango', 'RAM'],
  DS: ['DS3', 'DS4', 'DS7', 'DS9'],
  Ferrari: ['Roma', '296', 'SF90', 'F8', '812', 'Purosangue'],
  Fiat: ['500', '500e', '500X', '500L', 'Panda', 'Punto', 'Grande Punto', 'Tipo', 'Bravo', 'Croma', '600', 'Doblò', 'Qubo', 'Multipla', 'Freemont', 'Sedici'],
  Ford: ['Ka', 'Ka+', 'Fiesta', 'Focus', 'Puma', 'Kuga', 'EcoSport', 'Escort', 'Mondeo', 'Fusion', 'C-Max', 'S-Max', 'Galaxy', 'Edge', 'Explorer', 'Mustang', 'Mustang Mach-E', 'Ranger', 'Transit', 'Transit Custom', 'Tourneo', 'B-Max', 'Ka Street'],
  Genesis: ['G70', 'G80', 'GV60', 'GV70', 'GV80'],
  Honda: ['Jazz', 'Civic', 'Accord', 'HR-V', 'CR-V', 'ZR-V', 'e:Ny1', 'Honda e', 'City'],
  Hyundai: ['i10', 'i20', 'i30', 'i40', 'Bayon', 'Kona', 'Tucson', 'Santa Fe', 'Ioniq', 'Ioniq 5', 'Ioniq 6', 'Nexo', 'ix20', 'ix35', 'Getz', 'Accent'],
  Infiniti: ['Q30', 'Q50', 'QX30', 'QX50', 'QX70'],
  Jaguar: ['XE', 'XF', 'XJ', 'E-Pace', 'F-Pace', 'I-Pace', 'F-Type'],
  Jeep: ['Renegade', 'Compass', 'Avenger', 'Cherokee', 'Grand Cherokee', 'Wrangler', 'Gladiator'],
  Kia: ['Picanto', 'Rio', 'Ceed', 'ProCeed', 'XCeed', 'Stonic', 'Stinger', 'Venga', 'Soul', 'Niro', 'Sportage', 'Sorento', 'Carens', 'EV3', 'EV6', 'EV9', 'Optima', 'cee\'d'],
  Lamborghini: ['Huracán', 'Revuelto', 'Urus'],
  Lancia: ['Ypsilon', 'Delta', 'Musa'],
  'Land Rover': ['Defender', 'Discovery', 'Discovery Sport', 'Range Rover', 'Range Rover Sport', 'Range Rover Evoque', 'Range Rover Velar', 'Freelander'],
  Lexus: ['CT', 'IS', 'ES', 'LS', 'UX', 'NX', 'RX', 'RZ', 'LC', 'LBX'],
  Maserati: ['Ghibli', 'Quattroporte', 'Levante', 'Grecale', 'MC20', 'GranTurismo'],
  Mazda: ['Mazda2', 'Mazda3', 'Mazda5', 'Mazda6', 'CX-3', 'CX-30', 'CX-5', 'CX-60', 'CX-80', 'MX-30', 'MX-5', 'RX-8'],
  'Mercedes-Benz': ['Clase A', 'Clase B', 'Clase C', 'Clase E', 'Clase S', 'CLA', 'CLS', 'GLA', 'GLB', 'GLC', 'GLE', 'GLS', 'Clase G', 'Clase V', 'GLK', 'ML', 'SL', 'SLK', 'SLC', 'AMG GT', 'EQA', 'EQB', 'EQC', 'EQE', 'EQS', 'EQV', 'Citan', 'Vito'],
  MG: ['MG3', 'MG4', 'MG5', 'ZS', 'HS', 'Marvel R', 'Cyberster'],
  Mini: ['Cooper', 'One', 'Clubman', 'Countryman', 'Cabrio', 'Paceman', 'Aceman', 'Electric'],
  Mitsubishi: ['Space Star', 'ASX', 'Eclipse Cross', 'Outlander', 'L200', 'Colt', 'Lancer', 'Montero'],
  Nissan: ['Micra', 'Note', 'Pulsar', 'Juke', 'Qashqai', 'X-Trail', 'Murano', 'Leaf', 'Ariya', 'Townstar', 'Navara', 'Primera', 'Almera', '370Z', 'GT-R'],
  Opel: ['Corsa', 'Adam', 'Astra', 'Karl', 'Meriva', 'Zafira', 'Mokka', 'Crossland', 'Grandland', 'Insignia', 'Combo', 'Vivaro', 'Antara', 'Agila'],
  Peugeot: ['107', '108', '206', '207', '208', '2008', '306', '307', '308', '3008', '406', '407', '408', '508', '5008', '607', '807', '1007', 'Rifter', 'Partner', 'RCZ', 'e-208', 'e-2008', 'e-308'],
  Polestar: ['Polestar 2', 'Polestar 3', 'Polestar 4'],
  Porsche: ['911', '718 Boxster', '718 Cayman', 'Panamera', 'Macan', 'Cayenne', 'Taycan'],
  Renault: ['Twingo', 'Clio', 'Captur', 'Zoe', 'Mégane', 'Mégane E-Tech', 'Arkana', 'Austral', 'Kadjar', 'Koleos', 'Scénic', 'Grand Scénic', 'Espace', 'Kangoo', 'Trafic', 'Laguna', 'Talisman', 'Fluence', 'Modus', '5', '4'],
  Seat: ['Ibiza', 'León', 'Arona', 'Ateca', 'Tarraco', 'Alhambra', 'Mii', 'Toledo', 'Altea', 'Exeo', 'Córdoba'],
  Skoda: ['Citigo', 'Fabia', 'Rapid', 'Scala', 'Octavia', 'Superb', 'Kamiq', 'Karoq', 'Kodiaq', 'Yeti', 'Roomster', 'Enyaq', 'Elroq'],
  'Škoda': ['Citigo', 'Fabia', 'Rapid', 'Scala', 'Octavia', 'Superb', 'Kamiq', 'Karoq', 'Kodiaq', 'Yeti', 'Roomster', 'Enyaq', 'Elroq'],
  Smart: ['ForTwo', 'ForFour', '#1', '#3'],
  SsangYong: ['Tivoli', 'Korando', 'Rexton', 'Musso', 'Torres'],
  Subaru: ['Impreza', 'XV', 'Forester', 'Outback', 'Legacy', 'Levorg', 'BRZ', 'Solterra'],
  Suzuki: ['Ignis', 'Swift', 'Baleno', 'Vitara', 'S-Cross', 'Jimny', 'Across', 'Swace', 'Celerio', 'SX4'],
  Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X', 'Cybertruck'],
  Toyota: ['Aygo', 'Aygo X', 'Yaris', 'Yaris Cross', 'Corolla', 'Corolla Cross', 'C-HR', 'RAV4', 'Camry', 'Prius', 'Auris', 'Avensis', 'Verso', 'Land Cruiser', 'Highlander', 'bZ4X', 'GR86', 'Supra', 'Hilux', 'Proace'],
  Volkswagen: ['Up', 'Polo', 'Golf', 'Golf Sportsvan', 'Jetta', 'Passat', 'Arteon', 'CC', 'Scirocco', 'Beetle', 'T-Cross', 'T-Roc', 'Taigo', 'Tiguan', 'Tiguan Allspace', 'Touareg', 'Touran', 'Sharan', 'ID.3', 'ID.4', 'ID.5', 'ID.7', 'ID.Buzz', 'Caddy', 'Transporter', 'Amarok'],
  Volvo: ['V40', 'V50', 'V60', 'V70', 'V90', 'S40', 'S60', 'S80', 'S90', 'XC40', 'XC60', 'XC70', 'XC90', 'C30', 'C40', 'EX30', 'EX40', 'EX90', 'EC40'],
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
