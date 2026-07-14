// Exportación de la lista de coches a un archivo .xlsx (SheetJS)

import * as XLSX from 'xlsx'
import { calcularPrecioAFacturar, type Totales } from './calculo'
import { nombreConIncremento } from './nombreArchivo'
import type { ReparacionPlana, Entidad } from './tipos'

const CABECERAS = [
  'Campaña',
  'Empresa',
  'Cliente',
  'Tipo de trabajo',
  'Marca',
  'Modelo',
  'Color',
  'Matrícula',
  'Bastidor',
  'Horas invertidas',
  'Nº presupuesto',
  'Precio desmontaje',
  'Precio total',
  'Desmontaje propio',
  'Desmontado por',
  'Porcentaje',
  'Precio a facturar',
  'Facturado',
  'Nº factura',
  'Enviado',
  'Pagado',
  'Observaciones',
  'Total generado',
  'Total facturado',
  'Total cobrado',
  'Total por cobrar',
  'Total sin facturar',
]

function siNo(valor: boolean | null): string {
  return valor ? 'Sí' : 'No'
}

function mapaDeNombres(entidades: Entidad[]): Record<string, string> {
  return Object.fromEntries(entidades.map((e) => [e.id, e.nombre_comercial]))
}

export function exportarExcel(
  coches: ReparacionPlana[],
  totales: Totales,
  empresas: Entidad[],
  clientes: Entidad[],
  obtenerPrecio: (c: ReparacionPlana) => number | null = calcularPrecioAFacturar
) {
  const nombresEmpresas = mapaDeNombres(empresas)
  const nombresClientes = mapaDeNombres(clientes)

  const filas = coches.map((c) => [
    c.campana ?? '',
    (c.empresa_id && nombresEmpresas[c.empresa_id]) ?? '',
    (c.cliente_id && nombresClientes[c.cliente_id]) ?? '',
    c.tipo_trabajo,
    c.marca ?? '',
    c.modelo ?? '',
    c.color ?? '',
    c.matricula ?? '',
    c.bastidor ?? '',
    c.horas_invertidas ?? '',
    c.num_presupuesto ?? '',
    c.precio_desmontaje ?? '',
    c.precio_total ?? '',
    siNo(c.desmontaje_propio),
    c.desmontado_por ?? '',
    c.porcentaje,
    obtenerPrecio(c) ?? '',
    siNo(c.facturado),
    c.num_factura ?? '',
    siNo(c.enviado),
    siNo(c.pagado),
    c.observaciones ?? '',
  ])

  const filaTotales = [
    'TOTALES',
    ...Array(22).fill(''),
    totales.generado,
    totales.facturado,
    totales.cobrado,
    totales.porCobrar,
    totales.noFacturado,
  ]

  const hoja = XLSX.utils.aoa_to_sheet([CABECERAS, ...filas, filaTotales])
  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, hoja, 'Coches')

  const fecha = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(libro, nombreConIncremento(`gestion-de-temporada-${fecha}`, 'xlsx'))
}
