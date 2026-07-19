import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatearEuros } from './calculo'
import type { Profile } from './tipos'

export interface FacturaLineaPdf {
  concepto: string
  cantidad: number
  precio_unitario: number
  subtotal: number
}

export interface FacturaPdf {
  numero: string
  fecha: string
  estado: string
  cliente_nombre: string | null
  impuestos_pct: number
  total_base: number
  total: number
  cuenta_bancaria: string | null
  notas: string | null
}

const ACENTO: [number, number, number] = [37, 99, 118]
const TEXTO: [number, number, number] = [30, 30, 40]

function construir(
  factura: FacturaPdf,
  lineas: FacturaLineaPdf[],
  perfil: Profile | null
): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const margen = 14
  let y = 20

  doc.setTextColor(ACENTO[0], ACENTO[1], ACENTO[2])
  doc.setFontSize(18)
  doc.text(`Factura ${factura.numero}`, margen, y)
  y += 8

  doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
  doc.setFontSize(10)
  doc.text(new Date(factura.fecha).toLocaleDateString('es-ES'), margen, y)
  y += 8

  if (perfil?.nombre_fiscal) {
    doc.setFont('helvetica', 'bold')
    doc.text(perfil.nombre_fiscal, margen, y)
    doc.setFont('helvetica', 'normal')
    y += 6
  }

  if (factura.cliente_nombre) {
    doc.setTextColor(ACENTO[0], ACENTO[1], ACENTO[2])
    doc.text('CLIENTE', 130, 36)
    doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
    doc.text(factura.cliente_nombre, 130, 42)
  }

  y += 4
  autoTable(doc, {
    startY: y,
    margin: { left: margen, right: margen },
    head: [['Concepto', 'Cantidad', 'Precio', 'Subtotal']],
    body: lineas.map((l) => [
      l.concepto,
      String(l.cantidad),
      formatearEuros(l.precio_unitario),
      formatearEuros(l.subtotal),
    ]),
    styles: { fontSize: 9, textColor: TEXTO },
    headStyles: { fillColor: ACENTO, textColor: [255, 255, 255] },
  })

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8

  doc.setFontSize(10)
  doc.text(`Base: ${formatearEuros(factura.total_base)}`, margen, y)
  y += 6
  doc.text(
    `Impuestos (${factura.impuestos_pct}%): ${formatearEuros(factura.total - factura.total_base)}`,
    margen,
    y
  )
  y += 8
  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.text(`TOTAL: ${formatearEuros(factura.total)}`, margen, y)
  doc.setFont('helvetica', 'normal')
  y += 10

  doc.setFontSize(9)
  if (factura.cuenta_bancaria) {
    doc.text(`Cuenta: ${factura.cuenta_bancaria}`, margen, y)
    y += 6
  }
  if (factura.notas) {
    doc.text(factura.notas, margen, y)
  }

  return doc
}

export function descargarFacturaPdf(
  factura: FacturaPdf,
  lineas: FacturaLineaPdf[],
  perfil: Profile | null
) {
  construir(factura, lineas, perfil).save(`${factura.numero}.pdf`)
}

export function previsualizarFacturaPdf(
  factura: FacturaPdf,
  lineas: FacturaLineaPdf[],
  perfil: Profile | null
): string {
  return construir(factura, lineas, perfil).output('bloburl').toString()
}

export function archivoFacturaPdf(
  factura: FacturaPdf,
  lineas: FacturaLineaPdf[],
  perfil: Profile | null
): File {
  const blob = construir(factura, lineas, perfil).output('blob')
  return new File([blob], `${factura.numero}.pdf`, { type: 'application/pdf' })
}
