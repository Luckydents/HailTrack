import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatearEuros } from './calculo'
import { dataUrlDeRuta } from './imagenes'
import { parteDesdePerfil, type ParteFactura } from './facturacion'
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
  // Partes congeladas al emitir. Las facturas anteriores a esta función no las
  // tienen: se reconstruyen del perfil y de cliente_nombre.
  emisor_snapshot?: ParteFactura | null
  destinatario_snapshot?: ParteFactura | null
}

const ACENTO: [number, number, number] = [37, 99, 118]
const TEXTO: [number, number, number] = [30, 30, 40]
const SUAVE: [number, number, number] = [110, 118, 130]

const MARGEN = 14
// Dos columnas iguales con un canal de 10 mm: A4 útil = 210 - 2×14 = 182.
const ANCHO_COLUMNA = 86
const COLUMNA_DERECHA = MARGEN + ANCHO_COLUMNA + 10

function parteDeSnapshot(s: unknown): ParteFactura | null {
  if (!s || typeof s !== 'object') return null
  const p = s as Partial<ParteFactura>
  if (!p.nombre && !p.nombre_fiscal) return null
  return {
    nombre: p.nombre ?? '',
    nombre_fiscal: p.nombre_fiscal ?? null,
    cif_nif: p.cif_nif ?? null,
    direccion: Array.isArray(p.direccion) ? p.direccion : [],
    telefono: p.telefono ?? null,
    email: p.email ?? null,
  }
}

// Pinta un bloque (título + datos) en x, devuelve la Y donde termina.
function bloqueParte(doc: jsPDF, titulo: string, parte: ParteFactura | null, x: number, y: number): number {
  doc.setFontSize(8)
  doc.setTextColor(ACENTO[0], ACENTO[1], ACENTO[2])
  doc.text(titulo, x, y)
  y += 5

  doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  const nombre = parte?.nombre || parte?.nombre_fiscal || '—'
  for (const linea of doc.splitTextToSize(nombre, ANCHO_COLUMNA) as string[]) {
    doc.text(linea, x, y)
    y += 5
  }
  doc.setFont('helvetica', 'normal')

  doc.setFontSize(9)
  doc.setTextColor(SUAVE[0], SUAVE[1], SUAVE[2])
  const detalles = [
    // El nombre fiscal solo si aporta algo distinto al nombre ya impreso.
    parte?.nombre_fiscal && parte.nombre_fiscal !== nombre ? parte.nombre_fiscal : null,
    parte?.cif_nif ? `CIF/NIF: ${parte.cif_nif}` : null,
    ...(parte?.direccion ?? []),
    parte?.telefono ? `Tel: ${parte.telefono}` : null,
    parte?.email ?? null,
  ].filter((l): l is string => !!l && !!l.trim())

  for (const detalle of detalles) {
    for (const linea of doc.splitTextToSize(detalle, ANCHO_COLUMNA) as string[]) {
      doc.text(linea, x, y)
      y += 4.5
    }
  }

  doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
  return y
}

