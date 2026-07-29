// Tipos que reflejan la estructura de las tablas en Supabase (ver ESPECIFICACIÓN, sección 4)

import type { TamanoGolpe, Acceso, DescuentoTipo } from './precioGolpes'
import type { EmpresaColaboradoraSnapshot } from './snapshotPrueba'
import { hoyInputDate } from './fechas'

export type TipoTrabajo = 'Granizo' | 'Golpes y colisiones' | 'Otros servicios'

export type Rol = 'tecnico' | 'empresa' | 'admin' | 'comercial' | 'perito' | 'cliente'

export type Tema = 'claro' | 'oscuro'

export interface DatosFiscales {
  calle?: string
  ciudad?: string
  codigo_postal?: string
  provincia?: string
  pais?: string
}

export interface Profile {
  id: string
  rol: Rol
  nombre: string | null
  nombre_fiscal: string | null
  nombre_comercial: string | null
  mostrar_nombre_comercial: boolean
  empresa_id: string | null
  datos_fiscales: DatosFiscales | null
  prefijo_presupuesto: string | null
  // Prefijo de numeración de facturas (3 letras). Se edita en Ajustes de
  // facturación, no en el perfil. Ver migración 0101.
  prefijo_factura: string | null
  telefono: string | null
  persona_contacto: string | null
  logo_url: string | null
  tarifa_hora: number
  factor_aluminum: number
  factor_push_to_paint: number
  factor_pegamento: number
  impuestos_pct: number
  // Moneda general del usuario (código ISO, p. ej. EUR, USD, CHF).
  moneda: string
  // Ajustes de facturación.
  factura_impuestos_pct: number
  factura_email: string | null
  cuentas_bancarias: string[]
  // Comisión de reparto (%): mi parte cuando participo en un presupuesto como
  // técnico o empresa. Se muestra en las fichas, nunca en el PDF.
  comision_pct: number
  // Cambio de pieza: comisión por defecto (%) y cómo mostrarla en el PDF.
  comision_pieza_pct: number
  comision_pieza_modo: ComisionModo
  tema: Tema
  created_at: string
}

// Cómo se refleja la comisión de un cambio de pieza en el PDF: incluida en el
// precio de la pieza (una línea) o como línea de gestión aparte (dos líneas).
export type ComisionModo = 'incluida' | 'aparte'

// El coche, y solo el coche. Lo comparten presupuestos y reparaciones: un mismo
// vehículo puede pasar por dos granizadas, cada una con su ficha.
export interface Vehiculo {
  id: string
  created_at: string

  marca: string | null
  modelo: string | null
  color: string | null
  matricula: string | null
  bastidor: string | null
  pais: string | null

  foto_frontal_url: string | null
  foto_trasera_url: string | null
  foto_bastidor_url: string | null
}

export type VehiculoCampos = Omit<Vehiculo, 'id' | 'created_at'>

// El trabajo. Cuelga de un vehículo y, opcionalmente, de un presupuesto:
// presupuesto_id es EL enlace, y desenlazar es ponerlo a null.
export interface Reparacion {
  id: string
  created_at: string
  // La fecha real del trabajo (obligatoria en la ficha). Es la que ve el usuario:
  // ordena la lista y agrupa las estadísticas. created_at queda para uso interno.
  fecha_reparacion: string
  // Quién la creó (default auth.uid() en la DB). Decide quién puede editarla:
  // el creador (aunque sea rol empresa) sí; una empresa que solo figura como
  // pagadora/colaboradora, no.
  creado_por: string

  // El vehículo lo determina el presupuesto enlazado: enlazar trae su coche,
  // desenlazar se lo lleva. Por eso una reparación puede quedarse sin vehículo
  // un rato — justo después de desenlazar, hasta que se enlaza otro presupuesto
  // o se teclean los datos a mano (presupuesto externo).
  vehiculo_id: string | null
  presupuesto_id: string | null

  campana: string | null
  tipo_trabajo: TipoTrabajo

  // El pagador: la empresa si la hay, si no el cliente (taller). Se hereda del
  // presupuesto al enlazar, pero se puede cambiar (la ficha avisa si no coincide).
  empresa_id: string | null
  empresa_colaboradora_id: string | null
  cliente_id: string | null
  // Perito asignado (lo elige el técnico/empresa en la ficha) y su veredicto.
  perito_usuario_id: string | null
  estado_peritaje: EstadoPeritaje
  cliente_snapshot: Entidad | null
  empresa_colaboradora_snapshot: EmpresaColaboradoraSnapshot | null
  porcentaje: number
  // Reparación compartida: el técnico que la empresa asigna (puede editarla).
  tecnico_colaborador_id: string | null
  // Segundo técnico colaborador en el coche. Heredado del presupuesto.
  // segundo_tecnico_desmontador: si además hace de desmontador en esta reparación.
  segundo_tecnico_id: string | null
  segundo_tecnico_desmontador: boolean
  // Reparto de comisión (heredado del presupuesto, editable). Nunca en el PDF.
  comision_tecnico_pct: number
  comision_empresa_pct: number
  comision_taller_pct: number

