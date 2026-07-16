// Exportación de coches seleccionados a PDF (plantilla simple, ver ESPECIFICACIÓN — Punto 9)

import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { calcularPrecioAFacturar, formatearEuros, type Totales } from './calculo'
import { nombreConIncremento } from './nombreArchivo'
import type { ReparacionPlana, Entidad } from './tipos'

function mapaDeNombres(entidades: Entidad[]): Record<string, string> {
  return Object.fromEntries(entidades.map((e) => [e.id, e.nombre_comercial]))
}

function siNo(valor: boolean | null): string {
  return valor ? 'Sí' : 'No'
}

function construirPdfReparaciones(
  coches: ReparacionPlana[],
  totales: Totales,
  empresas: Entidad[],
  clientes: Entidad[],
  obtenerPrecio: (c: ReparacionPlana) => number | null
): jsPDF {
  const nombresEmpresas = mapaDeNombres(empresas)
  const nombresClientes = mapaDeNombres(clientes)

  const doc = new jsPDF({ orientation: 'landscape' })
  doc.setFontSize(14)
  doc.text('Gestión de temporada', 14, 15)

  autoTable(doc, {
    startY: 22,
    head: [
      [
        'Matrícula',
        'Campaña',
        'Empresa',
        'Cliente',
        'Marca',
        'Modelo',
        'Precio a facturar',
        'Facturado',
        'Enviado',
        'Pagado',
        'Nº factura',
      ],
    ],
    body: coches.map((c) => [
      c.matricula ?? '',
      c.campana ?? '',
      (c.empresa_id && nombresEmpresas[c.empresa_id]) ?? '',
      (c.cliente_id && nombresClientes[c.cliente_id]) ?? '',
      c.marca ?? '',
      c.modelo ?? '',
      formatearEuros(obtenerPrecio(c)),
      siNo(c.facturado),
      siNo(c.enviado),
      siNo(c.pagado),
      c.num_factura ?? '',
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [124, 58, 237] },
  })

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  doc.setFontSize(10)
  doc.text(`Total generado: ${formatearEuros(totales.generado)}`, 14, finalY)
  doc.text(`Total facturado: ${formatearEuros(totales.facturado)}`, 14, finalY + 6)
  doc.text(`Total cobrado: ${formatearEuros(totales.cobrado)}`, 14, finalY + 12)
  doc.text(`Total por cobrar: ${formatearEuros(totales.porCobrar)}`, 110, finalY)
  doc.text(`Total sin facturar: ${formatearEuros(totales.noFacturado)}`, 110, finalY + 6)

  return doc
}

function nombrePdf(): string {
  const fecha = new Date().toISOString().slice(0, 10)
  return nombreConIncremento(`gestion-de-temporada-${fecha}`, 'pdf')
}

export function exportarPDF(
  coches: ReparacionPlana[],
  totales: Totales,
  empresas: Entidad[],
  clientes: Entidad[],
  obtenerPrecio: (c: ReparacionPlana) => number | null = calcularPrecioAFacturar
) {
  const doc = construirPdfReparaciones(coches, totales, empresas, clientes, obtenerPrecio)
  doc.save(nombrePdf())
}

// Genera el PDF como File, para compartirlo con la hoja nativa del sistema
// (navigator.share necesita un File, no una blob URL).
export function archivoPdfReparaciones(
  coches: ReparacionPlana[],
  totales: Totales,
  empresas: Entidad[],
  clientes: Entidad[],
  obtenerPrecio: (c: ReparacionPlana) => number | null = calcularPrecioAFacturar
): File {
  const doc = construirPdfReparaciones(coches, totales, empresas, clientes, obtenerPrecio)
  const blob = doc.output('blob') as Blob
  return new File([blob], nombrePdf(), { type: 'application/pdf' })
}
