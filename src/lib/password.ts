// Reglas de contraseña. Son las que tiene configuradas Auth en el proyecto
// (password_min_length = 10 y las cuatro familias de caracteres obligatorias),
// repetidas aquí para avisar en español antes de llamar a la API en vez de
// enseñar su mensaje en inglés.
//
// Si se cambian en el panel de Supabase, hay que cambiarlas aquí también.
export const LONGITUD_MINIMA_PASSWORD = 10

export const REGLAS_PASSWORD =
  'Mínimo 10 caracteres, con minúscula, mayúscula, número y símbolo.'

// Devuelve el motivo por el que la contraseña no vale, o null si es válida.
export function errorDePassword(password: string): string | null {
  if (password.length < LONGITUD_MINIMA_PASSWORD) {
    return `La contraseña debe tener al menos ${LONGITUD_MINIMA_PASSWORD} caracteres.`
  }
  const familias: [RegExp, string][] = [
    [/[a-z]/, 'una minúscula'],
    [/[A-Z]/, 'una mayúscula'],
    [/[0-9]/, 'un número'],
    [/[^a-zA-Z0-9]/, 'un símbolo'],
  ]
  const faltan = familias.filter(([re]) => !re.test(password)).map(([, n]) => n)
  if (faltan.length > 0) return `A la contraseña le falta ${faltan.join(', ')}.`
  return null
}
