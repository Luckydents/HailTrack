// Quién ve qué. Un único sitio para las puertas de acceso de la interfaz, para
// que no queden repartidas por las pantallas y se puedan cambiar de una vez.

// La facturación está desactivada mientras no se resuelva su complejidad legal
// por país. Se mantiene viva solo para estas cuentas, que son las que la están
// probando. No es una barrera de seguridad — los datos siguen protegidos por
// RLS — sino que la función deja de existir para el resto de usuarios.
const EMAILS_CON_FACTURACION = new Set(['info@luckydents.com', 'admin@pdrtrack.com'])

export function puedeVerFacturacion(email: string | null | undefined): boolean {
  return EMAILS_CON_FACTURACION.has((email ?? '').trim().toLowerCase())
}
