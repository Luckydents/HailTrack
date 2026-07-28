import type { Tema } from './tipos'

const CLAVE_LOCAL = 'pdrtrack-tema'
// Clave anterior al cambio de nombre de la app: se sigue leyendo para no
// perder la preferencia de quien ya la tenía guardada.
const CLAVE_ANTIGUA = 'hailtrack-tema'

export function temaGuardado(): Tema | null {
  const valor = localStorage.getItem(CLAVE_LOCAL) ?? localStorage.getItem(CLAVE_ANTIGUA)
  return valor === 'claro' || valor === 'oscuro' ? valor : null
}

export function guardarTemaLocal(tema: Tema) {
  localStorage.setItem(CLAVE_LOCAL, tema)
}

export function aplicarTema(tema: Tema) {
  document.documentElement.dataset.tema = tema
}
