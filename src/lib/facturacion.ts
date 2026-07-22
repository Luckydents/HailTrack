// Servicio único de facturación.
//
// Todo lo que crea facturas pasa por aquí: la pantalla de Facturas, la ficha y
// el listado de presupuestos, y la ficha y el listado de reparaciones. Ninguna
// pantalla decide por su cuenta quién emite ni quién recibe la factura — eso lo
// resuelve `decidirDestinatario`, que es pura y está cubierta por tests.
//
// Regla de negocio, en una frase: se le factura a QUIEN TE PASÓ EL TRABAJO.
//   · Dueño del presupuesto  → a la empresa pagadora, o al cliente final.
//   · Subcontrata en PDF     → a la Empresa 1 (que existe pero no usa HailTrack).
//   · Empresa colaboradora   → a la empresa que le asignó el presupuesto.
//   · Técnico colaborador    → a la empresa colaboradora si la hay; si no, al
//                              creador del presupuesto.

import { supabase } from './supabaseClient'
import type { DatosFiscales, Entidad, OrigenPresupuesto, Profile } from './tipos'

export type DestinatarioTipo = 'cliente' | 'empresa' | 'empresa_origen' | 'usuario'

// Lo mínimo que hay que saber de un presupuesto para decidir a quién se le
// factura. Es un subconjunto de Presupuesto a propósito: así la función pura se
// puede probar sin montar la fila entera.
export interface PresupuestoFacturable {
  id: string
  num_presupuesto: string
  total_facturar: number
  creado_por: string
  cliente_id: string | null
  empresa_id: string | null
  empresa_colaboradora_id: string | null
  tecnico_colaborador_id: string | null
  segundo_tecnico_id: string | null
  origen_tipo: OrigenPresupuesto | null
  empresa_origen_id: string | null
  // Del vehículo, para el concepto de la línea.
  marca?: string | null
  modelo?: string | null
  matricula?: string | null
}

export interface Destino {
  tipo: DestinatarioTipo
  // A qué fila apunta: clientes.id, empresas.id o profiles.id según el tipo.
  // Puede ser null si el presupuesto no tiene cliente ni empresa asignados.
  refId: string | null
}

// Una parte de la factura (emisor o destinatario), ya aplanada para el PDF.
export interface ParteFactura {
  nombre: string
  nombre_fiscal: string | null
  cif_nif: string | null
  direccion: string[]
  telefono: string | null
  email: string | null
}

/**
 * Decide a quién se le factura este presupuesto, desde el punto de vista del
 * usuario `miId`. Pura: no toca la red ni la base de datos.
 */
export function decidirDestinatario(p: PresupuestoFacturable, miId: string | null): Destino {
  const porDefecto: Destino = p.empresa_id
    ? { tipo: 'empresa', refId: p.empresa_id }
    : { tipo: 'cliente', refId: p.cliente_id }

  if (!miId) return porDefecto

  // Soy el dueño del presupuesto.
  if (p.creado_por === miId) {
    // Escenario 1.5: la Empresa 1 sigue existiendo (sin HailTrack) y me
    // subcontrató. La factura va a ella, no al cliente final.
    if (p.origen_tipo === 'subcontrata_pdf' && p.empresa_origen_id) {
      return { tipo: 'empresa_origen', refId: p.empresa_origen_id }
    }
    return porDefecto
  }

  // Escenario 2: soy la Empresa 2, el presupuesto me lo asignó otra empresa de
  // HailTrack. Le facturo a ella.
  if (p.empresa_colaboradora_id && p.empresa_colaboradora_id === miId) {
    return { tipo: 'usuario', refId: p.creado_por }
  }

  // Soy el técnico. Le facturo a quien me asignó: la empresa colaboradora si la
  // hay (Empresa 2), y si no, el creador del presupuesto.
  if (
    (p.tecnico_colaborador_id && p.tecnico_colaborador_id === miId) ||
    (p.segundo_tecnico_id && p.segundo_tecnico_id === miId)
  ) {
    return { tipo: 'usuario', refId: p.empresa_colaboradora_id ?? p.creado_por }
  }

  return porDefecto
}

