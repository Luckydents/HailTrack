// La costura entre las dos tablas y el formulario.
//
// El vehículo y la reparación viven en tablas separadas (ver el diseño en
// docs/superpowers/specs/2026-07-14-separar-vehiculo-presupuesto-reparacion-design.md),
// pero la ficha los edita como un solo objeto: nadie rellena "los datos del
// vehículo" y "los datos de la reparación" por separado, los rellena todos de
// una vez. Aquí se une al cargar y se separa al guardar; el resto de la app no
// se entera de que son dos tablas.

import { supabase } from './supabaseClient'
import { uuid } from './uuid'
import type {
  Reparacion,
  ReparacionFormulario,
  Vehiculo,
  VehiculoCampos,
} from './tipos'

const CAMPOS_VEHICULO = [
  'marca',
  'modelo',
  'color',
  'matricula',
  'bastidor',
  'pais',
  'foto_frontal_url',
  'foto_trasera_url',
  'foto_bastidor_url',
] as const satisfies readonly (keyof VehiculoCampos)[]

export function separarVehiculo(datos: ReparacionFormulario): VehiculoCampos {
  return {
    marca: datos.marca,
    modelo: datos.modelo,
    color: datos.color,
    matricula: datos.matricula,
    bastidor: datos.bastidor,
    pais: datos.pais,
    foto_frontal_url: datos.foto_frontal_url,
    foto_trasera_url: datos.foto_trasera_url,
    foto_bastidor_url: datos.foto_bastidor_url,
  }
}

export function separarReparacion(datos: ReparacionFormulario) {
  const soloReparacion = { ...datos } as Record<string, unknown>
  for (const campo of CAMPOS_VEHICULO) delete soloReparacion[campo]
  return soloReparacion
}

export function unir(reparacion: Reparacion, vehiculo: Vehiculo | null): ReparacionFormulario {
  return {
    marca: vehiculo?.marca ?? '',
    modelo: vehiculo?.modelo ?? '',
    color: vehiculo?.color ?? '',
    matricula: vehiculo?.matricula ?? '',
    bastidor: vehiculo?.bastidor ?? '',
    pais: vehiculo?.pais ?? '',
    foto_frontal_url: vehiculo?.foto_frontal_url ?? null,
    foto_trasera_url: vehiculo?.foto_trasera_url ?? null,
    foto_bastidor_url: vehiculo?.foto_bastidor_url ?? null,

    presupuesto_id: reparacion.presupuesto_id,
    fecha_reparacion: reparacion.fecha_reparacion,
    campana: reparacion.campana,
    tipo_trabajo: reparacion.tipo_trabajo,
    empresa_id: reparacion.empresa_id,
    empresa_colaboradora_id: reparacion.empresa_colaboradora_id,
    cliente_id: reparacion.cliente_id,
    perito_usuario_id: reparacion.perito_usuario_id,
    tecnico_colaborador_id: reparacion.tecnico_colaborador_id,
    segundo_tecnico_id: reparacion.segundo_tecnico_id,
    segundo_tecnico_desmontador: reparacion.segundo_tecnico_desmontador,
    comision_tecnico_pct: reparacion.comision_tecnico_pct,
    comision_empresa_pct: reparacion.comision_empresa_pct,
    comision_taller_pct: reparacion.comision_taller_pct,
    porcentaje: reparacion.porcentaje,
    horas_invertidas: reparacion.horas_invertidas,
    num_presupuesto: reparacion.num_presupuesto,
    precio_desmontaje: reparacion.precio_desmontaje,
    precio_total: reparacion.precio_total,
    presupuesto_url: reparacion.presupuesto_url,
    desmontaje_propio: reparacion.desmontaje_propio,
    desmontado_por: reparacion.desmontado_por,
    observaciones: reparacion.observaciones,
    facturado: reparacion.facturado,
    num_factura: reparacion.num_factura,
    enviado: reparacion.enviado,
    fecha_enviado: reparacion.fecha_enviado,
    pagado: reparacion.pagado,
    fecha_pagado: reparacion.fecha_pagado,
  }
}

export interface FichaCargada {
  reparacion: Reparacion
  vehiculo: Vehiculo | null
  datos: ReparacionFormulario
}

export async function cargarFicha(reparacionId: string): Promise<FichaCargada | null> {
  const { data, error } = await supabase
    .from('reparaciones')
    .select('*, vehiculos(*)')
    .eq('id', reparacionId)
    .single()

  if (error || !data) return null

  // Una reparación puede no tener vehículo: se acaba de desenlazar el
  // presupuesto y todavía no se ha enlazado otro.
  const { vehiculos: vehiculo, ...reparacion } = data as Reparacion & { vehiculos: Vehiculo | null }
  return {
    reparacion: reparacion as Reparacion,
    vehiculo,
    datos: unir(reparacion as Reparacion, vehiculo),
  }
}

