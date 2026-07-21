// Exportación de un presupuesto a PDF (layout vertical, HAILTRACK-GO-LIVE.md sección 3).
// A diferencia del mockup ASCII (que solo lista S/M/L), la tabla incluye también
// XL y el subtotal por panel: la matriz de precios sí distingue XL y omitirlo
// dejaría el desglose incompleto para el lector.

import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatearEuros } from './calculo'
import { etiquetaDesmontaje, precioDesmontaje, type DesmontajeNivel } from './precioGolpes'
import { urlFirmada } from './storage'
import { reducirADataUrl } from './imagenes'
import {
  etiquetaEstadoPieza,
  agregarPorPanel,
  ESTADO_PIEZA_COLOR,
  ESTADO_PIEZA_ETIQUETA,
  type EstadoPieza,
} from './estadoPieza'
import {
  DISPLAY as ESQUEMA_DISPLAY,
  ESQUEMA_VIEWBOX,
  ESQUEMA_CAR,
  ESQUEMA_GRIS,
  ESQUEMA_RADIO,
} from '../components/EsquemaCoche'
import cocheModelo from '../assets/coche-modelo.png'
import type {
  Vehiculo,
  Entidad,
  Presupuesto,
  PresupuestoLinea,
  Profile,
  ComisionModo,
} from './tipos'

// `empresa` (la fila de la tabla empresas del coche) no se usa en el PDF:
// los datos fiscales que se muestran son los del perfil que crea el
// presupuesto (perfilCreador.datos_fiscales), no los de la empresa cliente.

// Los mismos tokens que la app (src/index.css, tema claro): el PDF es la cara
// que ve el cliente y no puede ir con la paleta vieja.
const ACENTO: [number, number, number] = [15, 123, 138] // --accent  #0f7b8a
const TEXTO: [number, number, number] = [22, 23, 26] // --text    #16171a
const TEXTO_SUAVE: [number, number, number] = [95, 97, 105] // --text-suave
const TEXTO_TENUE: [number, number, number] = [154, 157, 165] // --text-muted
const BORDE: [number, number, number] = [230, 230, 233] // --border

const ETIQUETAS_ESTADO: Record<string, string> = {
  esperando_aprobacion: 'Esperando aprobación',
  aprobado: 'Aprobado',
  denegado: 'Denegado',
  en_reparacion: 'En reparación',
  reparado: 'Reparado',
  entregado: 'Entregado',
}

function etiquetaEstado(estado: string): string {
  return ETIQUETAS_ESTADO[estado] ?? estado
}

function factoresAbreviados(l: PresupuestoLinea): string {
  const partes: string[] = []
  if (l.factor_aluminum) partes.push('ALU')
  if (l.factor_push_to_paint) partes.push('PTP')
  if (l.factor_pegamento) partes.push('GPR')
  if (l.rsv) partes.push('RSV')
  return partes.join(' ')
}

// Nombres de los extras técnicos activos de una línea (incluida la intensidad),
// sin porcentajes ni importes: es lo que ve el cliente en el PDF.
function nombresExtras(l: PresupuestoLinea): string {
  const partes: string[] = []
  if (l.extra_aluminio) partes.push('ALU')
  if (l.extra_linea_nervio) partes.push(`Línea/nervio ${l.extra_linea_nervio}`)
  if (l.extra_gpr_only) partes.push('GPR only')
  if (l.extra_solo_varilla) partes.push('Solo varilla')
  if (l.extra_estirado) partes.push('Estirado')
  if (l.extra_acceso_tecnico) partes.push('Acceso técnico')
  if (l.extra_doble_chapa) partes.push('Doble chapa/refuerzo')
  if (l.extra_aislamiento_acustico) partes.push('Aislamiento acústico')
  if (l.extra_ptp) partes.push('PTP')
  if (l.rsv) partes.push('RSV')
  if (l.intensidad === 'clavado') partes.push('Clavado')
  if (l.intensidad === 'dificultad_extraordinaria') partes.push('Dificultad extraordinaria')
  return partes.join(', ')
}