/**
 * Concepto de la línea de factura de un presupuesto:
 *   Presupuesto Nº P000123 - Seat Ibiza - Matrícula: 1234ABC
 * Los tramos sin datos se omiten en vez de dejar huecos ("- -").
 */
export function conceptoDePresupuesto(p: PresupuestoFacturable): string {
  const vehiculo = [p.marca, p.modelo].filter((x) => !!x && String(x).trim()).join(' ')
  const tramos = [`Presupuesto Nº ${p.num_presupuesto}`]
  if (vehiculo) tramos.push(vehiculo)
  if (p.matricula && p.matricula.trim()) tramos.push(`Matrícula: ${p.matricula.trim()}`)
  return tramos.join(' - ')
}

function lineasDireccion(d: DatosFiscales | null | undefined, respaldo?: string | null): string[] {
  if (!d) return respaldo ? [respaldo] : []
  const lineas = [
    d.calle,
    [d.codigo_postal, d.ciudad].filter(Boolean).join(' '),
    [d.provincia, d.pais].filter(Boolean).join(', '),
  ]
    .map((l) => (l ?? '').trim())
    .filter(Boolean)
  return lineas.length > 0 ? lineas : respaldo ? [respaldo] : []
}

/** El emisor siempre soy yo: mis datos fiscales del perfil. */
export function parteDesdePerfil(perfil: Profile | null): ParteFactura {
  const nombre =
    (perfil?.mostrar_nombre_comercial ? perfil?.nombre_comercial?.trim() : null) ||
    perfil?.nombre_fiscal?.trim() ||
    perfil?.nombre_comercial?.trim() ||
    perfil?.nombre?.trim() ||
    ''
  return {
    nombre,
    nombre_fiscal: perfil?.nombre_fiscal ?? null,
    cif_nif: null,
    direccion: lineasDireccion(perfil?.datos_fiscales ?? null),
    telefono: perfil?.telefono ?? null,
    email: null,
  }
}

export function parteDesdeEntidad(e: Entidad | null): ParteFactura {
  return {
    nombre: e?.nombre_comercial?.trim() || e?.nombre_fiscal?.trim() || '',
    nombre_fiscal: e?.nombre_fiscal ?? null,
    cif_nif: e?.cif_nif ?? null,
    direccion: lineasDireccion(e?.datos_fiscales ?? null, e?.direccion_fiscal ?? null),
    telefono: e?.telefono ?? null,
    email: e?.email ?? null,
  }
}

/** Carga los datos de la parte destinataria según lo que decidió el resolutor. */
export async function cargarDestinatario(destino: Destino): Promise<ParteFactura | null> {
  if (!destino.refId) return null

  if (destino.tipo === 'usuario') {
    const { data } = await supabase
      .from('profiles')
      .select(
        'nombre, nombre_fiscal, nombre_comercial, mostrar_nombre_comercial, datos_fiscales, telefono'
      )
      .eq('id', destino.refId)
      .maybeSingle()
    if (!data) return null
    return parteDesdePerfil(data as Profile)
  }

  const tabla = destino.tipo === 'cliente' ? 'clientes' : 'empresas'
  const { data } = await supabase.from(tabla).select('*').eq('id', destino.refId).maybeSingle()
  if (!data) return null
  return parteDesdeEntidad(data as Entidad)
}

export interface ResultadoFactura {
  id: string
  numero: string
}

export interface OpcionesFactura {
  presupuestos: PresupuestoFacturable[]
  perfil: Profile | null
  miId: string | null
  impuestosPct: number
  cuentaBancaria?: string | null
  notas?: string | null
}

/**
 * Crea una factura a partir de uno o varios presupuestos: una línea por
 * presupuesto, el vínculo en factura_presupuestos y las dos partes congeladas.
 * Lanza Error con un mensaje ya legible si algo falla.
 */
