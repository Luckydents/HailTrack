// Decide qué campaña autorellenar en un presupuesto/reparación a partir de las
// campañas por defecto del cliente y de la empresa, y calcula qué por defecto
// difiere de la elegida (para el aviso de "difiere" y el botón de actualizar).

// Normaliza a null: cadena vacía o solo espacios = sin campaña.
function limpiar(valor: string | null): string | null {
  if (valor == null) return null
  const t = valor.trim()
  return t === '' ? null : t
}

export interface SugerenciaCampana {
  sugerida: string | null
  conflicto: boolean
}

export function sugerirCampana(args: {
  clienteCampana: string | null
  empresaCampana: string | null
  actual: string | null
}): SugerenciaCampana {
  const actual = limpiar(args.actual)
  // Autorelleno solo con el campo vacío; nunca pisa lo tecleado.
  if (actual != null) return { sugerida: actual, conflicto: false }

  const cliente = limpiar(args.clienteCampana)
  const empresa = limpiar(args.empresaCampana)

  if (cliente == null && empresa == null) return { sugerida: null, conflicto: false }
  if (cliente != null && empresa == null) return { sugerida: cliente, conflicto: false }
  if (cliente == null && empresa != null) return { sugerida: empresa, conflicto: false }
  // Ambas tienen campaña:
  if (cliente === empresa) return { sugerida: cliente, conflicto: false }
  return { sugerida: null, conflicto: true }
}

export function campanasQueDifieren(args: {
  elegida: string | null
  clienteCampana: string | null
  empresaCampana: string | null
}): { cliente: boolean; empresa: boolean } {
  const elegida = limpiar(args.elegida)
  const cliente = limpiar(args.clienteCampana)
  const empresa = limpiar(args.empresaCampana)
  return {
    // Una fuente sin campaña por defecto nunca "difiere".
    cliente: cliente != null && cliente !== elegida,
    empresa: empresa != null && empresa !== elegida,
  }
}
