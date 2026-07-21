import { useEffect, type RefObject } from 'react'

// Cierra un desplegable/popover cuando se pulsa fuera de `ref` o se pulsa Escape.
// Solo se suscribe mientras está `abierto`. `ref` y `cerrar` (setter de useState)
// tienen identidad estable, así que el efecto se reengancha únicamente al cambiar
// `abierto`, igual que el listener inline que sustituye.
export function useCerrarAlPulsarFuera(
  abierto: boolean,
  ref: RefObject<HTMLElement | null>,
  cerrar: () => void
) {
  useEffect(() => {
    if (!abierto) return
    function alPulsarFuera(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) cerrar()
    }
    function alPulsarEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') cerrar()
    }
    document.addEventListener('mousedown', alPulsarFuera)
    document.addEventListener('keydown', alPulsarEscape)
    return () => {
      document.removeEventListener('mousedown', alPulsarFuera)
      document.removeEventListener('keydown', alPulsarEscape)
    }
  }, [abierto, ref, cerrar])
}