// Cambio de pieza en el desglose. Modo 'incluida' = una línea con el total;
// 'aparte' = dos líneas (coste de la pieza + comisión de gestión). Las columnas
// varían entre granizo (Panel/S/M/L/XL/Factor/Subtotal) y golpes
// (Pieza/Nivel/Tamaño/Extras/Desmontaje/Subtotal).
function filasCambioPiezaGranizo(l: PresupuestoLinea, modo: ComisionModo): string[][] {
  const coste = l.pieza_coste ?? 0
  const comision = l.subtotal_panel - coste
  if (modo === 'aparte') {
    return [
      [l.panel, 'CAMBIO', '', '', '', '', 'Pieza', formatearEuros(coste)],
      [`${l.panel} · gestión`, 'CAMBIO', '', '', '', '', 'Comisión', formatearEuros(comision)],
    ]
  }
  return [[l.panel, 'CAMBIO', '', '', '', '', 'Cambio de pieza', formatearEuros(l.subtotal_panel)]]
}

function filasCambioPiezaGolpes(l: PresupuestoLinea, modo: ComisionModo): string[][] {
  const coste = l.pieza_coste ?? 0
  const comision = l.subtotal_panel - coste
  if (modo === 'aparte') {
    return [
      [l.panel, 'CAMBIO', '', 'Pieza', '', '', formatearEuros(coste)],
      [`${l.panel} · gestión`, 'CAMBIO', '', 'Comisión', '', '', formatearEuros(comision)],
    ]
  }
  return [[l.panel, 'CAMBIO', '', 'Cambio de pieza', '', '', formatearEuros(l.subtotal_panel)]]
}

// El desmontaje sí muestra su precio en el PDF.
function desmontajeConPrecio(desmontaje: string | null): string {
  if (!desmontaje || desmontaje === 'ninguno') return ''
  const precio = precioDesmontaje(desmontaje as DesmontajeNivel)
  return `${etiquetaDesmontaje(desmontaje)} (${formatearEuros(precio)})`
}

function hexARgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

// Carga la imagen cenital del coche como dataURL (PNG, conserva transparencia)
// para incrustarla en el PDF. Null si falla (se omite la imagen).
async function cocheDataUrl(): Promise<string | null> {
  try {
    const blob = await (await fetch(cocheModelo)).blob()
    return await reducirADataUrl(blob, 700, 'image/png')
  } catch {
    return null
  }
}

// Dibuja el esquema del coche (misma imagen y layout que el componente
// EsquemaCoche): la foto cenital del coche + un indicador por pieza (color e
// impactos si tiene daño, gris con 0 si no) con líneas a su zona. Devuelve la
// nueva posición vertical.
function dibujarEsquemaCoche(
  doc: jsPDF,
  lineas: PresupuestoLinea[],
  x: number,
  y: number,
  carDataUrl: string | null
): number {
  const agregados = agregarPorPanel(lineas)
  if (agregados.length === 0) return y

  const dano = new Map(agregados.map((a) => [a.panel, a]))
  const s = 0.18 // escala viewBox -> mm
  const VB = ESQUEMA_VIEWBOX
  const mx = (vx: number) => x + (vx - VB.x) * s
  const my = (vy: number) => y + (vy - VB.y) * s

  if (carDataUrl) {
    try {
      doc.addImage(
        carDataUrl,
        'PNG',
        mx(ESQUEMA_CAR.x),
        my(ESQUEMA_CAR.y),
        ESQUEMA_CAR.w * s,
        ESQUEMA_CAR.h * s
      )
    } catch {
      /* sin imagen */
    }
  }

  const rC = ESQUEMA_RADIO * s
  for (const p of ESQUEMA_DISPLAY) {
    const ag = dano.get(p.nombre)
    const [r, g, b] = hexARgb(ag ? ESTADO_PIEZA_COLOR[ag.estado] : ESQUEMA_GRIS)
    if (p.ax != null && p.ay != null) {
      doc.setDrawColor(150, 155, 165)
      doc.setLineWidth(0.2)
      doc.line(mx(p.cx), my(p.cy), mx(p.ax), my(p.ay))
    }
    doc.setFillColor(r, g, b)
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.2)
    doc.circle(mx(p.cx), my(p.cy), rC, 'FD')
    if (ag) doc.setTextColor(20, 20, 25)
    else doc.setTextColor(235, 238, 243)
    doc.setFontSize(6)
    doc.text(String(ag ? ag.impactos : 0), mx(p.cx), my(p.cy) + 0.9, { align: 'center' })
  }

  // Leyenda en 2x2 bajo el coche, para que quepa dentro de su ancho.
  const leyenda: EstadoPieza[] = ['salvar', 'rsv', 'ptp', 'cambio']
  const yLeg = y + VB.h * s + 3
  const colW = (VB.w * s) / 2
  doc.setFontSize(6.5)
  leyenda.forEach((e, i) => {
    const lx = x + (i % 2) * colW
    const ly = yLeg + Math.floor(i / 2) * 4.5
    const [r, g, b] = hexARgb(ESTADO_PIEZA_COLOR[e])
    doc.setFillColor(r, g, b)
    doc.circle(lx + 1.2, ly - 1, 1.2, 'F')
    doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
    doc.text(ESTADO_PIEZA_ETIQUETA[e], lx + 3.4, ly)
  })

  doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
  return yLeg + 4.5 + 3
}

