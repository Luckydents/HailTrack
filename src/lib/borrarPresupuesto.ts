// Borrado de un presupuesto, con las mismas reglas desde la ficha y desde el
// listado (igual que lib/borrarReparacion.ts para las reparaciones).
//
// Lo delicado es el VEHÍCULO: presupuestos.vehiculo_id es ON DELETE CASCADE, así
// que borrar el coche se llevaría por delante CUALQUIER otro presupuesto suyo.
// Solo desaparece si no le queda nada colgando: ni otros presupuestos, ni
// reparaciones. Sus fotos se van con él, nunca antes.

import { supabase } from './supabaseClient'
import { borrarArchivo } from './storage'

export interface PresupuestoABorrar {
  id: string
  vehiculo_id: string
  num_presupuesto?: string | null
  // PDF de prueba generado al crearlo y, si vino de otra empresa, el original.
  pdf_path?: string | null
  pdf_origen_url?: string | null
}

export type ResultadoBorradoPresupuesto =
  | { modo: 'borrado'; vehiculoBorrado: boolean }
  | { modo: 'error'; mensaje: string }

export async function borrarPresupuesto(
  p: PresupuestoABorrar
): Promise<ResultadoBorradoPresupuesto> {
  // La base de datos solo guarda la ruta del fichero, no el fichero: borrar la
  // fila dejaría el archivo huérfano en el bucket, invisible pero facturable.
  const { data: adjuntosPresupuesto } = await supabase
    .from('adjuntos')
    .select('archivo_url')
    .eq('presupuesto_id', p.id)

  const rutas: (string | null | undefined)[] = [
    ...(adjuntosPresupuesto ?? []).map((a) => a.archivo_url),
    p.pdf_path,
    p.pdf_origen_url,
  ]

  // ¿Le queda algo al coche? Se mira ANTES de borrar nada.
  const [{ count: otrosPresupuestos }, { count: reparaciones }] = await Promise.all([
    supabase
      .from('presupuestos')
      .select('id', { count: 'exact', head: true })
      .eq('vehiculo_id', p.vehiculo_id)
      .neq('id', p.id),
    supabase
      .from('reparaciones')
      .select('id', { count: 'exact', head: true })
      .eq('vehiculo_id', p.vehiculo_id),
  ])

  const vehiculoSeQueda = (otrosPresupuestos ?? 0) > 0 || (reparaciones ?? 0) > 0

  if (!vehiculoSeQueda) {
    const [{ data: adjuntosVehiculo }, { data: vehiculo }] = await Promise.all([
      supabase.from('adjuntos').select('archivo_url').eq('vehiculo_id', p.vehiculo_id),
      supabase
        .from('vehiculos')
        .select('foto_frontal_url, foto_trasera_url, foto_bastidor_url')
        .eq('id', p.vehiculo_id)
        .maybeSingle(),
    ])

    rutas.push(
      ...(adjuntosVehiculo ?? []).map((a) => a.archivo_url),
      vehiculo?.foto_frontal_url,
      vehiculo?.foto_trasera_url,
      vehiculo?.foto_bastidor_url
    )
  }

  await supabase.from('presupuesto_lineas').delete().eq('presupuesto_id', p.id)

  // .select() para detectar que la RLS lo rechaza: un delete bloqueado no da
  // error, simplemente no toca ninguna fila (misma trampa que en reparaciones).
  const { data: borrados, error } = await supabase
    .from('presupuestos')
    .delete()
    .eq('id', p.id)
    .select('id')

  if (error) return { modo: 'error', mensaje: error.message }
  if (!borrados || borrados.length === 0) {
    return { modo: 'error', mensaje: 'no tienes permiso para eliminarlo' }
  }

  // Los archivos, solo después de que la fila haya caído de verdad.
  await Promise.all(
    rutas.filter((r): r is string => !!r).map((ruta) => borrarArchivo(ruta))
  )

  if (!vehiculoSeQueda) {
    await supabase.from('vehiculos').delete().eq('id', p.vehiculo_id)
  }

  return { modo: 'borrado', vehiculoBorrado: !vehiculoSeQueda }
}