  horas_invertidas: number | null

  // Presupuesto "clásico": el de una empresa que no usa PDRTrack. Se sube el
  // PDF y se mete el precio a mano.
  num_presupuesto: string | null
  precio_desmontaje: number | null
  precio_total: number | null
  presupuesto_url: string | null

  desmontaje_propio: boolean | null
  desmontado_por: string | null
  observaciones: string | null

  facturado: boolean
  num_factura: string | null
  enviado: boolean
  fecha_enviado: string | null
  pagado: boolean
  fecha_pagado: string | null
  // Borrado compartido: cada parte oculta la ficha por su lado. No son del
  // formulario; se gestionan aparte al eliminar.
  oculta_creador: boolean
  oculta_tecnico: boolean
  oculta_empresa_colab: boolean
}

export type ReparacionCampos = Omit<
  Reparacion,
  | 'id'
  | 'created_at'
  | 'vehiculo_id'
  | 'creado_por'
  | 'oculta_creador'
  | 'oculta_tecnico'
  | 'oculta_empresa_colab'
  | 'cliente_snapshot'
  | 'empresa_colaboradora_snapshot'
  | 'estado_peritaje'
>

// Lo que manejan los formularios: vehículo y reparación en un solo objeto, como
// siempre. La separación en dos tablas vive en lib/fichaReparacion.ts, no en la
// interfaz — así CamposDatosVehiculo y compañía no se enteran.
export type ReparacionFormulario = VehiculoCampos & ReparacionCampos

// Una reparación tal y como llega de la base de datos, con su vehículo unido.
// El vehículo llega embebido en la consulta, pero puede venir null: una
// reparación con vehiculo_id nulo (las hay) trae `vehiculos: null` en la
// respuesta, y el tipo tiene que decirlo para que nadie lo dé por hecho.
export type ReparacionConVehiculo = Reparacion & { vehiculos: Vehiculo | null }

// La misma, aplanada: lo que consumen las listas y los exportadores, que solo
// pintan datos y no necesitan saber de dónde sale cada campo.
export type ReparacionPlana = Reparacion & VehiculoCampos

// Sin vehículo, los campos del coche quedan vacíos en vez de reventar: una
// reparación huérfana debe poder listarse y contarse igual. Antes se leía
// `vehiculos.marca` a pelo y una sola fila sin coche tumbaba la pantalla entera
// (Estadísticas y Reparaciones) con un TypeError.
export function aplanar(fila: ReparacionConVehiculo): ReparacionPlana {
  const { vehiculos, ...reparacion } = fila
  return {
    ...reparacion,
    marca: vehiculos?.marca ?? null,
    modelo: vehiculos?.modelo ?? null,
    color: vehiculos?.color ?? null,
    matricula: vehiculos?.matricula ?? null,
    bastidor: vehiculos?.bastidor ?? null,
    pais: vehiculos?.pais ?? null,
    foto_frontal_url: vehiculos?.foto_frontal_url ?? null,
    foto_trasera_url: vehiculos?.foto_trasera_url ?? null,
    foto_bastidor_url: vehiculos?.foto_bastidor_url ?? null,
  }
}

export interface Campana {
  id: string
  nombre: string
  created_at: string
}

export interface Descuento {
  id: string
  nombre: string
  porcentaje: number
  creado_por: string
  created_at: string
}

export interface Servicio {
  id: string
  titulo: string
  descripcion: string | null
  precio: number
  creado_por: string
  created_at: string
}

export type ServicioFormulario = Pick<Servicio, 'titulo' | 'descripcion' | 'precio'>

export function servicioVacio(): ServicioFormulario {
  return { titulo: '', descripcion: null, precio: 0 }
}

export type EstadoColaboracion = 'pendiente' | 'confirmada' | 'rechazada'

export interface Colaboracion {
  id: string
  tecnico_id: string
  empresa_id: string
  estado: EstadoColaboracion
  created_at: string
}