function etiquetaTamano(tamano: string | null): string {
  switch (tamano) {
    case 'pequeno':
      return 'Pequeño'
    case 'mediano':
      return 'Mediano'
    case 'grande':
      return 'Grande'
    case 'muy_grande':
      return 'Muy grande'
    default:
      return ''
  }
}

function lineasDireccion(datosFiscales: Profile['datos_fiscales']): string[] {
  if (!datosFiscales) return []
  const { calle, codigo_postal, ciudad, provincia, pais } = datosFiscales
  const lineas: string[] = []
  if (calle) lineas.push(calle)
  const cpCiudad = [codigo_postal, ciudad].filter(Boolean).join(' ')
  if (cpCiudad) lineas.push(cpCiudad)
  const provinciaPais = [provincia, pais].filter(Boolean).join(', ')
  if (provinciaPais) lineas.push(provinciaPais)
  return lineas
}

// jsPDF embebe las imágenes a su resolución completa: el tamaño en mm de
// addImage solo escala el dibujo, no los píxeles almacenados. Una imagen de
// muchos megapíxeles genera un stream de píxeles crudos que supera el límite de
// longitud de string de V8 y revienta la generación (RangeError: Invalid string
// length), llegando a tumbar la pestaña. Por eso se reduce antes de embeber (ver
// reducirADataUrl en ./imagenes).
async function dataUrlDeRuta(
  ruta: string | null,
  maxLado = 1600,
  tipo: 'image/jpeg' | 'image/png' = 'image/jpeg'
): Promise<string | null> {
  const url = await urlFirmada(ruta)
  if (!url) return null
  try {
    const respuesta = await fetch(url)
    const blob = await respuesta.blob()
    return await reducirADataUrl(blob, maxLado, tipo)
  } catch {
    // Cualquier fallo (imagen corrupta, sin memoria al decodificar...): se omite
    // la imagen y el PDF se genera sin ella, mejor que colgar la pestaña.
    return null
  }
}

type DatosVehiculo = Pick<Vehiculo, 'marca' | 'modelo' | 'matricula' | 'color'>

