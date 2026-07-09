// Capitaliza la primera letra de cada palabra sin tocar números ni símbolos.
// "mi taller favorito" -> "Mi Taller Favorito"
export function capitalizarPalabras(texto: string): string {
  return texto.replace(/\p{L}+/gu, (palabra) => palabra.charAt(0).toUpperCase() + palabra.slice(1))
}
