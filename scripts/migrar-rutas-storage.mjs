// Migración de un solo uso: pasa las rutas del bucket "documentos" a
// "<usuarioId>/<ruta vieja>", para que la política de Storage (Tarea 4) pueda
// autorizar solo por prefijo de carpeta sin consultar ninguna tabla.
//
// Orden por objeto físico, y es sagrado: copiar -> verificar que la copia
// existe -> actualizar TODAS las filas que apuntan a esa ruta -> borrar el
// original. Si algo falla a mitad, el original sigue existiendo y las filas
// que aún no se actualizaron siguen apuntando a él: la app no se entera de
// que la migración se interrumpió.
//
// Ronda de corrección 1: una ruta física puede estar referenciada por más de
// una fila (o incluso por más de una tabla). Por eso el script ya no procesa
// fila a fila: primero recolecta TODAS las referencias de las catorce
// columnas y las agrupa por ruta, para mover cada objeto una única vez y
// actualizar después cada fila que lo señalaba. Así, si dos filas comparten
// ruta, la segunda nunca se encuentra con un `copy()` fallido sobre un
// original que la primera ya borró.
//
// Este script corre suelto con Node (no pasa por el bundle de Vite), así que
// no puede importar src/lib/storage.ts: la comprobación de uuid se
// reimplementa aquí, igual que la hace ese fichero.
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY')
const db = createClient(url, key)
const BUCKET = 'documentos'

// Tabla, columna, cómo llegar al id del dueño de esa fila, y qué columnas
// extra hay que pedir en el `select` para poder calcularlo.
//
// Ronda de corrección 3: `colsDueno` se declara aquí, a mano, tabla por tabla
// -contra las migraciones reales, no deducido de si `dueno` es o no una
// función-. Antes se inferían las columnas del `select` con un ternario
// (`dueno ? 'id, creado_por, col' : 'id, col'`), y ese ternario asumía que
// TODA tabla con `dueno` resuelto en la propia fila usa `creado_por` — falso
// para `profiles`, donde el dueño es el propio `id` y la tabla NO tiene
// columna `creado_por` (confirmado en producción: la migración falló con
// `column profiles.creado_por does not exist`). Declarándolo explícito por
// entrada, un futuro caso distinto no puede volver a colarse en silencio:
// si hace falta una columna nueva, hay que añadirla aquí a propósito.
// `dueno: null` significa "no está en la propia fila": se resuelve aparte,
// en duenoDeFila, siguiendo la relación (adjuntos -> vehículo,
// presupuesto_lineas -> presupuesto).
const COLUMNAS = [
  { tabla: 'profiles', col: 'logo_url', dueno: (f) => f.id, colsDueno: [] },
  { tabla: 'vehiculos', col: 'foto_frontal_url', dueno: (f) => f.creado_por, colsDueno: ['creado_por'] },
  { tabla: 'vehiculos', col: 'foto_trasera_url', dueno: (f) => f.creado_por, colsDueno: ['creado_por'] },
  { tabla: 'vehiculos', col: 'foto_bastidor_url', dueno: (f) => f.creado_por, colsDueno: ['creado_por'] },
  { tabla: 'reparaciones', col: 'foto_frontal_url', dueno: (f) => f.creado_por, colsDueno: ['creado_por'] },
  { tabla: 'reparaciones', col: 'foto_trasera_url', dueno: (f) => f.creado_por, colsDueno: ['creado_por'] },
  { tabla: 'reparaciones', col: 'foto_bastidor_url', dueno: (f) => f.creado_por, colsDueno: ['creado_por'] },
  { tabla: 'reparaciones', col: 'presupuesto_url', dueno: (f) => f.creado_por, colsDueno: ['creado_por'] },
  { tabla: 'presupuestos', col: 'pdf_origen_url', dueno: (f) => f.creado_por, colsDueno: ['creado_por'] },
  { tabla: 'presupuestos', col: 'pdf_path', dueno: (f) => f.creado_por, colsDueno: ['creado_por'] },
  { tabla: 'adjuntos', col: 'archivo_url', dueno: null, colsDueno: ['vehiculo_id'] }, // se resuelve por el vehículo
  { tabla: 'presupuesto_lineas', col: 'foto1_url', dueno: null, colsDueno: ['presupuesto_id'] }, // se resuelve por el presupuesto
  { tabla: 'presupuesto_lineas', col: 'foto2_url', dueno: null, colsDueno: ['presupuesto_id'] },
  { tabla: 'presupuesto_lineas', col: 'video_url', dueno: null, colsDueno: ['presupuesto_id'] },
]