async function construir(
  factura: FacturaPdf,
  lineas: FacturaLineaPdf[],
  perfil: Profile | null
): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = 20

  // El logo se reduce a 400 px antes de embeberlo: jsPDF guarda los píxeles a
  // resolución completa y un logo enorme revienta la generación (ver
  // dataUrlDeRuta en ./imagenes).
  const logo = await dataUrlDeRuta(perfil?.logo_url ?? null, 400, 'image/png')
  if (logo) {
    try {
      // 13 mm: la mitad del tamaño anterior.
      doc.addImage(logo, MARGEN, y - 6, 13, 13)
    } catch {
      // Formato no soportado por jsPDF: se omite el logo, el resto sigue igual.
    }
    y += 12
  }

  // Número y fecha, los dos alineados a la derecha.
  doc.setTextColor(ACENTO[0], ACENTO[1], ACENTO[2])
  doc.setFontSize(18)
  doc.setFont('helvetica', 'bold')
  doc.text(`Factura ${factura.numero}`, 210 - MARGEN, y, { align: 'right' })
  doc.setFont('helvetica', 'normal')

  doc.setFontSize(10)
  doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
  doc.text(new Date(factura.fecha).toLocaleDateString('es-ES'), 210 - MARGEN, y + 6, {
    align: 'right',
  })
  y += 16

  // Dos bloques diferenciados: quién emite y quién recibe. Las facturas viejas
  // (sin snapshot) se reconstruyen del perfil y del nombre guardado.
  const emisor = parteDeSnapshot(factura.emisor_snapshot) ?? parteDesdePerfil(perfil)
  const destinatario =
    parteDeSnapshot(factura.destinatario_snapshot) ??
    (factura.cliente_nombre
      ? {
          nombre: factura.cliente_nombre,
          nombre_fiscal: null,
          cif_nif: null,
          direccion: [],
          telefono: null,
          email: null,
        }
      : null)

  const finEmisor = bloqueParte(doc, 'EMISOR', emisor, MARGEN, y)
  const finDestinatario = bloqueParte(doc, 'DESTINATARIO', destinatario, COLUMNA_DERECHA, y)
  y = Math.max(finEmisor, finDestinatario) + 6

  // Línea separadora: deja claro dónde acaban las partes y empieza el detalle.
  doc.setDrawColor(220, 224, 230)
  doc.line(MARGEN, y, 210 - MARGEN, y)
  y += 6

  autoTable(doc, {
    startY: y,
    margin: { left: MARGEN, right: MARGEN },
    head: [['Concepto', 'Cantidad', 'Precio', 'Subtotal']],
    body: lineas.map((l) => [
      l.concepto,
      String(l.cantidad),
      formatearEuros(l.precio_unitario),
      formatearEuros(l.subtotal),
    ]),
    styles: { fontSize: 9, textColor: TEXTO, cellPadding: 2.5 },
    headStyles: { fillColor: ACENTO, textColor: [255, 255, 255] },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { cellWidth: 22, halign: 'right' },
      2: { cellWidth: 28, halign: 'right' },
      3: { cellWidth: 30, halign: 'right' },
    },
  })

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8

  // Totales alineados a la derecha, bajo la columna de subtotales.
  const xTotales = 210 - MARGEN
  doc.setFontSize(10)
  doc.text(`Base: ${formatearEuros(factura.total_base)}`, xTotales, y, { align: 'right' })
  y += 6
  doc.text(
    `Impuestos (${factura.impuestos_pct}%): ${formatearEuros(factura.total - factura.total_base)}`,
    xTotales,
    y,
    { align: 'right' }
  )
  y += 8
  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(ACENTO[0], ACENTO[1], ACENTO[2])
  doc.text(`TOTAL: ${formatearEuros(factura.total)}`, xTotales, y, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
  y += 12

  doc.setFontSize(9)
  if (factura.cuenta_bancaria) {
    doc.text(`Cuenta: ${factura.cuenta_bancaria}`, MARGEN, y)
    y += 6
  }
  if (factura.notas) {
    for (const linea of doc.splitTextToSize(factura.notas, 210 - MARGEN * 2) as string[]) {
      doc.text(linea, MARGEN, y)
      y += 5
    }
  }

  return doc
}

export async function descargarFacturaPdf(
  factura: FacturaPdf,
  lineas: FacturaLineaPdf[],
  perfil: Profile | null
): Promise<void> {
  ;(await construir(factura, lineas, perfil)).save(`${factura.numero}.pdf`)
}

export async function previsualizarFacturaPdf(
  factura: FacturaPdf,
  lineas: FacturaLineaPdf[],
  perfil: Profile | null
): Promise<string> {
  return (await construir(factura, lineas, perfil)).output('bloburl').toString()
}

export async function archivoFacturaPdf(
  factura: FacturaPdf,
  lineas: FacturaLineaPdf[],
  perfil: Profile | null
): Promise<File> {
  const blob = (await construir(factura, lineas, perfil)).output('blob')
  return new File([blob], `${factura.numero}.pdf`, { type: 'application/pdf' })
}
