// Composición de direcciones postales, en un solo sitio. Estaba repetida en el
// PDF de presupuesto, en el de factura, en la ficha de presupuesto y en el panel
// de colaboraciones, y cada copia decidía por su cuenta de dónde sale la calle.
//
// La calle NO vive en el mismo campo en todas partes:
//   · Entidades (clientes y empresas) → columna `direccion_fiscal`.
//   · Perfiles (mi cuenta, colaboradores) → `datos_fiscales.calle`.
// Por eso hay dos entradas distintas en vez de una que adivine.

import type { DatosFiscales, Entidad, Profile } from './tipos'

/**
 * [calle, "CP ciudad", "provincia, país"], saltándose los tramos vacíos.
 * `calle` se pasa aparte porque según el origen sale de un campo o de otro.
 */
export function lineasDireccion(
  datosFiscales: DatosFiscales | null | undefined,
  calle?: string | null
): string[] {
  const lineas: string[] = []

  const via = (calle ?? datosFiscales?.calle ?? '').trim()
  if (via) lineas.push(via)

  const cpCiudad = [datosFiscales?.codigo_postal, datosFiscales?.ciudad]
    .map((x) => (x ?? '').trim())
    .filter(Boolean)
    .join(' ')
  if (cpCiudad) lineas.push(cpCiudad)

  const provinciaPais = [datosFiscales?.provincia, datosFiscales?.pais]
    .map((x) => (x ?? '').trim())
    .filter(Boolean)
    .join(', ')
  if (provinciaPais) lineas.push(provinciaPais)

  return lineas
}

/** Dirección de un cliente o una empresa: la calle es `direccion_fiscal`. */
export function direccionDeEntidad(e: Entidad | null | undefined): string[] {
  if (!e) return []
  return lineasDireccion(e.datos_fiscales, e.direccion_fiscal)
}

/** Dirección de un perfil (mi cuenta o un colaborador): la calle va dentro. */
export function direccionDePerfil(p: Profile | null | undefined): string[] {
  return lineasDireccion(p?.datos_fiscales)
}