// Toda ruta ya migrada empieza por un uuid (el id del dueño). Si el primer
// segmento ya es un uuid, la ruta viene del código nuevo (o de una pasada
// anterior de este mismo script) y hay que dejarla intacta.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const yaMigrada = (ruta) => UUID_RE.test(ruta.split('/')[0])

// `adjuntos` y `presupuesto_lineas` no tienen columna `creado_por` propia:
// el dueño se deduce de la fila padre (vehículo / presupuesto).
async function duenoDeFila(tabla, fila) {
  if (tabla === 'adjuntos') {
    // Un adjunto sin vehiculo_id (p. ej. colgado solo de reparacion_id o de
    // presupuesto_id) no tiene forma de deducir dueño aquí: se deja como
    // "sin dueño" más abajo en vez de adivinar.
    if (!fila.vehiculo_id) return null
    const { data } = await db.from('vehiculos').select('creado_por').eq('id', fila.vehiculo_id).maybeSingle()
    return data?.creado_por ?? null
  }
  if (tabla === 'presupuesto_lineas') {
    if (!fila.presupuesto_id) return null
    const { data } = await db.from('presupuestos').select('creado_por').eq('id', fila.presupuesto_id).maybeSingle()
    return data?.creado_por ?? null
  }
  return null
}

// Un error de Storage trae `status` (número HTTP) y a veces `statusCode`
// (string: puede ser el código HTTP como texto, o un código propio del
// backend tipo "Duplicate"). 409 es la señal de "ya existe" y es estructural
// -no depende de en qué idioma o formato venga el mensaje-, así que es la
// comprobación principal. El texto del mensaje queda solo como respaldo, por
// si alguna versión del backend no rellena status/statusCode en el cliente.
function esErrorDeYaExiste(error) {
  if (!error) return false
  if (error.status === 409 || error.statusCode === '409' || error.statusCode === 409) return true
  return String(error.message ?? '').toLowerCase().includes('exists')
}

// Copia la ruta vieja bajo la carpeta del dueño y verifica que quedó ahí.
// No borra ni actualiza nada: eso lo hace el llamador, y solo si esto
// termina sin lanzar.
async function copiarYVerificar(rutaVieja, dueno) {
  const nueva = `${dueno}/${rutaVieja}`
  const { error: eCopia } = await db.storage.from(BUCKET).copy(rutaVieja, nueva)
  // Si la copia ya existe (por ejemplo, una ejecución anterior se cortó justo
  // después de copiar pero antes de actualizar todas las filas), no es un
  // fallo: es exactamente el estado del que este script debe poder
  // recuperarse solo. Cualquier otro error sí se propaga.
  if (eCopia && !esErrorDeYaExiste(eCopia)) throw eCopia

  // `list()` sin filtro pagina a 100 objetos por defecto: en una carpeta con
  // muchos archivos, el recién copiado podría no venir en esa primera página
  // y el script abortaría por un falso negativo. Con `search` el filtrado lo
  // hace el propio backend (no el cliente), así que no importa cuántos
  // objetos haya alrededor ni en qué posición quede el nuestro.
  const carpeta = nueva.split('/').slice(0, -1).join('/')
  const nombre = nueva.split('/').pop()
  const { data: listado, error: eList } = await db.storage.from(BUCKET).list(carpeta, { limit: 1, search: nombre })
  if (eList || !listado?.some((o) => o.name === nombre)) {
    throw new Error('copia no verificada: ' + nueva)
  }
  return nueva
}

// -------------------------------------------------------------------------
// 1) Recolectar TODAS las referencias (fila + columna) a rutas sin migrar,
//    de las catorce columnas, antes de mover un solo objeto físico.
// -------------------------------------------------------------------------
const referencias = [] // { tabla, col, id, ruta, propietario }

for (const { tabla, col, dueno, colsDueno } of COLUMNAS) {
  // Las columnas a pedir salen SIEMPRE de `colsDueno`, declarado a mano en
  // cada entrada de COLUMNAS: nunca se deduce de si `dueno` es o no una
  // función, precisamente porque esa deducción fue la que rompió `profiles`
  // (ver comentario junto a COLUMNAS).
  const cols = ['id', col, ...colsDueno].join(', ')
  const { data: filas, error } = await db.from(tabla).select(cols).not(col, 'is', null)
  if (error) throw error

  for (const fila of filas) {
    const ruta = fila[col]
    if (!ruta || yaMigrada(ruta)) continue // ya migrada: se salta sin tocar nada
    const propietario = dueno ? dueno(fila) : await duenoDeFila(tabla, fila)
    referencias.push({ tabla, col, id: fila.id, ruta, propietario })
  }
}

