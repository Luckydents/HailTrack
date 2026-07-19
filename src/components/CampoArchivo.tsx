import { useState } from 'react'
import { useDropzone, type Accept } from 'react-dropzone'
import { VisorImagenModal } from './VisorImagenModal'

interface Props {
  accept?: Accept
  disabled?: boolean
  onArchivo: (archivo: File) => void
  previewUrl?: string | null
  esPdf?: boolean
}

export function CampoArchivo({ accept, disabled, onArchivo, previewUrl, esPdf }: Props) {
  const [verImagen, setVerImagen] = useState(false)
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept,
    multiple: false,
    disabled,
    onDrop: (archivos) => {
      if (archivos[0]) onArchivo(archivos[0])
    },
  })

  return (
    <>
      <div
        {...getRootProps()}
        className={[
          'zona-dropzone',
          isDragActive ? 'activa' : '',
          disabled ? 'deshabilitada' : '',
          previewUrl ? 'con-preview' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <input {...getInputProps()} />

        {previewUrl ? (
          esPdf ? (
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="dropzone-preview-pdf"
              onClick={(e) => e.stopPropagation()}
            >
              <svg className="icono-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z" />
                <path d="M14 2v5h5" />
              </svg>{' '}
              Ver PDF
            </a>
          ) : (
            <button
              type="button"
              className="dropzone-preview-boton"
              onClick={(e) => {
                e.stopPropagation()
                setVerImagen(true)
              }}
            >
              <img src={previewUrl} alt="" className="dropzone-preview-img" />
            </button>
          )
        ) : (
          <>
            <svg viewBox="0 0 24 24" width="28" height="28" className="dropzone-icono" aria-hidden="true">
              <path
                fill="currentColor"
                d="M19.35 10.04A7.49 7.49 0 0 0 12 4a7.5 7.5 0 0 0-7.35 6.04A5.5 5.5 0 0 0 6 20h13a4.5 4.5 0 0 0 .35-9.96ZM13 13v3h-2v-3H8l4-4 4 4h-3Z"
              />
            </svg>
            <span className="dropzone-texto">Arrastra archivos aquí o haz clic para seleccionar</span>
          </>
        )}
      </div>

      {verImagen && previewUrl && !esPdf && (
        <VisorImagenModal url={previewUrl} onCerrar={() => setVerImagen(false)} />
      )}
    </>
  )
}
