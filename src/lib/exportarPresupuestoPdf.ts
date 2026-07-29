// Exportación de un presupuesto a PDF (layout vertical, PDRTRACK-GO-LIVE.md sección 3).
// A diferencia del mockup ASCII (que solo lista S/M/L), la tabla incluye también
// XL y el subtotal por panel: la matriz de precios sí distingue XL y omitirlo
// dejaría el desglose incompleto para el lector.

import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatearEuros } from './calculo'
import {
  etiquetaDesmontaje,
  precioDesmontaje,
  etiquetaTamano,
  type DesmontajeNivel,
} from './precioGolpes'
import { dataUrlDeRuta, reducirADataUrl } from './imagenes'
import { direccionDeEntidad, direccionDePerfil } from './direccion'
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

// Los mismos tokens que la app (src/index.css, tema claro; ver DESIGN.md): el
// PDF es la cara que ve el cliente y va con la misma tinta y el mismo oro.
const ACENTO: [number, number, number] = [138, 101, 18] // --accent  #8a6512
const TEXTO: [number, number, number] = [22, 23, 26] // --text    #16171a
const TEXTO_SUAVE: [number, number, number] = [85, 87, 92] // --text-suave  #55575c
const TEXTO_TENUE: [number, number, number] = [107, 109, 115] // --text-muted #6b6d73
const BORDE: [number, number, number] = [226, 226, 224] // --border   #e2e2e0
const BORDE_FUERTE: [number, number, number] = [201, 201, 198] // --border-fuerte
// Lado del logo de la cabecera, en mm.
const LOGO_MM = 18.2

// Grises de tabla: la misma familia neutra que los bordes de la app (croma casi
// cero, un punto de calor). La cabecera es el gris que más pesa, la fila par un
// gris apenas perceptible que guía el ojo por la línea sin rayar el papel.
const GRIS_CABECERA: [number, number, number] = [232, 232, 230] // #e8e8e6
const GRIS_FILA: [number, number, number] = [244, 244, 242] // #f4f4f2

// Cabecera de tabla: gris sólido con mayúsculas en tinta y una línea fina
// debajo — la misma idea que los títulos de sección de la app.
const ESTILO_TABLA = {
  styles: {
    fontSize: 8,
    textColor: TEXTO,
    lineColor: BORDE,
    lineWidth: 0.1,
    cellPadding: 2.2,
  },
  headStyles: {
    fillColor: GRIS_CABECERA,
    textColor: TEXTO,
    fontStyle: 'bold' as const,
    lineColor: BORDE_FUERTE,
    lineWidth: { bottom: 0.3 } as unknown as number,
  },
  bodyStyles: { fillColor: [255, 255, 255] as [number, number, number] },
  alternateRowStyles: { fillColor: GRIS_FILA },
}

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