export interface ColaboracionConContraparte {
  id: string
  estado: EstadoColaboracion
  created_at: string
  contraparte_id: string
  contraparte_nombre: string | null
  contraparte_nombre_comercial: string | null
  contraparte_nombre_fiscal: string | null
  contraparte_nombre_personal: string | null
  contraparte_logo_url: string | null
  contraparte_email: string
  soy_invitado: boolean
  // Comisión (%) de reparto de la contraparte (para autorrellenar su parte).
  contraparte_comision_pct: number
  // Rol de la contraparte ('tecnico' | 'empresa' | ...), para separar en la UI
  // los técnicos colaboradores de las empresas colaboradoras.
  contraparte_rol: Rol
  contraparte_telefono: string | null
  contraparte_persona_contacto: string | null
  // Solo para técnicos: si la empresa le deja editar sus presupuestos asignados.
  puede_editar_presupuestos: boolean
  // Si la empresa le deja crear/enviar presupuestos para ella.
  puede_crear_presupuestos: boolean
  // Cómo se asignan los presupuestos: 'manual' (la empresa asigna) o 'libre'
  // (el colaborador se autoasigna).
  modo_asignacion: 'manual' | 'libre'
  // Reparto de comisión pactado con ESTE colaborador. Es el que se usa por
  // defecto al crear un presupuesto suyo, salvo que el cliente traiga el suyo.
  comision_tecnico_pct: number
  comision_empresa_pct: number
  comision_taller_pct: number
}

export type CategoriaAdjunto = 'lateral_izquierdo' | 'lateral_derecho'

export interface Adjunto {
  id: string
  coche_id: string | null
  presupuesto_id: string | null
  archivo_url: string | null
  descripcion: string | null
  categoria: CategoriaAdjunto | null
  created_at: string
}

// Empresas y clientes comparten exactamente la misma estructura
export interface Entidad {
  id: string
  created_at: string
  nombre_fiscal: string | null
  nombre_comercial: string
  cif_nif: string | null
  direccion_fiscal: string | null
  datos_fiscales: DatosFiscales | null
  telefono: string | null
  email: string | null
  persona_contacto: string | null
  // Campaña por defecto: autorellena la campaña de presupuestos/reparaciones
  // hechos para esta entidad. Es texto, snapshot en el presupuesto/reparación.
  campana: string | null
  porcentaje: number
  // Reparto de comisión por cliente (deben sumar 100): lo que se lleva la
  // empresa, el cliente y el técnico/empresa colaboradora. Solo se edita en
  // clientes; en empresas queda a 0.
  comision_empresa_pct: number
  comision_cliente_pct: number
  comision_tecnico_pct: number
  // Cuenta de usuario Cliente atada a esta ficha de catálogo (solo clientes).
  // No es del formulario; lo gestiona la invitación. En empresas será undefined.
  usuario_id: string | null
}

export type EntidadFormulario = Omit<Entidad, 'id' | 'created_at' | 'usuario_id'>

// Origen de un presupuesto que se trabaja entre dos empresas:
//   'propio'          creado aquí (lo normal).
//   'importado_pdf'   Escenario 1: la Empresa 1 ya no participa.
//   'subcontrata_pdf' Escenario 1.5: la Empresa 1 existe pero no usa PDRTrack.
//   'colaboracion'    Escenario 2: ambas empresas usan PDRTrack.
export type OrigenPresupuesto = 'propio' | 'importado_pdf' | 'subcontrata_pdf' | 'colaboracion'

export type EstadoPresupuesto = 'esperando_aprobacion' | 'aprobado' | 'denegado'
export type EstadoPeritaje = 'pendiente' | 'aprobado' | 'rechazado'
export type EstadoTrabajo = 'en_reparacion' | 'reparado' | 'entregado'

export interface Presupuesto {
  id: string
  vehiculo_id: string
  // Cliente, empresa y campaña son del presupuesto: es para quien se hace, y es
  // lo que sale impreso en el PDF. La reparación los hereda al enlazar, pero
  // también puede elegirlos sola (presupuesto externo, sin nada que heredar).
  cliente_id: string | null
  // Usuario Cliente para quien es el presupuesto (lo ve en su pantalla reducida).
  cliente_usuario_id: string | null
  empresa_id: string | null
  campana: string | null
  tipo_trabajo: TipoTrabajo
  num_presupuesto: string
  estado: EstadoPresupuesto
  trabajo_estado: EstadoTrabajo | null
  esperando_piezas: boolean
  esperando_pintura: boolean
  tarifa_hora: number
  total_horas: number
  total_desmontaje: number
  // "Otros servicios": horas extra y su precio/hora. 0 en granizo/golpes.
  horas_extra: number
  precio_hora_extra: number
  total_presupuesto: number
  descuento_pct: number
  descuento_tipo: DescuentoTipo | null
  descuento_oficial_id: string | null
  descuento_oficial_pct: number
  total_facturar: number
  empresa_colaboradora_id: string | null
  // Técnicos colaboradores asignados al presupuesto: les da acceso de lectura.
  // La reparación los hereda. El segundo puede además hacer de desmontador.
  tecnico_colaborador_id: string | null
  segundo_tecnico_id: string | null
  segundo_tecnico_desmontador: boolean
  cliente_snapshot: Entidad | null
  empresa_colaboradora_snapshot: EmpresaColaboradoraSnapshot | null
  pdf_path: string | null
  // De dónde viene el presupuesto cuando lo trabaja otra empresa. Ver
  // src/lib/facturacion.ts: decide a quién se le factura.
  origen_tipo: OrigenPresupuesto
  // Escenario 1.5: ficha de catálogo de la Empresa 1 (la que subcontrata).
  empresa_origen_id: string | null
  comision_origen_pct: number
  // Ruta en Storage del PDF original importado (escenarios 1 y 1.5).
  pdf_origen_url: string | null
  observaciones: string | null
  // Snapshot del modo de comisión con el que se creó (ver ComisionModo).
  comision_pieza_modo: ComisionModo
  // Reparto de comisión (%) entre las 3 partes. Snapshot; se ve en la ficha,
  // nunca en el PDF. Ver src/lib/comisionReparto.ts.
  comision_tecnico_pct: number
  comision_empresa_pct: number
  comision_taller_pct: number
  creado_por: string
  created_at: string
}

