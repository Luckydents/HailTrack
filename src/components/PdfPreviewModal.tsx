import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  url: string
  onCerrar: () => void
  onDescargar: () => void
  // El PDF ya generado. Sin él no hay nada que pasarle a la hoja de compartir.
  archivo?: File | null
  titulo?: string
}

// La hoja nativa (guardar en Archivos, WhatsApp, correo...) solo existe en
// móvil. En escritorio no hay API, así que Compartir se comporta como Descargar.
function puedeCompartir(archivo: File | null | undefined): archivo is File {
  if (!archivo) return false
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] })
}

// Se renderiza a <canvas> con pdf.js en vez de un <iframe> con el visor
// nativo del navegador: ese visor no siempre se activa dentro de un iframe
// con una blob URL (queda en negro), y así funciona igual en cualquier
// navegador sin depender de su plugin de PDF.
export function PdfPreviewModal({
  url,
  onCerrar,
  onDescargar,
  archivo = null,
  titulo = 'Presupuesto',
}: Props) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  async function compartir() {
    if (!puedeCompartir(archivo)) {
      onDescargar()
      return
    }
    try {
      await navigator.share({ files: [archivo], title: titulo })
    } catch {
      // El usuario cerró la hoja de compartir: no es un error que mostrar.
    }
  }

  useEffect(() => {
    let cancelado = false

    async function renderizar() {
      try {
        // Carga pdf.js solo cuando se abre esta previsualización, en vez de
        // incluirlo en el paquete principal para todo el mundo.
        const [pdfjsLib, { default: workerUrl }] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.mjs?url'),
        ])
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl
        const pdf = await pdfjsLib.getDocument({ url }).promise
        if (cancelado || !contenedorRef.current) return
        contenedorRef.current.replaceChildren()

        for (let i = 1; i <= pdf.numPages; i++) {
          const pagina = await pdf.getPage(i)
          const viewport = pagina.getViewport({ scale: 1.5 })
          const canvas = document.createElement('canvas')
          canvas.width = viewport.width
          canvas.height = viewport.height
          canvas.className = 'pdf-preview-pagina'
          const contexto = canvas.getContext('2d')
          if (!contexto) continue
          await pagina.render({ canvasContext: contexto, viewport, canvas }).promise
          if (cancelado) return
          contenedorRef.current?.appendChild(canvas)
        }
      } catch {
        if (!cancelado) setError('No se pudo previsualizar el PDF.')
      }
    }

    renderizar()
    return () => {
      cancelado = true
    }
  }, [url])

  return createPortal(
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal-caja modal-pdf-caja" onClick={(e) => e.stopPropagation()}>
        <header className="modal-cabecera">
          <h2>{titulo}</h2>
          <button type="button" className="modal-cerrar" onClick={onCerrar} aria-label="Cerrar">
            ×
          </button>
        </header>
        <div className="pdf-preview-paginas" ref={contenedorRef} />
        {error && <p className="mensaje-error">{error}</p>}
        <div className="acciones-lista">
          <button type="button" onClick={compartir}>
            Compartir
          </button>
          <button type="button" className="boton-secundario" onClick={onDescargar}>
            Descargar
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