export interface ResultadoGuardado {
  error: string | null
  vehiculoId: string | null
}

// Asegura que existe la fila del vehículo y devuelve su id.
//
// Sin vehiculoId, la ficha no tiene coche: o se acaba de desenlazar un
// presupuesto, o es una reparación con presupuesto externo cuyos datos ha
// tecleado el técnico. En ambos casos, al guardar se crea un vehículo nuevo con
// lo que haya en el formulario.
//
// Con vehiculoId, se actualiza el que ya hay. Si ese vehículo viene de un
// presupuesto enlazado, actualizarlo también corrige el coche del presupuesto —
// y es lo correcto: es el mismo coche.
// `creado` distingue el vehículo que acaba de nacer en esta llamada del que ya
// existía. Solo el primero se puede deshacer si luego falla la reparación.
async function asegurarVehiculo(
  vehiculoId: string | null,
  datos: ReparacionFormulario
): Promise<{ id: string | null; error: string | null; creado: boolean }> {
  const campos = separarVehiculo(datos)

  if (vehiculoId) {
    const { error } = await supabase.from('vehiculos').update(campos).eq('id', vehiculoId)
    return {
      id: vehiculoId,
      error: error ? 'No se pudo guardar el vehículo: ' + error.message : null,
      creado: false,
    }
  }

  const nuevoId = uuid()
  const { error } = await supabase.from('vehiculos').insert({ id: nuevoId, ...campos })
  return {
    id: error ? null : nuevoId,
    error: error ? 'No se pudo crear el vehículo: ' + error.message : null,
    creado: !error,
  }
}

// El vehículo y su reparación se escriben en dos pasos, y desde el cliente no
// hay transacción: si el segundo falla, el primero ya está escrito y queda un
// coche sin trabajo asociado, que es basura que ensucia la pantalla de
// Vehículos. Se deshace a mano. Solo se borra el que se acaba de crear aquí;
// uno que ya existía no se toca nunca.
async function deshacerVehiculo(id: string | null, creado: boolean) {
  if (!creado || !id) return
  await supabase.from('vehiculos').delete().eq('id', id)
}

// Guardar toca las dos tablas, y ambas son idempotentes: reintentar deja todo
// consistente. Si la reparación falla después de haber creado el vehículo, ese
// vehículo se deshace para no dejarlo huérfano.
export async function guardarFicha(
  reparacionId: string,
  vehiculoId: string | null,
  datos: ReparacionFormulario
): Promise<ResultadoGuardado> {
  const vehiculo = await asegurarVehiculo(vehiculoId, datos)
  if (vehiculo.error) return { error: vehiculo.error, vehiculoId }

  const { error } = await supabase
    .from('reparaciones')
    .update({ ...separarReparacion(datos), vehiculo_id: vehiculo.id })
    .eq('id', reparacionId)

  if (error) {
    await deshacerVehiculo(vehiculo.id, vehiculo.creado)
    return {
      error: 'No se pudo guardar la reparación: ' + error.message,
      vehiculoId: vehiculo.creado ? null : vehiculo.id,
    }
  }

  return { error: null, vehiculoId: vehiculo.id }
}

export async function crearFicha(
  vehiculoId: string | null,
  reparacionId: string,
  datos: ReparacionFormulario
): Promise<ResultadoGuardado> {
  const vehiculo = await asegurarVehiculo(vehiculoId, datos)
  if (vehiculo.error) return { error: vehiculo.error, vehiculoId }

  // upsert: si el primer intento creó el vehículo y falló al crear la
  // reparación, reintentar no debe chocar contra la clave primaria.
  const { error } = await supabase
    .from('reparaciones')
    .upsert({ id: reparacionId, vehiculo_id: vehiculo.id, ...separarReparacion(datos) })

  if (error) {
    await deshacerVehiculo(vehiculo.id, vehiculo.creado)
    return {
      error: 'No se pudo crear la reparación: ' + error.message,
      vehiculoId: vehiculo.creado ? null : vehiculo.id,
    }
  }

  return { error: null, vehiculoId: vehiculo.id }
}

// Aviso de duplicados: el mismo coche puede pasar por dos granizadas, así que
// esto no bloquea, solo avisa.
export interface VehiculoExistente {
  id: string
  matricula: string | null
  marca: string | null
  modelo: string | null
  reparaciones: { id: string }[]
  presupuestos: { id: string; num_presupuesto: string }[]
}

export async function buscarVehiculoPorMatricula(
  matricula: string
): Promise<VehiculoExistente | null> {
  const limpia = matricula.trim()
  if (limpia.length < 4) return null

  const { data } = await supabase
    .from('vehiculos')
    .select('id, matricula, marca, modelo, reparaciones(id), presupuestos(id, num_presupuesto)')
    .ilike('matricula', limpia)
    .limit(1)
    .maybeSingle()

  return (data as VehiculoExistente | null) ?? null
}
