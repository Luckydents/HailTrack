interface Props {
  // Quién creó la ficha y quién la está mirando.
  creadoPor: string | null
  miId: string | null
  // id de usuario → nombre (ver lib/nombresUsuarios.ts).
  nombres: Map<string, string>
}

/**
 * "Creado por: X" en las fichas y tarjetas que ha hecho OTRO técnico u OTRA
 * empresa. En las propias no se pinta nada: sería ruido en el 90% de las filas.
 *
 * Se calla también si no se sabe el nombre (la RLS de profiles puede no dejar
 * leerlo): mejor nada que un "Creado por: —".
 */
export function EtiquetaCreadoPor({ creadoPor, miId, nombres }: Props) {
  if (!creadoPor || !miId || creadoPor === miId) return null

  const nombre = nombres.get(creadoPor)
  if (!nombre) return null

  return (
    <span className="badge badge-creador" title={`Ficha creada por ${nombre}`}>
      Creado por: {nombre}
    </span>
  )
}