async function construirPresupuestoPdf(
  presupuesto: Presupuesto,
  lineas: PresupuestoLinea[],
  coche: DatosVehiculo,
  cliente: Entidad | null,
  perfilCreador: Profile | null,
  vistaCliente: boolean
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const margen = 16
  let y = 16

  const logoDataUrl = !vistaCliente
    ? await dataUrlDeRuta(perfilCreador?.logo_url ?? null, 400, 'image/png')
    : null
  const cocheImg = await cocheDataUrl()
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, margen, y, 28, 28)
    } catch {
      // Formato de imagen no soportado por jsPDF: se omite el logo, el resto del PDF sigue igual.
    }
    y += 32
  }

  doc.setTextColor(...TEXTO)
  doc.setFontSize(18)
  doc.setFont('helvetica', 'bold')
  doc.text(`Presupuesto ${presupuesto.num_presupuesto}`, margen, y)
  y += 7
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...TEXTO_SUAVE)
  doc.text(new Date(presupuesto.created_at).toLocaleDateString('es-ES'), margen, y)
  y += 8

  function seccion(titulo: string, x = margen, yPos = y) {
    doc.setFontSize(10)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...ACENTO)
    doc.text(titulo.toUpperCase(), x, yPos)
    yPos += 5
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...TEXTO)
    doc.setFontSize(11)
    return yPos
  }

  // Dos columnas: datos fiscales de quien crea el presupuesto a la
  // izquierda, datos del cliente (a quién se le envía) a la derecha.
  const xIzq = margen
  const xDer = 110
  let yIzq = y
  let yDer = y

  const direccionCreador = lineasDireccion(perfilCreador?.datos_fiscales ?? null)
  if (!vistaCliente && (perfilCreador?.nombre_fiscal || direccionCreador.length > 0)) {
    yIzq = seccion('Datos fiscales', xIzq, yIzq)
    if (perfilCreador?.mostrar_nombre_comercial && perfilCreador?.nombre_comercial) {
      doc.setFont('helvetica', 'bold')
      doc.text(perfilCreador.nombre_comercial, xIzq, yIzq)
      doc.setFont('helvetica', 'normal')
      yIzq += 5
    }
    if (perfilCreador?.nombre_fiscal) {
      doc.text(perfilCreador.nombre_fiscal, xIzq, yIzq)
      yIzq += 5
    }
    for (const linea of direccionCreador) {
      doc.text(linea, xIzq, yIzq)
      yIzq += 5
    }
  }

  if (cliente) {
    yDer = seccion('Cliente', xDer, yDer)
    doc.text(cliente.nombre_comercial, xDer, yDer)
    yDer += 5
    for (const linea of lineasDireccion(cliente.datos_fiscales)) {
      doc.text(linea, xDer, yDer)
      yDer += 5
    }
    if (cliente.telefono) {
      doc.text(`Tel: ${cliente.telefono}`, xDer, yDer)
      yDer += 5
    }
    if (cliente.email) {
      doc.text(cliente.email, xDer, yDer)
      yDer += 5
    }
    if (cliente.cif_nif) {
      doc.text(cliente.cif_nif, xDer, yDer)
      yDer += 5
    }
  }

  y = Math.max(yIzq, yDer) + 3

  const esGranizo = presupuesto.tipo_trabajo === 'Granizo'
  const esOtrosServicios = presupuesto.tipo_trabajo === 'Otros servicios'

  // Esquema del coche a la DERECHA, junto a los datos del vehículo y el desglose.
  // (No aplica a "Otros servicios".)
  let cocheBottom = y
  if (!esOtrosServicios) {
    const schemeW = ESQUEMA_VIEWBOX.w * 0.18
    const xCoche = doc.internal.pageSize.getWidth() - margen - schemeW
    cocheBottom = dibujarEsquemaCoche(doc, lineas, xCoche, y, cocheImg)
  }

  y = seccion('Vehículo')
  doc.text(`${coche.marca ?? ''} ${coche.modelo ?? ''}`.trim() || '—', margen, y)
  y += 5
  if (coche.matricula) {
    doc.text(`Matrícula: ${coche.matricula}`, margen, y)
    y += 5
  }
  if (coche.color) {
    doc.text(`Color: ${coche.color}`, margen, y)
    y += 5
  }
  y += 3

  y = seccion('Desglose')
  // La tabla del desglose empieza por debajo del coche (que va a la derecha).
  y = Math.max(y, cocheBottom) + 2

  const modoComision = presupuesto.comision_pieza_modo

  if (esOtrosServicios) {
    autoTable(doc, {
      startY: y,
      margin: { left: margen, right: margen },
      head: [['Servicio', 'Descripción', 'Cantidad', 'Precio', 'Subtotal']],
      body: [
        ...lineas.map((l) => [
          l.servicio_titulo ?? l.panel,
          l.servicio_descripcion ?? '',
          String(l.servicio_cantidad ?? ''),
          formatearEuros(l.servicio_precio_unitario ?? 0),
          formatearEuros(l.subtotal_panel),
        ]),
        ...(presupuesto.horas_extra > 0
          ? [[
              'Horas extra',
              '',
              String(presupuesto.horas_extra),
              formatearEuros(presupuesto.precio_hora_extra),
              formatearEuros(presupuesto.horas_extra * presupuesto.precio_hora_extra),
            ]]
          : []),
      ],
      styles: { fontSize: 8, textColor: TEXTO, lineColor: BORDE },
      headStyles: { fillColor: ACENTO, textColor: [255, 255, 255] },
    })
  } else if (esGranizo) {
    autoTable(doc, {
      startY: y,
      margin: { left: margen, right: margen },
      head: [['Panel', 'Estado', 'S', 'M', 'L', 'XL', 'Factor', 'Subtotal']],
      body: lineas.flatMap((l) =>
        l.es_cambio_pieza
          ? filasCambioPiezaGranizo(l, modoComision)
          : [
              [
                l.panel,
                etiquetaEstadoPieza(l),
                l.golpes_s || '',
                l.golpes_m || '',
                l.golpes_l || '',
                l.golpes_xl || '',
                factoresAbreviados(l),
                formatearEuros(l.subtotal_panel),
              ],
            ]
      ),
      styles: { fontSize: 8, textColor: TEXTO, lineColor: BORDE },
      headStyles: { fillColor: ACENTO, textColor: [255, 255, 255] },
    })
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margen, right: margen },
      head: [['Pieza', 'Estado', 'Nivel', 'Tamaño', 'Extras técnicos', 'Desmontaje', 'Subtotal']],
      body: lineas.flatMap((l) =>
        l.es_cambio_pieza
          ? filasCambioPiezaGolpes(l, modoComision)
          : [
              [
                l.panel,
                etiquetaEstadoPieza(l),
                l.nivel != null ? `N${l.nivel}` : '',
                etiquetaTamano(l.tamano),
                nombresExtras(l),
                desmontajeConPrecio(l.desmontaje),
                formatearEuros(l.subtotal_panel),
              ],
            ]
      ),
      styles: { fontSize: 8, textColor: TEXTO, lineColor: BORDE },
      headStyles: { fillColor: ACENTO, textColor: [255, 255, 255] },
    })
  }

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8

  if (presupuesto.total_desmontaje > 0) {
    doc.setFontSize(10)
    doc.text(`Desmontaje: ${formatearEuros(presupuesto.total_desmontaje)}`, margen, y)
    y += 7
  }

  const descuentoPctTotal = presupuesto.descuento_pct + presupuesto.descuento_oficial_pct
  if (descuentoPctTotal > 0) {
    const bruto = presupuesto.total_presupuesto + presupuesto.total_desmontaje
    const importeDescuento = bruto * (descuentoPctTotal / 100)
    doc.setFontSize(10)
    doc.setTextColor(...TEXTO_SUAVE)
    doc.text(
      `Descuento (${descuentoPctTotal}%): -${formatearEuros(importeDescuento)}`,
      margen,
      y
    )
    y += 7
  }

  // La tarifa por hora no aparece en el PDF: es un dato interno de cómo se
  // calcula el precio, no algo que el destinatario deba leer.

  const impuestosPct = perfilCreador?.impuestos_pct ?? 0
  const importeImpuestos = presupuesto.total_facturar * (impuestosPct / 100)
  const totalConImpuestos = presupuesto.total_facturar + importeImpuestos

  if (impuestosPct > 0) {
    doc.setFontSize(10)
    doc.setTextColor(...TEXTO_SUAVE)
    doc.text(`Subtotal: ${formatearEuros(presupuesto.total_facturar)}`, margen, y)
    y += 6
    doc.text(`Impuestos (${impuestosPct}%): ${formatearEuros(importeImpuestos)}`, margen, y)
    y += 7
  }

  doc.setDrawColor(...BORDE)
  doc.line(margen, y, 210 - margen, y)
  y += 8

  doc.setFontSize(12)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...TEXTO)
  doc.text('TOTAL A FACTURAR', margen, y)
  doc.setFontSize(18)
  doc.setTextColor(...ACENTO)
  doc.text(formatearEuros(totalConImpuestos), margen, y + 8)
  y += 18

  // "Creado por" no va en el PDF: al destinatario no le dice nada. Vive en la
  // ficha de presupuesto, dentro de la app, que es donde importa.
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...TEXTO_SUAVE)
  doc.text(`Estado: ${etiquetaEstado(presupuesto.estado)}`, margen, y)
  y += 10

  // Fotos por pieza: cada foto lleva encima el nombre de la pieza.
  const lineasConFotos = lineas.filter((l) => l.foto1_url || l.foto2_url)
  if (lineasConFotos.length > 0) {
    doc.addPage()
    let yf = seccion('Fotos', margen, 16)
    const anchoFoto = 82
    const altoFoto = 60
    for (const l of lineasConFotos) {
      const rutas = [l.foto1_url, l.foto2_url].filter((r): r is string => !!r)
      if (yf + 6 + altoFoto > 285) {
        doc.addPage()
        yf = 16
      }
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(11)
      doc.setTextColor(...TEXTO)
      doc.text(l.panel, margen, yf)
      yf += 5
      let x = margen
      for (const ruta of rutas) {
        const dataUrl = await dataUrlDeRuta(ruta)
        if (dataUrl) {
          try {
            doc.addImage(dataUrl, x, yf, anchoFoto, altoFoto)
          } catch {
            // Formato no soportado: se omite esa foto.
          }
        }
        x += anchoFoto + 6
      }
      yf += altoFoto + 10
    }
  }

  doc.setFontSize(8)
  doc.setTextColor(...TEXTO_TENUE)
  doc.text('HailTrack © 2026', margen, 287)

  return doc
}

