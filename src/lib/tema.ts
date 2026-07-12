import type { Tema } from './tipos'

const CLAVE_LOCAL = 'hailtrack-tema'

export function temaGuardado(): Tema | null {
  const valor = localStorage.getItem(CLAVE_LOCAL)
  return valor === 'claro' || valor === 'oscuro' ? valor : null
}

export function guardarTemaLocal(tema: Tema) {
  localStorage.setItem(CLAVE_LOCAL, tema)
}

export function aplicarTema(tema: Tema) {
  document.documentElement.dataset.tema = tema
}
