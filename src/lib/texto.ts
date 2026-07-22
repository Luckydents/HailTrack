// Normaliza un prefijo de numeración (presupuestos o facturas): solo letras,
// en mayúsculas, 3 como máximo. La BD exige exactamente 3 al guardarlo.
export function normalizarPrefijo(v: string): string {
  return v.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3)
}

// Capitaliza la primera letra de cada palabra sin tocar números ni símbolos.
// "mi taller favorito" -> "Mi Taller Favorito"
export function capitalizarPalabras(texto: string): string {
  return texto.replace(/\p{L}+/gu, (palabra) => palabra.charAt(0).toUpperCase() + palabra.slice(1))
}
