// Evita que dos exportaciones con el mismo nombre base se pisen: la primera
// vez se usa el nombre tal cual, las siguientes se numeran (1), (2)...
// El navegador no permite leer el contenido real de la carpeta de Descargas,
// así que el contador se guarda en localStorage (por navegador, no por disco).

const CLAVE = 'granizo_exportaciones'

function leerRegistro(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}')
  } catch {
    return {}
  }
}

export function nombreConIncremento(base: string, extension: string): string {
  const registro = leerRegistro()
  const usados = registro[base] ?? 0
  registro[base] = usados + 1
  localStorage.setItem(CLAVE, JSON.stringify(registro))
  return usados === 0 ? `${base}.${extension}` : `${base} (${usados}).${extension}`
}