function nombreArchivo(presupuesto: Presupuesto, vistaCliente: boolean): string {
  const fecha = presupuesto.created_at.slice(0, 10)
  return `${presupuesto.num_presupuesto}-${fecha}${vistaCliente ? '-cliente' : ''}.pdf`
}

export async function exportarPresupuestoPdf(
  presupuesto: Presupuesto,
  lineas: PresupuestoLinea[],
  coche: DatosVehiculo,
  cliente: Entidad | null,
  perfilCreador: Profile | null,
  vistaCliente: boolean
) {
  const doc = await construirPresupuestoPdf(presupuesto, lineas, coche, cliente, perfilCreador, vistaCliente)
  doc.save(nombreArchivo(presupuesto, vistaCliente))
}

// Para compartir con la hoja nativa del sistema (navigator.share necesita un
// File, no una blob URL).
export async function archivoPresupuestoPdf(
  presupuesto: Presupuesto,
  lineas: PresupuestoLinea[],
  coche: DatosVehiculo,
  cliente: Entidad | null,
  perfilCreador: Profile | null,
  vistaCliente: boolean
): Promise<File> {
  const doc = await construirPresupuestoPdf(presupuesto, lineas, coche, cliente, perfilCreador, vistaCliente)
  const blob = doc.output('blob') as Blob
  return new File([blob], nombreArchivo(presupuesto, vistaCliente), { type: 'application/pdf' })
}

