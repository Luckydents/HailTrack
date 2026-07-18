// Compartir/descargar el PDF de CADA reparación por separado (el PDF de su
// presupuesto enlazado), no una tabla resumen ni un único fichero. Cada
// reparación con presupuesto estructurado genera el mismo PDF que se compartiría
// desde la ficha del presupuesto.

import { supabase } from './supabaseClient'
import { archivoPresupuestoPdf } from './exportarPresupuestoPdf'
import { entidadDesdeSnapshot } from './snapshotPrueba'
import { urlFirmada } from './storage'
import type {
  ReparacionPlana,
  Entidad,
  Presupuesto,
  PresupuestoLinea,
  Profile,
} from './tipos'

// Un PDF por reparación que tenga presupuesto estructurado enlazado. Las que no
// lo tengan (presupuesto externo o sin presupuesto) se omiten.
export async function generarPdfsDeReparaciones(
  coches: ReparacionPlana[],
  clientes: Entidad[],
  perfil: Profile | null
): Promise<File[]> {
  const ids = [...new Set(coches.map((c) => c.presupuesto_id).filter((x): x is string => !!x))]
  if (ids.length === 0) return []

  const [{ data: presupuestos }, { data: lineas }] = await Promise.all([
    supabase.from('presupuestos').select('*').in('id', ids),
    supabase.from('presupuesto_lineas').select('*').in('presupuesto_id', ids),
  ])

  const presupuestoPorId = new Map((presupuestos ?? []).map((p) => [p.id, p as Presupuesto]))
  const lineasPorPresupuesto = new Map<string, PresupuestoLinea[]>()
  for (const l of (lineas ?? []) as PresupuestoLinea[]) {
    const arr = lineasPorPresupuesto.get(l.presupuesto_id) ?? []
    arr.push(l)
    lineasPorPresupuesto.set(l.presupuesto_id, arr)
  }
  const clientePorId = new Map(clientes.map((c) => [c.id, c]))

  const archivos: File[] = []
  for (const coche of coches) {
    if (!coche.presupuesto_id) continue
    const presupuesto = presupuestoPorId.get(coche.presupuesto_id)
    if (!presupuesto) continue
    const clienteVivo = coche.cliente_id ? clientePorId.get(coche.cliente_id) ?? null : null
    const cliente = clienteVivo ?? entidadDesdeSnapshot(presupuesto.cliente_snapshot)
    // Preferir el PDF guardado (prueba inmutable). Cualquier fallo —ruta vacía,
    // respuesta no-ok, o error de red en fetch— cae a regenerar del snapshot, sin
    // abortar el resto de reparaciones.
    let archivo: File | null = null
    if (presupuesto.pdf_path) {
      try {
        const url = await urlFirmada(presupuesto.pdf_path)
        const resp = url ? await fetch(url) : null
        if (resp && resp.ok) {
          const blob = await resp.blob()
          archivo = new File([blob], `presupuesto-${presupuesto.num_presupuesto ?? presupuesto.id}.pdf`, {
            type: 'application/pdf',
          })
        }
      } catch {
        // Descarga del PDF guardado falló: se regenera del snapshot más abajo.
      }
    }
    if (!archivo) {
      archivo = await archivoPresupuestoPdf(
        presupuesto,
        lineasPorPresupuesto.get(presupuesto.id) ?? [],
        coche,
        cliente,
        perfil,
        false
      )
    }
    archivos.push(archivo)
  }
  return archivos
}

// Fallback de escritorio (sin hoja de compartir): descarga cada PDF.
export function descargarArchivos(archivos: File[]) {
  for (const archivo of archivos) {
    const url = URL.createObjectURL(archivo)
    const a = document.createElement('a')
    a.href = url
    a.download = archivo.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }
}