// -------------------------------------------------------------------------
// 2) Agrupar por ruta física: un mismo objeto del bucket puede estar
//    referenciado desde más de una fila (o más de una tabla).
// -------------------------------------------------------------------------
const porRuta = new Map()
for (const ref of referencias) {
  if (!porRuta.has(ref.ruta)) porRuta.set(ref.ruta, [])
  porRuta.get(ref.ruta).push(ref)
}

let movidos = 0
let filasActualizadas = 0
let sinDueno = 0
let conAvisos = 0

for (const [ruta, refs] of porRuta) {
  // Ronda de corrección 2: el filtro `.filter(Boolean)` de más abajo solo
  // sirve para deduplicar los dueños que SÍ se resolvieron; una referencia
  // con propietario null (dueño irresoluble) desaparecía del cálculo sin
  // dejar rastro, así que un grupo con una fila "sin dueño" y otra "con
  // dueño" pasaba como si tuviera un único propietario y ESA fila sin dueño
  // se migraba igual, atribuyéndola en silencio a la carpeta de otro
  // usuario. Por eso primero se comprueba, aparte, si falta algún dueño en
  // el grupo, ANTES de deduplicar los que sí existen.
  const sinResolver = refs.filter((r) => !r.propietario)
  if (sinResolver.length > 0) {
    // Nunca se inventa un dueño ni se borra nada: se avisa y se deja como está.
    console.warn('[grupo con fila(s) sin dueño deducible, intacto]', ruta, refs.map((r) => `${r.tabla}.${r.col}:${r.id}`).join(', '))
    sinDueno += refs.length
    continue
  }

  const propietarios = [...new Set(refs.map((r) => r.propietario))]
  if (propietarios.length > 1) {
    // Dos filas apuntan al mismo objeto físico pero con dueños distintos: el
    // archivo solo puede vivir en una carpeta, así que no hay una respuesta
    // correcta automática. Se deja intacto y se avisa para resolverlo a mano.
    console.warn('[dueños distintos para la misma ruta, intacto]', ruta, propietarios, refs.map((r) => `${r.tabla}.${r.col}:${r.id}`).join(', '))
    conAvisos += refs.length
    continue
  }

  // Llegados aquí, TODAS las referencias del grupo tienen dueño resuelto y
  // es el mismo: solo entonces se mueve el objeto.
  const propietario = propietarios[0]

  // 1) copiar + verificar el objeto UNA sola vez.
  // Si esto lanza, ninguna fila se toca y el original sigue intacto.
  const rutaNueva = await copiarYVerificar(ruta, propietario)

  // 2) actualizar TODAS las filas que apuntaban a esta ruta.
  // Si una actualización falla a mitad del grupo, las filas ya actualizadas
  // apuntan a la ruta nueva (que existe, ya verificada) y las que faltan
  // siguen apuntando a la vieja (que todavía no se ha borrado): en ambos
  // casos la columna sigue apuntando a un archivo real. El borrado del
  // original solo llega si el bucle entero termina sin lanzar.
  for (const ref of refs) {
    const { error: eUpd } = await db.from(ref.tabla).update({ [ref.col]: rutaNueva }).eq('id', ref.id)
    if (eUpd) throw eUpd
    filasActualizadas++
  }

  // 3) borrar el original, ya con todas las filas del grupo actualizadas.
  // A partir de aquí la base de datos ya es correcta: aunque el borrado
  // falle, no se pierde nada, solo queda un duplicado en el bucket. Se avisa
  // para poder limpiarlo, pero no se relanza: no hay nada que deshacer.
  const { error: eDel } = await db.storage.from(BUCKET).remove([ruta])
  if (eDel) {
    console.warn('[migrado pero no se pudo borrar el original]', ruta, '->', rutaNueva)
    conAvisos++
  }

  movidos++
  console.log('ok', ruta, '->', rutaNueva, `(${refs.length} fila/s)`)
}

console.log('objetos movidos:', movidos)
console.log('filas actualizadas:', filasActualizadas)
if (sinDueno) console.log('filas sin dueño deducible (sin tocar):', sinDueno)
if (conAvisos) console.log('filas con avisos que revisar a mano:', conAvisos)