// Comparte un PDF ya generado con la hoja nativa del sistema. Requiere contexto
// seguro (https) y soporte de compartir archivos; si no, devuelve false para que
// el llamador descargue. IMPORTANTE: el archivo debe venir ya generado — en iOS
// navigator.share tiene que llamarse dentro del gesto, sin awaits largos antes.
function avisarSinCompartirArchivos() {
  alert(
    'Tu navegador no permite compartir archivos, así que se ha descargado el PDF. ' +
      'En iPhone, abre la web en Safari para poder compartir directamente.'
  )
}

export async function compartirArchivoPdf(archivo: File, titulo: string): Promise<boolean> {
  const nav = navigator as Navigator & {
    canShare?: (datos: { files: File[] }) => boolean
    share?: (datos: { files: File[]; title?: string }) => Promise<void>
  }

  // Sin API de compartir (escritorio típico): se descarga en silencio, ahí es lo
  // esperado y no tiene sentido recomendar Safari.
  if (typeof nav.share !== 'function') return false

  // Hay API de compartir pero NO puede con archivos (p. ej. Chrome en iOS, que
  // comparte URLs pero no ficheros; o iOS 14). Avisamos y caemos a descarga.
  if (typeof nav.canShare === 'function' && !nav.canShare({ files: [archivo] })) {
    avisarSinCompartirArchivos()
    return false
  }

  try {
    await nav.share({ files: [archivo], title: titulo })
    return true
  } catch (e) {
    // El usuario canceló: se da por compartido, no se descarga.
    if (e instanceof Error && e.name === 'AbortError') return true
    avisarSinCompartirArchivos()
    return false
  }
}

// Comparte VARIOS PDF a la vez (uno por reparación). Mismo contrato que
// compartirArchivoPdf pero con una lista de ficheros.
export async function compartirArchivosPdf(archivos: File[], titulo: string): Promise<boolean> {
  if (archivos.length === 0) return false
  const nav = navigator as Navigator & {
    canShare?: (datos: { files: File[] }) => boolean
    share?: (datos: { files: File[]; title?: string }) => Promise<void>
  }

  if (typeof nav.share !== 'function') return false

  if (typeof nav.canShare === 'function' && !nav.canShare({ files: archivos })) {
    avisarSinCompartirArchivos()
    return false
  }

  try {
    await nav.share({ files: archivos, title: titulo })
    return true
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return true
    avisarSinCompartirArchivos()
    return false
  }
}

// Para previsualizar en un <iframe> sin descargar: devuelve una blob URL.
// El llamador debe revocarla (URL.revokeObjectURL) al cerrar la vista previa.
export async function previsualizarPresupuestoPdf(
  presupuesto: Presupuesto,
  lineas: PresupuestoLinea[],
  coche: DatosVehiculo,
  cliente: Entidad | null,
  perfilCreador: Profile | null,
  vistaCliente: boolean
): Promise<string> {
  const doc = await construirPresupuestoPdf(presupuesto, lineas, coche, cliente, perfilCreador, vistaCliente)
  return doc.output('bloburl') as unknown as string
}
