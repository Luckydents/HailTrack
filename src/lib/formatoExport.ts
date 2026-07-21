// Helpers compartidos por las exportaciones de la lista de reparaciones (Excel y PDF).

import type { Entidad } from './tipos'

// Mapa id → nombre_comercial, para resolver empresa/cliente en las exportaciones.
export function mapaDeNombres(entidades: Entidad[]): Record<string, string> {
  return Object.fromEntries(entidades.map((e) => [e.id, e.nombre_comercial]))
}

// Booleano a texto para las celdas de las exportaciones.
export function siNo(valor: boolean | null): string {
  return valor ? 'Sí' : 'No'
}
