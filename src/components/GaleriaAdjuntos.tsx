import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { uuid } from '../lib/uuid'
import { subirArchivo, urlFirmada, borrarArchivo, extensionDe, rutaConDueno } from '../lib/storage'
import { CampoArchivo } from './CampoArchivo'
import { VisorImagenModal } from './VisorImagenModal'
import { useAuth } from '../contexts/AuthContext'
import type { Adjunto, CategoriaAdjunto } from '../lib/tipos'

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function GaleriaAdjuntos({
  reparacionId,
  presupuestoId,
  categoria,
  soloLectura = false,
  sinNota = false,
}: {
  reparacionId?: string
  presupuestoId?: string
  categoria?: CategoriaAdjunto
  soloLectura?: boolean
  // Oculta la nota de texto (descripción breve + "Añadir nota"); deja adjuntar archivo.
  sinNota?: boolean
}) {
  const columna = presupuestoId ? 'presupuesto_id' : 'reparacion_id'
  const valor = presupuestoId ?? reparacionId ?? ''

  const [adjuntos, setAdjuntos] = useState<Adjunto[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [descripcion, setDescripcion] = useState('')
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verImagenUrl, setVerImagenUrl] = useState<string | null>(null)
  const { session } = useAuth()

  const cargar = useCallback(async () => {
    let consulta = supabase
      .from('adjuntos')
      .select('*')
      .eq(columna, valor)
      .order('created_at', { ascending: false })
    consulta = categoria ? consulta.eq('categoria', categoria) : consulta.is('categoria', null)
    const { data, error } = await consulta

    if (error) return
    setAdjuntos(data ?? [])

    const entradas = await Promise.all(
      (data ?? []).map(async (a) => [a.id, await urlFirmada(a.archivo_url)] as const)
    )
    setUrls(Object.fromEntries(entradas.filter((e): e is [string, string] => e[1] != null)))
  }, [columna, valor, categoria])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function handleArchivo(archivo: File) {
    setError(null)
    setSubiendo(true)
    try {
      const usuarioId = session?.user.id
      if (!usuarioId) throw new Error('Sin sesión: no se puede subir el archivo.')
      const id = uuid()
      const carpeta = presupuestoId ? 'presupuestos' : 'adjuntos'
      const subcarpeta = categoria ? `/${categoria}` : ''
      const ruta = rutaConDueno(usuarioId, `${carpeta}/${valor}${subcarpeta}/${id}.${extensionDe(archivo.name)}`)
      // rutaConDueno es idempotente: ruta ya viene envuelta, este segundo paso
      // solo deja explícito en la propia llamada que nunca se sube sin dueño.
      await subirArchivo(rutaConDueno(usuarioId, ruta), archivo)

      const { error } = await supabase.from('adjuntos').insert({
        id,
        [columna]: valor,
        archivo_url: ruta,
        descripcion: descripcion || null,
        categoria: categoria ?? null,
      })
      if (error) throw error

      setDescripcion('')
      await cargar()
    } catch {
      setError('No se pudo añadir el adjunto.')
    } finally {
      setSubiendo(false)
    }
  }

  async function handleNota() {
    if (!descripcion.trim()) return
    setError(null)
    setSubiendo(true)
    try {
      const id = uuid()
      const { error } = await supabase.from('adjuntos').insert({
        id,
        [columna]: valor,
        archivo_url: null,
        descripcion: descripcion.trim(),
        categoria: categoria ?? null,
      })
      if (error) throw error
      setDescripcion('')
      await cargar()
    } catch {
      setError('No se pudo guardar la nota.')
    } finally {
      setSubiendo(false)
    }
  }

  async function eliminar(adjunto: Adjunto) {
    await supabase.from('adjuntos').delete().eq('id', adjunto.id)
    if (adjunto.archivo_url) await borrarArchivo(adjunto.archivo_url)
    await cargar()
  }

  return (
    <div className="galeria-adjuntos">
      {adjuntos.length > 0 && (
        <ul className="lista-adjuntos">
          {adjuntos.map((a) => (
            <li key={a.id} className="adjunto">
              {urls[a.id] &&
                (a.archivo_url?.toLowerCase().endsWith('.pdf') ? (
                  <a href={urls[a.id]} target="_blank" rel="noreferrer">
                    <svg className="icono-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z" />
                      <path d="M14 2v5h5" />
                    </svg>{' '}
                    Ver PDF
                  </a>
                ) : (
                  <button
                    type="button"
                    className="boton-miniatura"
                    onClick={() => setVerImagenUrl(urls[a.id])}
                  >
                    <img src={urls[a.id]} alt="" className="miniatura-foto-pequena" />
                  </button>
                ))}
              <div className="adjunto-info">
                {a.descripcion && <span>{a.descripcion}</span>}
                <span className="nota-campo">{formatearFecha(a.created_at)}</span>
              </div>
              {!soloLectura && (
                <button
                  type="button"
                  className="boton-secundario boton-pequeno"
                  onClick={() => eliminar(a)}
                >
                  Eliminar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!soloLectura && (
        <div className="anadir-adjunto">
          {!categoria && !sinNota && (
            <div className="nota-adjunto">
              <input
                type="text"
                placeholder="Descripción breve (opcional)"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
              />
              <button
                type="button"
                className="boton-secundario boton-pequeno"
                disabled={!descripcion.trim() || subiendo}
                onClick={handleNota}
              >
                Añadir nota
              </button>
            </div>
          )}
          {!categoria && !sinNota && (
            <p className="nota-campo">
              Escribe una nota y pulsa "Añadir nota", o adjunta un archivo (con o sin descripción).
            </p>
          )}
          <CampoArchivo
            accept={{ 'image/*': [], 'application/pdf': ['.pdf'] }}
            disabled={subiendo}
            onArchivo={handleArchivo}
          />
        </div>
      )}
      {subiendo && <span className="nota-campo">Subiendo...</span>}
      {error && <p className="mensaje-error">{error}</p>}

      {verImagenUrl && <VisorImagenModal url={verImagenUrl} onCerrar={() => setVerImagenUrl(null)} />}
    </div>
  )
}