export interface PresupuestoLinea {
  id: string
  presupuesto_id: string
  panel: string
  golpes_s: number
  golpes_m: number
  golpes_l: number
  golpes_xl: number
  factor_aluminum: boolean
  factor_push_to_paint: boolean
  factor_pegamento: boolean
  subtotal_panel: number
  // Golpes y colisiones (nulables; Granizo los deja a null)
  nivel: number | null
  tamano: TamanoGolpe | null
  clavado: boolean | null
  num_golpes: number | null
  acceso: Acceso | null
  desmontaje: string | null
  horas_adicionales: number | null
  precio_manual: number | null
  extra_aluminio: boolean | null
  extra_linea_nervio: string | null
  extra_gpr_only: boolean | null
  extra_solo_varilla: boolean | null
  extra_estirado: boolean | null
  extra_acceso_tecnico: boolean | null
  extra_doble_chapa: boolean | null
  extra_aislamiento_acustico: boolean | null
  extra_ptp: boolean | null
  rsv: boolean | null
  intensidad: string | null
  // Cambio de pieza: si es_cambio_pieza, la línea no tiene impactos; su precio es
  // pieza_coste × (1 + pieza_comision_pct/100), guardado en subtotal_panel.
  es_cambio_pieza: boolean | null
  pieza_coste: number | null
  pieza_comision_pct: number | null
  foto1_url: string | null
  foto2_url: string | null
  video_url: string | null
  // "Otros servicios": una línea = un servicio. subtotal_panel = cantidad × precio.
  es_servicio: boolean | null
  servicio_titulo: string | null
  servicio_descripcion: string | null
  servicio_cantidad: number | null
  servicio_precio_unitario: number | null
}

export function entidadVacia(): EntidadFormulario {
  return {
    nombre_fiscal: '',
    nombre_comercial: '',
    cif_nif: '',
    direccion_fiscal: '',
    datos_fiscales: null,
    telefono: '',
    email: '',
    persona_contacto: '',
    campana: null,
    porcentaje: 50,
    comision_empresa_pct: 0,
    comision_cliente_pct: 0,
    comision_tecnico_pct: 0,
  }
}

export function reparacionVacia(): ReparacionFormulario {
  return {
    // Ficha nueva: hoy, que es el caso normal (se apunta al terminar el coche).
    fecha_reparacion: hoyInputDate(),
    campana: '',
    empresa_id: null,
    empresa_colaboradora_id: null,
    cliente_id: null,
    perito_usuario_id: null,
    tecnico_colaborador_id: null,
    segundo_tecnico_id: null,
    segundo_tecnico_desmontador: false,
    comision_tecnico_pct: 0,
    comision_empresa_pct: 0,
    comision_taller_pct: 0,
    tipo_trabajo: 'Granizo',
    marca: '',
    modelo: '',
    pais: '',
    color: '',
    matricula: '',
    bastidor: '',
    horas_invertidas: null,
    num_presupuesto: null,
    precio_desmontaje: null,
    precio_total: null,
    desmontaje_propio: true,
    desmontado_por: '',
    observaciones: '',
    porcentaje: 50,
    facturado: false,
    num_factura: '',
    enviado: false,
    fecha_enviado: null,
    pagado: false,
    fecha_pagado: null,
    foto_frontal_url: null,
    foto_trasera_url: null,
    foto_bastidor_url: null,
    presupuesto_url: null,
    presupuesto_id: null,
  }
}