// Escala del esquema del coche: viewBox del SVG -> mm de la página.
// 0,108 = un 20 % más que el 0,09 original.
const ESCALA_ESQUEMA = 0.108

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
  const s = ESCALA_ESQUEMA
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
    doc.setLineWidth(0.15)
    doc.circle(mx(p.cx), my(p.cy), rC, 'FD')
    if (ag) doc.setTextColor(20, 20, 25)
    else doc.setTextColor(235, 238, 243)
    // El número y su centrado vertical escalan con el esquema: al 0,09 original
    // salían los 4,5 pt y los 0,6 mm de siempre, y al crecer el círculo la cifra
    // crece con él en vez de quedarse flotando dentro.
    doc.setFontSize(50 * s)
    doc.text(String(ag ? ag.impactos : 0), mx(p.cx), my(p.cy) + 6.7 * s, { align: 'center' })
  }

  // Leyenda en 2x2 bajo el coche, para que quepa dentro de su ancho.
  const leyenda: EstadoPieza[] = ['salvar', 'rsv', 'ptp', 'cambio']
  const yLeg = y + VB.h * s + 3
  const colW = (VB.w * s) / 2
  doc.setFontSize(5.5)
  leyenda.forEach((e, i) => {
    const lx = x + (i % 2) * colW
    const ly = yLeg + Math.floor(i / 2) * 3.5
    const [r, g, b] = hexARgb(ESTADO_PIEZA_COLOR[e])
    doc.setFillColor(r, g, b)
    doc.circle(lx + 0.9, ly - 0.8, 0.9, 'F')
    doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
    doc.text(ESTADO_PIEZA_ETIQUETA[e], lx + 2.6, ly)
  })

  doc.setTextColor(TEXTO[0], TEXTO[1], TEXTO[2])
  return yLeg + 3.5 + 3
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
  const anchoPagina = doc.internal.pageSize.getWidth()
  const xDerecha = anchoPagina - margen

  // Cabecera: logo a la izquierda, número y fecha alineados a la derecha, a la
  // misma altura. El logo mide 18,2 mm (un 30 % más que los 14 mm anteriores).
  const yCabecera = y
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, margen, y, LOGO_MM, LOGO_MM)
    } catch {
      // Formato de imagen no soportado por jsPDF: se omite el logo, el resto del PDF sigue igual.
    }
  }

  doc.setTextColor(...TEXTO)
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.text(`Presupuesto ${presupuesto.num_presupuesto}`, xDerecha, yCabecera + 5, { align: 'right' })
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...TEXTO_SUAVE)
  doc.text(new Date(presupuesto.created_at).toLocaleDateString('es-ES'), xDerecha, yCabecera + 10, {
    align: 'right',
  })

  // Aire entre la cabecera y el primer título de sección ("DATOS FISCALES"):
  // 6,4 mm, un 20 % menos que los 8 mm anteriores.
  y = yCabecera + (logoDataUrl ? LOGO_MM : 12) + 6.4

  function seccion(titulo: string, x = margen, yPos = y) {
    doc.setFontSize(8.5)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...TEXTO_SUAVE)
    doc.text(titulo.toUpperCase(), x, yPos, { charSpace: 0.4 })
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
  // Altura a la que arrancan los dos bloques (y también el esquema del coche).
  const yBloques = y
  let yIzq = y
  let yDer = y

  const direccionCreador = direccionDePerfil(perfilCreador)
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
    // El esquema del coche ocupa la esquina derecha a esta misma altura, así que
    // el bloque del cliente se parte antes de llegar a él en vez de meterse
    // debajo.
    const anchoCliente = anchoPagina - margen - ESQUEMA_VIEWBOX.w * ESCALA_ESQUEMA - xDer - 6
    const escribirDer = (texto: string) => {
      for (const linea of doc.splitTextToSize(texto, anchoCliente) as string[]) {
        doc.text(linea, xDer, yDer)
        yDer += 5
      }
    }

    yDer = seccion('Cliente', xDer, yDer)
    escribirDer(cliente.nombre_comercial)
    for (const linea of direccionDeEntidad(cliente)) escribirDer(linea)
    if (cliente.telefono) escribirDer(`Tel: ${cliente.telefono}`)
    if (cliente.email) escribirDer(cliente.email)
    if (cliente.cif_nif) escribirDer(cliente.cif_nif)
  }

  const esGranizo = presupuesto.tipo_trabajo === 'Granizo'
  const esOtrosServicios = presupuesto.tipo_trabajo === 'Otros servicios'

  // Esquema del coche en la esquina superior derecha, arrancando a la MISMA
  // altura que el título "CLIENTE" (yBloques, no debajo de los bloques): así se
  // aprovecha el hueco libre de la derecha. (No aplica a "Otros servicios".)
  let cocheBottom = yBloques
  if (!esOtrosServicios) {
    const schemeW = ESQUEMA_VIEWBOX.w * ESCALA_ESQUEMA
    const xCoche = anchoPagina - margen - schemeW
    cocheBottom = dibujarEsquemaCoche(doc, lineas, xCoche, yBloques, cocheImg)
  }

  y = Math.max(yIzq, yDer) + 3

  // Los datos del vehículo caben en una sola línea: marca modelo · matrícula · color.
  y = seccion('Vehículo')
  const datosCoche = [
    `${coche.marca ?? ''} ${coche.modelo ?? ''}`.trim(),
    coche.matricula ? `Matrícula: ${coche.matricula}` : '',
    coche.color ? `Color: ${coche.color}` : '',
  ].filter(Boolean)
  doc.text(datosCoche.join('  ·  ') || '—', margen, y)
  y += 8

  // "DESGLOSE" va pegado a la tabla: primero se baja por debajo del esquema del
  // coche (dibujado a la derecha) y solo entonces se escribe el encabezado.
  y = Math.max(y, cocheBottom + 4)
  y = seccion('Desglose')
  y += 1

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
      ...ESTILO_TABLA,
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
      ...ESTILO_TABLA,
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
      ...ESTILO_TABLA,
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

  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...TEXTO_SUAVE)
  doc.text('TOTAL', margen, y, { charSpace: 0.4 })
  doc.setFontSize(20)
  doc.setTextColor(...TEXTO)
  doc.text(formatearEuros(totalConImpuestos), 210 - margen, y + 1, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  y += 12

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
  doc.setTextColor(...ACENTO)
  doc.text('PDRTrack', margen, 287)
  doc.setTextColor(...TEXTO_TENUE)
  doc.text('© 2026', margen + 17, 287)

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