export async function crearFacturaDesdePresupuestos(
  opciones: OpcionesFactura
): Promise<ResultadoFactura> {
  const { presupuestos, perfil, miId, impuestosPct } = opciones

  if (presupuestos.length === 0) {
    throw new Error('Elige al menos un presupuesto.')
  }

  // Todos los presupuestos de una factura deben ir al mismo destinatario: si no,
  // el PDF mentiría sobre a quién se le cobra.
  const destinos = presupuestos.map((p) => decidirDestinatario(p, miId))
  const primero = destinos[0]
  const mismoDestino = destinos.every((d) => d.tipo === primero.tipo && d.refId === primero.refId)
  if (!mismoDestino) {
    throw new Error('Los presupuestos elegidos no se facturan al mismo destinatario.')
  }

  const yaFacturados = await presupuestosYaFacturados(presupuestos.map((p) => p.id))
  if (yaFacturados.length > 0) {
    throw new Error(
      `Ya están facturados: ${presupuestos
        .filter((p) => yaFacturados.includes(p.id))
        .map((p) => p.num_presupuesto)
        .join(', ')}`
    )
  }

  const destinatario = await cargarDestinatario(primero)
  const emisor = parteDesdePerfil(perfil)

  const base = presupuestos.reduce((s, p) => s + (p.total_facturar ?? 0), 0)
  const pct = Number(impuestosPct) || 0
  const total = base * (1 + pct / 100)

  const { data: factura, error } = await supabase
    .from('facturas')
    .insert({
      cliente_nombre: destinatario?.nombre ?? null,
      cliente_id: primero.tipo === 'cliente' ? primero.refId : null,
      empresa_id:
        primero.tipo === 'empresa' || primero.tipo === 'empresa_origen' ? primero.refId : null,
      destinatario_tipo: primero.tipo,
      emisor_snapshot: emisor,
      destinatario_snapshot: destinatario,
      impuestos_pct: pct,
      total_base: base,
      total,
      cuenta_bancaria: opciones.cuentaBancaria || null,
      notas: opciones.notas || null,
    })
    .select('id, numero')
    .single()

  if (error || !factura) {
    throw new Error('No se pudo crear la factura: ' + (error?.message ?? ''))
  }

  const { error: errorVinculo } = await supabase
    .from('factura_presupuestos')
    .insert(presupuestos.map((p) => ({ factura_id: factura.id, presupuesto_id: p.id })))

  const { error: errorLineas } = await supabase.from('factura_lineas').insert(
    presupuestos.map((p) => ({
      factura_id: factura.id,
      concepto: conceptoDePresupuesto(p),
      cantidad: 1,
      precio_unitario: p.total_facturar ?? 0,
      subtotal: p.total_facturar ?? 0,
    }))
  )

  if (errorVinculo || errorLineas) {
    // Sin líneas ni vínculo la factura no sirve de nada: se deshace para no
    // dejar un número consumido apuntando a la nada.
    await supabase.from('facturas').delete().eq('id', factura.id)
    throw new Error(
      'No se pudo completar la factura: ' + (errorVinculo?.message ?? errorLineas?.message ?? '')
    )
  }

  return factura as ResultadoFactura
}

export interface FacturaACompletar {
  id: string
  cliente_nombre: string | null
  emisor_snapshot: unknown
  destinatario_snapshot: unknown
}

/**
 * Rellena las partes de una factura creada ANTES de que existieran los
 * snapshots. Reconstruye emisor y destinatario a partir de sus presupuestos
 * vinculados y, de paso, reescribe los conceptos que seguían en el formato
 * antiguo ("Presupuesto P000001") al formato con vehículo y matrícula.
 *
 * Solo toca lo que falta, y solo reescribe una línea si su concepto es
 * EXACTAMENTE el que generaba el código antiguo: una línea editada a mano por
 * el usuario no se pisa nunca.
 *
 * Devuelve true si cambió algo (la pantalla tendrá que recargar).
 */
