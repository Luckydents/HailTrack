// Tipos que reflejan la estructura de las tablas en Supabase (ver ESPECIFICACIÓN, sección 4)

export type TipoTrabajo = 'Granizo' | 'Golpe de parking' | 'Colisión'

export type Rol = 'tecnico' | 'empresa' | 'admin' | 'comercial' | 'perito' | 'taller'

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
  logo_url: string | null
  tarifa_hora: number
  factor_aluminum: number
  factor_push_to_paint: number
  factor_pegamento: number
  impuestos_pct: number
  tema: Tema
  created_at: string
}

export interface Reparacion {
  id: string
  created_at: string

  campana: string | null
  empresa_id: string | null
  empresa_colaboradora_id: string | null
  cliente_id: string | null
  tipo_trabajo: TipoTrabajo

  marca: string | null
  modelo: string | null
  color: string | null
  matricula: string | null
  bastidor: string | null

  horas_invertidas: number | null

  num_presupuesto: string | null
  precio_desmontaje: number | null
  precio_total: number | null

  desmontaje_propio: boolean | null
  desmontado_por: string | null
  observaciones: string | null

  porcentaje: number

  facturado: boolean
  num_factura: string | null
  enviado: boolean
  fecha_enviado: string | null
  pagado: boolean
  fecha_pagado: string | null

  foto_frontal_url: string | null
  foto_trasera_url: string | null
  foto_bastidor_url: string | null
  presupuesto_url: string | null

  es_reparacion_activa: boolean
}

// Campos que rellena Pau al crear o editar una reparación a mano (sin id/created_at, que son automáticos)
export type ReparacionFormulario = Omit<Reparacion, 'id' | 'created_at'>

export interface Campana {
  id: string
  nombre: string
  created_at: string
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
  contraparte_email: string
}

export type CategoriaAdjunto = 'lateral_izquierdo' | 'lateral_derecho'

export interface Adjunto {
  id: string
  coche_id: string | null
  presupuesto_id: string | null
  archivo_url: string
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
  porcentaje: number
}

export type EntidadFormulario = Omit<Entidad, 'id' | 'created_at'>

export type EstadoPresupuesto = 'esperando_aprobacion' | 'aprobado' | 'denegado'
export type EstadoTrabajo = 'en_reparacion' | 'reparado' | 'entregado'

export interface Presupuesto {
  id: string
  coche_id: string
  num_presupuesto: string
  estado: EstadoPresupuesto
  trabajo_estado: EstadoTrabajo | null
  esperando_piezas: boolean
  esperando_pintura: boolean
  tarifa_hora: number
  total_horas: number
  total_desmontaje: number
  total_presupuesto: number
  descuento_pct: number
  total_facturar: number
  empresa_colaboradora_id: string | null
  observaciones: string | null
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
    porcentaje: 50,
  }
}

export function reparacionVacia(): ReparacionFormulario {
  return {
    campana: '',
    empresa_id: null,
    empresa_colaboradora_id: null,
    cliente_id: null,
    tipo_trabajo: 'Granizo',
    marca: '',
    modelo: '',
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
    es_reparacion_activa: true,
  }
}
