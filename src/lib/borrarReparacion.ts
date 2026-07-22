// Borrado de una reparación, con las mismas reglas desde la ficha y desde el
// listado. Antes cada pantalla tenía su versión y NO hacían lo mismo: el borrado
// en lote se llevaba por delante las fotos del vehículo (que son del coche, no
// de la reparación) y por tanto dejaba sin fotos al presupuesto que las comparte.
//
// Reglas, por orden:
//   1. Empresa colaboradora (solo mira): se quita de SU lista, nada más.
//   2. Borrado compartido: si hay técnico colaborador y la otra parte todavía no
//      la borró, se oculta mi lado y la ficha sigue viva para la otra parte.
//   3. Borrado definitivo: se borran los adjuntos de la reparación y el PDF del
//      presupuesto externo (`presupuesto_url`), que sí son suyos.
//   4. El VEHÍCULO (y sus fotos) solo se borra si no le queda NADA colgando: ni
//      presupuestos ni otras reparaciones. El presupuesto nunca se toca.

import { supabase } from './supabaseClient'
import { borrarArchivo } from './storage'

export interface ReparacionABorrar {
  id: string
  vehiculo_id: string | null
  creado_por: string
  tecnico_colaborador_id: string | null
  empresa_colaboradora_id: string | null
  oculta_creador: boolean
  oculta_tecnico: boolean
  presupuesto_url: string | null
  foto_frontal_url: string | null
  foto_trasera_url: string | null
  foto_bastidor_url: string | null
}

export type ResultadoBorrado =
  | { modo: 'oculta' }
  | { modo: 'borrada'; vehiculoBorrado: boolean }
  | { modo: 'error'; mensaje: string }

// Ocultar es un UPDATE sobre una fila que puede no ser tuya (eres colaborador),
// y la política de UPDATE solo deja al creador. Por eso va por RPC: la función
// comprueba quién eres y marca SOLO tu bandera. Ver migración 0102 — antes esto
// era un update directo que la RLS rechazaba en silencio (0 filas, sin error) y
// el botón de eliminar no hacía nada.
async function ocultarMiLado(id: string): Promise<ResultadoBorrado> {
  const { error } = await supabase.rpc('ocultar_reparacion', { p_id: id })
  if (error) return { modo: 'error', mensaje: error.message }
  return { modo: 'oculta' }
}

/**
 * Qué va a pasar realmente si borro esta ficha, sin tocar nada. Lo usan los
 * avisos de confirmación: no es lo mismo "se borra para siempre" que "se quita
 * de tu lista pero sigue viva para la otra parte".
 */
export function modoDeBorrado(
  rep: Pick<
    ReparacionABorrar,
    'creado_por' | 'tecnico_colaborador_id' | 'empresa_colaboradora_id' | 'oculta_creador' | 'oculta_tecnico'
  >,
  miId: string | null
): 'oculta' | 'definitivo' {
  const soyCreador = rep.creado_por === miId
  const soyTecnico = rep.tecnico_colaborador_id === miId

  if (!soyCreador && !soyTecnico && rep.empresa_colaboradora_id === miId) return 'oculta'

  const otraYaBorro = soyCreador ? rep.oculta_tecnico : rep.oculta_creador
  if (rep.tecnico_colaborador_id && !otraYaBorro) return 'oculta'

  return 'definitivo'
}

export async function borrarReparacion(
  rep: ReparacionABorrar,
  miId: string | null
): Promise<ResultadoBorrado> {
  const soyCreador = rep.creado_por === miId
  const soyTecnico = rep.tecnico_colaborador_id === miId
  const hayTecnicoColab = !!rep.tecnico_colaborador_id

  // 1. Empresa colaboradora: solo se quita de su lista.
  if (!soyCreador && !soyTecnico && rep.empresa_colaboradora_id === miId) {
    return ocultarMiLado(rep.id)
  }

  // 2. Borrado compartido: definitivo solo si soy dueño único o la otra parte ya
  //    la había ocultado.
  const otraYaBorro = soyCreador ? rep.oculta_tecnico : rep.oculta_creador
  if (hayTecnicoColab && !otraYaBorro) {
    return ocultarMiLado(rep.id)
  }

  // 3. Definitivo: archivos que SÍ son de la reparación.
  const { data: adjuntos } = await supabase
    .from('adjuntos')
    .select('archivo_url')
    .eq('reparacion_id', rep.id)

  const rutas = [
    ...(adjuntos ?? []).map((a) => a.archivo_url),
    rep.presupuesto_url,
  ].filter((r): r is string => !!r)

  await Promise.all(rutas.map((ruta) => borrarArchivo(ruta)))

  // .select() para saber si REALMENTE se borró: si la RLS lo rechaza, el delete
  // no da error, simplemente no toca ninguna fila. Sin esto, el borrado parecía
  // funcionar y la ficha reaparecía al recargar.
  const { data: borradas, error } = await supabase
    .from('reparaciones')
    .delete()
    .eq('id', rep.id)
    .select('id')

  if (error) return { modo: 'error', mensaje: error.message }
  if (!borradas || borradas.length === 0) {
    return { modo: 'error', mensaje: 'no tienes permiso para eliminarla' }
  }

  // 4. El vehículo solo cae si se queda huérfano. Sus fotos las comparte con los
  //    presupuestos del mismo coche: borrarlas antes de comprobarlo dejaba al
  //    presupuesto sin imágenes.
  if (!rep.vehiculo_id) return { modo: 'borrada', vehiculoBorrado: false }

  const [{ count: presupuestos }, { count: reparaciones }] = await Promise.all([
    supabase
      .from('presupuestos')
      .select('id', { count: 'exact', head: true })
      .eq('vehiculo_id', rep.vehiculo_id),
    supabase
      .from('reparaciones')
      .select('id', { count: 'exact', head: true })
      .eq('vehiculo_id', rep.vehiculo_id),
  ])

  if ((presupuestos ?? 0) > 0 || (reparaciones ?? 0) > 0) {
    return { modo: 'borrada', vehiculoBorrado: false }
  }

  const { data: adjuntosVehiculo } = await supabase
    .from('adjuntos')
    .select('archivo_url')
    .eq('vehiculo_id', rep.vehiculo_id)

  const rutasVehiculo = [
    ...(adjuntosVehiculo ?? []).map((a) => a.archivo_url),
    rep.foto_frontal_url,
    rep.foto_trasera_url,
    rep.foto_bastidor_url,
  ].filter((r): r is string => !!r)

  await Promise.all(rutasVehiculo.map((ruta) => borrarArchivo(ruta)))
  await supabase.from('vehiculos').delete().eq('id', rep.vehiculo_id)

  return { modo: 'borrada', vehiculoBorrado: true }
}
