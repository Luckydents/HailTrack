// Migración de un solo uso: pasa las rutas del bucket "documentos" a
// "<usuarioId>/<ruta vieja>", para que la política de Storage (Tarea 4) pueda
// autorizar solo por prefijo de carpeta sin consultar ninguna tabla.
//
// Orden por objeto, y es sagrado: copiar -> verificar que la copia existe ->
// actualizar la columna -> borrar el original. Si algo falla a mitad, el
// original sigue existiendo y la columna sigue apuntando a él: la app no se
// entera de que la migración se interrumpió.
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

// Tabla, columna, y cómo llegar al id del dueño de esa fila.
// `dueno: null` significa "no está en la propia fila": se resuelve aparte,
// en duenoDeFila, siguiendo la relación (adjuntos -> vehículo,
// presupuesto_lineas -> presupuesto).
const COLUMNAS = [
  { tabla: 'profiles', col: 'logo_url', dueno: (f) => f.id },
  { tabla: 'vehiculos', col: 'foto_frontal_url', dueno: (f) => f.creado_por },
  { tabla: 'vehiculos', col: 'foto_trasera_url', dueno: (f) => f.creado_por },
  { tabla: 'vehiculos', col: 'foto_bastidor_url', dueno: (f) => f.creado_por },
  { tabla: 'reparaciones', col: 'foto_frontal_url', dueno: (f) => f.creado_por },
  { tabla: 'reparaciones', col: 'foto_trasera_url', dueno: (f) => f.creado_por },
  { tabla: 'reparaciones', col: 'foto_bastidor_url', dueno: (f) => f.creado_por },
  { tabla: 'reparaciones', col: 'presupuesto_url', dueno: (f) => f.creado_por },
  { tabla: 'presupuestos', col: 'pdf_origen_url', dueno: (f) => f.creado_por },
  { tabla: 'presupuestos', col: 'pdf_path', dueno: (f) => f.creado_por },
  { tabla: 'adjuntos', col: 'archivo_url', dueno: null }, // se resuelve por el vehículo
  { tabla: 'presupuesto_lineas', col: 'foto1_url', dueno: null }, // se resuelve por el presupuesto
  { tabla: 'presupuesto_lineas', col: 'foto2_url', dueno: null },
  { tabla: 'presupuesto_lineas', col: 'video_url', dueno: null },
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

// Copia la ruta vieja bajo la carpeta del dueño y verifica que quedó ahí.
// No borra ni actualiza nada: eso lo hace el llamador, y solo si esto
// termina sin lanzar.
async function copiarYVerificar(rutaVieja, dueno) {
  const nueva = `${dueno}/${rutaVieja}`
  const { error: eCopia } = await db.storage.from(BUCKET).copy(rutaVieja, nueva)
  // Si la copia ya existe (por ejemplo, una ejecución anterior se cortó
  // justo después de copiar pero antes de actualizar la columna), no es un
  // fallo: es exactamente el estado del que este script debe poder
  // recuperarse solo. Cualquier otro error sí se propaga.
  if (eCopia && !String(eCopia.message).toLowerCase().includes('exists')) throw eCopia

  const carpeta = nueva.split('/').slice(0, -1).join('/')
  const nombre = nueva.split('/').pop()
  const { data: listado, error: eList } = await db.storage.from(BUCKET).list(carpeta)
  if (eList || !listado?.some((o) => o.name === nombre)) {
    throw new Error('copia no verificada: ' + nueva)
  }
  return nueva
}

let movidos = 0
let sinDueno = 0
let conAvisos = 0

for (const { tabla, col, dueno } of COLUMNAS) {
  // `creado_por` no existe como columna en `adjuntos` ni en
  // `presupuesto_lineas`: solo se pide cuando la tabla la tiene de verdad
  // (cuando hay accesor `dueno` que la usa). Pedirla siempre rompería la
  // consulta para esas dos tablas.
  const cols = dueno ? `id, creado_por, ${col}` : `id, ${col}`
  const extra = tabla === 'adjuntos' ? ', vehiculo_id' : tabla === 'presupuesto_lineas' ? ', presupuesto_id' : ''
  const { data: filas, error } = await db.from(tabla).select(cols + extra).not(col, 'is', null)
  if (error) throw error

  for (const fila of filas) {
    const rutaVieja = fila[col]
    if (!rutaVieja || yaMigrada(rutaVieja)) continue // ya migrada: se salta sin tocar nada

    const propietario = dueno ? dueno(fila) : await duenoDeFila(tabla, fila)
    if (!propietario) {
      // Nunca se inventa un dueño ni se borra nada: se avisa y se deja como está.
      console.warn('[sin dueño, intacto]', tabla, col, fila.id, rutaVieja)
      sinDueno++
      continue
    }

    // 1) copiar + verificar. 2) actualizar columna. 3) borrar original.
    // Si el paso 1 lanza, no se llega a tocar ni la fila ni el original.
    const rutaNueva = await copiarYVerificar(rutaVieja, propietario)

    const { error: eUpd } = await db.from(tabla).update({ [col]: rutaNueva }).eq('id', fila.id)
    if (eUpd) throw eUpd // la copia queda huérfana pero el original sigue intacto y la columna sin tocar

    // A partir de aquí la columna YA apunta a la ruta nueva: aunque el borrado
    // del original falle, el estado de la app es correcto (no se pierde nada,
    // solo queda un duplicado en el bucket). Se avisa para poder limpiarlo,
    // pero no se relanza: no hay nada que deshacer en la base de datos.
    const { error: eDel } = await db.storage.from(BUCKET).remove([rutaVieja])
    if (eDel) {
      console.warn('[migrado pero no se pudo borrar el original]', tabla, col, rutaVieja, '->', rutaNueva)
      conAvisos++
    }

    movidos++
    console.log('ok', tabla, col, rutaVieja, '->', rutaNueva)
  }
}

console.log('objetos movidos:', movidos)
if (sinDueno) console.log('filas sin dueño deducible (sin tocar):', sinDueno)
if (conAvisos) console.log('originales que no se pudieron borrar (revisar a mano):', conAvisos)