export async function completarFacturaAntigua(
  factura: FacturaACompletar,
  perfil: Profile | null,
  miId: string | null
): Promise<boolean> {
  if (factura.emisor_snapshot && factura.destinatario_snapshot) return false

  const patch: Record<string, unknown> = {}
  if (!factura.emisor_snapshot) patch.emisor_snapshot = parteDesdePerfil(perfil)

  if (!factura.destinatario_snapshot) {
    const { data: vinculos } = await supabase
      .from('factura_presupuestos')
      .select('presupuesto_id')
      .eq('factura_id', factura.id)
    const ids = ((vinculos ?? []) as { presupuesto_id: string }[]).map((v) => v.presupuesto_id)

    if (ids.length > 0) {
      const facturables = await cargarFacturables(ids)
      if (facturables.length > 0) {
        const destino = decidirDestinatario(facturables[0], miId)
        const parte = await cargarDestinatario(destino)
        if (parte) {
          patch.destinatario_tipo = destino.tipo
          patch.destinatario_snapshot = parte
          patch.cliente_nombre = parte.nombre
          if (destino.tipo === 'cliente') patch.cliente_id = destino.refId
          if (destino.tipo === 'empresa' || destino.tipo === 'empresa_origen') {
            patch.empresa_id = destino.refId
          }
        }
        await reescribirConceptosAntiguos(factura.id, facturables)
      }
    } else if (factura.cliente_nombre) {
      // Factura clásica sin presupuestos: al menos se conserva el nombre que
      // se tecleó, para que el PDF pinte su bloque de destinatario.
      patch.destinatario_snapshot = {
        nombre: factura.cliente_nombre,
        nombre_fiscal: null,
        cif_nif: null,
        direccion: [],
        telefono: null,
        email: null,
      }
    }
  }

  if (Object.keys(patch).length === 0) return false
  const { error } = await supabase.from('facturas').update(patch).eq('id', factura.id)
  return !error
}

async function reescribirConceptosAntiguos(
  facturaId: string,
  facturables: PresupuestoFacturable[]
): Promise<void> {
  const { data } = await supabase
    .from('factura_lineas')
    .select('id, concepto')
    .eq('factura_id', facturaId)

  for (const linea of (data ?? []) as { id: string; concepto: string }[]) {
    const p = facturables.find((f) => linea.concepto === `Presupuesto ${f.num_presupuesto}`)
    if (!p) continue
    await supabase
      .from('factura_lineas')
      .update({ concepto: conceptoDePresupuesto(p) })
      .eq('id', linea.id)
  }
}

/** De una lista de presupuestos, cuáles ya están vinculados a alguna factura. */
export async function presupuestosYaFacturados(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return []
  const { data } = await supabase
    .from('factura_presupuestos')
    .select('presupuesto_id')
    .in('presupuesto_id', ids)
  return ((data ?? []) as { presupuesto_id: string }[]).map((r) => r.presupuesto_id)
}

// Campos que hay que pedirle a Supabase para tener un PresupuestoFacturable.
export const SELECT_FACTURABLE =
  'id, num_presupuesto, total_facturar, creado_por, cliente_id, empresa_id, ' +
  'empresa_colaboradora_id, tecnico_colaborador_id, segundo_tecnico_id, ' +
  'origen_tipo, empresa_origen_id, vehiculos(marca, modelo, matricula)'

interface FilaFacturable extends Omit<PresupuestoFacturable, 'marca' | 'modelo' | 'matricula'> {
  vehiculos: { marca: string | null; modelo: string | null; matricula: string | null } | null
}

export function aplanarFacturable(fila: unknown): PresupuestoFacturable {
  const f = fila as FilaFacturable
  return {
    ...f,
    marca: f.vehiculos?.marca ?? null,
    modelo: f.vehiculos?.modelo ?? null,
    matricula: f.vehiculos?.matricula ?? null,
  }
}

/** Carga presupuestos listos para facturar (con su vehículo aplanado). */
export async function cargarFacturables(ids: string[]): Promise<PresupuestoFacturable[]> {
  if (ids.length === 0) return []
  const { data } = await supabase.from('presupuestos').select(SELECT_FACTURABLE).in('id', ids)
  return ((data ?? []) as unknown[]).map(aplanarFacturable)
}
