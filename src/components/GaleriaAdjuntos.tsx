import { useCallback, useEffect, useState, type ChangeEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { subirArchivo, urlFirmada, borrarArchivo, extensionDe } from '../lib/storage'
import type { Adjunto } from '../lib/tipos'

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function GaleriaAdjuntos({ cocheId }: { cocheId: string }) {
  const [adjuntos, setAdjuntos] = useState<Adjunto[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [descripcion, setDescripcion] = useState('')
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    const { data, error } = await supabase
      .from('adjuntos')
      .select('*')
      .eq('coche_id', cocheId)
      .order('created_at', { ascending: false })

    if (error) return
    setAdjuntos(data ?? [])

    const entradas = await Promise.all(
      (data ?? []).map(async (a) => [a.id, await urlFirmada(a.archivo_url)] as const)
    )
    setUrls(Object.fromEntries(entradas.filter((e): e is [string, string] => e[1] != null)))
  }, [cocheId])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    if (!archivo) return

    setError(null)
    setSubiendo(true)
    try {
      const id = crypto.randomUUID()
      const ruta = `adjuntos/${cocheId}/${id}.${extensionDe(archivo.name)}`
      await subirArchivo(ruta, archivo)

      const { error } = await supabase.from('adjuntos').insert({
        id,
        coche_id: cocheId,
        archivo_url: ruta,
        descripcion: descripcion || null,
      })
      if (error) throw error

      setDescripcion('')
      e.target.value = ''
      await cargar()
    } catch {
      setError('No se pudo añadir el adjunto.')
    } finally {
      setSubiendo(false)
    }
  }

  async function eliminar(adjunto: Adjunto) {
    await supabase.from('adjuntos').delete().eq('id', adjunto.id)
    await borrarArchivo(adjunto.archivo_url)
    await cargar()
  }

  return (
    <div className="galeria-adjuntos">
      {adjuntos.length > 0 && (
        <ul className="lista-adjuntos">
          {adjuntos.map((a) => (
            <li key={a.id} className="adjunto">
              {urls[a.id] && (
                <a href={urls[a.id]} target="_blank" rel="noreferrer">
                  {a.archivo_url.toLowerCase().endsWith('.pdf') ? 'Ver PDF' : 'Ver imagen'}
                </a>
              )}
              <div className="adjunto-info">
                {a.descripcion && <span>{a.descripcion}</span>}
                <span className="nota-campo">{formatearFecha(a.created_at)}</span>
              </div>
              <button
                type="button"
                className="boton-secundario boton-pequeno"
                onClick={() => eliminar(a)}
              >
                Eliminar
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="anadir-adjunto">
        <input
          type="text"
          placeholder="Descripción breve (opcional)"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
        />
        <input
          type="file"
          accept="image/*,application/pdf"
          onChange={handleFile}
          disabled={subiendo}
        />
      </div>
      {subiendo && <span className="nota-campo">Subiendo...</span>}
      {error && <p className="mensaje-error">{error}</p>}
    </div>
  )
}
