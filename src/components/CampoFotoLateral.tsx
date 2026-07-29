import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { uuid } from '../lib/uuid'
import { subirArchivo, urlFirmada, borrarArchivo, extensionDe, rutaConDueno } from '../lib/storage'
import { CampoArchivo } from './CampoArchivo'
import { useAuth } from '../contexts/AuthContext'
import type { Adjunto, CategoriaAdjunto } from '../lib/tipos'

interface Props {
  label: string
  vehiculoId?: string
  presupuestoId?: string
  categoria: CategoriaAdjunto
  soloLectura?: boolean
}

// Cajón único por lado (igual que Foto frontal/trasera/bastidor): la foto se
// ve dentro del propio cajón, sin lista ni descripción aparte. Subir una
// nueva sustituye la anterior.
export function CampoFotoLateral({ label, vehiculoId, presupuestoId, categoria, soloLectura = false }: Props) {
  const columna = presupuestoId ? 'presupuesto_id' : 'vehiculo_id'
  const valor = presupuestoId ?? vehiculoId ?? ''

  const [adjunto, setAdjunto] = useState<Adjunto | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { session } = useAuth()

  const cargar = useCallback(async () => {
    const { data } = await supabase
      .from('adjuntos')
      .select('*')
      .eq(columna, valor)
      .eq('categoria', categoria)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    setAdjunto(data ?? null)
    setUrl(data ? await urlFirmada(data.archivo_url) : null)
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
      if (adjunto) {
        await supabase.from('adjuntos').delete().eq('id', adjunto.id)
        if (adjunto.archivo_url) await borrarArchivo(adjunto.archivo_url)
      }
      const id = uuid()
      const carpeta = presupuestoId ? 'presupuestos' : 'adjuntos'
      const ruta = rutaConDueno(usuarioId, `${carpeta}/${valor}/${categoria}/${id}.${extensionDe(archivo.name)}`)
      // rutaConDueno es idempotente: ruta ya viene envuelta, este segundo paso
      // solo deja explícito en la propia llamada que nunca se sube sin dueño.
      await subirArchivo(rutaConDueno(usuarioId, ruta), archivo)
      const { error: errorInsert } = await supabase.from('adjuntos').insert({
        id,
        [columna]: valor,
        archivo_url: ruta,
        categoria,
      })
      if (errorInsert) throw errorInsert
      await cargar()
    } catch {
      setError('No se pudo subir la foto.')
    } finally {
      setSubiendo(false)
    }
  }

  return (
    <div className="campo-foto">
      <span className="etiqueta-campo-foto">{label}</span>

      <CampoArchivo
        accept={{ 'image/*': [] }}
        disabled={subiendo || soloLectura}
        onArchivo={handleArchivo}
        previewUrl={url}
      />

      {/* Sin botón Eliminar a propósito: las fotos del coche son prueba del
          trabajo. Se sustituyen subiendo otra encima, no se borran. */}

      {subiendo && <span className="nota-campo">Subiendo...</span>}
      {error && <p className="mensaje-error">{error}</p>}
    </div>
  )
}
