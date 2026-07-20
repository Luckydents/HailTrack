import { useEffect, useMemo, useRef } from 'react'

// Formato de matrícula por país. 'N' = casilla de dígito, 'L' = casilla de
// letra; cualquier otro carácter (espacio, guion) es un separador fijo. Los
// países sin formato definido usan un campo de texto normal.
const FORMATOS: Record<string, string> = {
  España: 'NNNN LLL',
  Andorra: 'L NNNNN',
  Francia: 'LL-NNN-LL',
  Portugal: 'LL-NN-LL',
  Alemania: 'LLL LL NNNN',
  Italia: 'LL NNN LL',
  'Reino Unido': 'LL NN LLL',
  Suiza: 'LL NNNNNN',
  Bélgica: 'N-LLL-NNN',
  'Países Bajos': 'LL-NNN-L',
  Luxemburgo: 'LL NNNN',
  Austria: 'L NNNNNL',
  Irlanda: 'NNN-LL-NNNNN',
  Dinamarca: 'LL NN NNN',
  Suecia: 'LLL NLL',
  Noruega: 'LL NNNNN',
  Finlandia: 'LLL-NNN',
  Polonia: 'LL NNNNN',
  Chequia: 'NL NNNNN',
  Portugal_novo: 'LL-NN-LL',
}

function esSlot(c: string): boolean {
  return c === 'N' || c === 'L'
}

interface Props {
  pais: string | null | undefined
  value: string
  onChange: (v: string) => void
  disabled?: boolean
}

// Campo de matrícula con casillas según el país: al escribir en la primera
// casilla se rellena toda la matrícula (auto-avance).
export function MatriculaCasillas({ pais, value, onChange, disabled }: Props) {
  const formato = pais ? FORMATOS[pais] ?? null : null
  const refs = useRef<(HTMLInputElement | null)[]>([])

  // Índices de las casillas editables dentro del formato.
  const slots = useMemo(() => {
    if (!formato) return []
    return formato.split('').flatMap((c, i) => (esSlot(c) ? [i] : []))
  }, [formato])

  // Caracteres actuales por casilla (a partir del valor guardado, solo alfanum).
  const chars = useMemo(() => {
    const limpio = (value ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
    return slots.map((_, i) => limpio[i] ?? '')
  }, [value, slots])

  // Ref con las casillas al día, para no depender del cierre (closure) obsoleto
  // cuando se escriben varios caracteres seguidos muy rápido.
  const charsRef = useRef<string[]>(chars)
  useEffect(() => {
    charsRef.current = chars
  }, [chars])

  if (!formato) {
    return (
      <input
        name="matricula"
        value={value ?? ''}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }

  // Reconstruye el valor formateado (con separadores) a partir de las casillas.
  function construir(nuevosChars: string[]): string {
    let idx = 0
    return formato!
      .split('')
      .map((c) => {
        if (esSlot(c)) {
          const ch = nuevosChars[idx] ?? ''
          idx++
          return ch
        }
        return c
      })
      .join('')
      .trimEnd()
  }

  function escribir(posSlot: number, texto: string) {
    const tipo = formato![slots[posSlot]]
    let limpio = texto.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
    if (tipo === 'N') limpio = limpio.replace(/[^0-9]/g, '')
    if (tipo === 'L') limpio = limpio.replace(/[^A-Z]/g, '')
    if (!limpio) {
      const copia = [...charsRef.current]
      copia[posSlot] = ''
      charsRef.current = copia
      onChange(construir(copia))
      return
    }
    // Reparte el texto (permite pegar/escribir varios de golpe) por las casillas
    // que acepten cada carácter, avanzando.
    const copia = [...charsRef.current]
    let p = posSlot
    for (const ch of limpio) {
      while (p < slots.length) {
        const t = formato![slots[p]]
        if ((t === 'N' && /[0-9]/.test(ch)) || (t === 'L' && /[A-Z]/.test(ch))) {
          copia[p] = ch
          p++
          break
        }
        p++
      }
    }
    charsRef.current = copia
    onChange(construir(copia))
    const siguiente = Math.min(p, slots.length - 1)
    refs.current[siguiente]?.focus()
  }

  function onKeyDown(posSlot: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !chars[posSlot] && posSlot > 0) {
      refs.current[posSlot - 1]?.focus()
    }
  }

  return (
    <div className="matricula-casillas">
      {formato.split('').map((c, i) => {
        if (!esSlot(c)) {
          return (
            <span key={i} className="matricula-sep">
              {c === ' ' ? '' : c}
            </span>
          )
        }
        const posSlot = slots.indexOf(i)
        return (
          <input
            key={i}
            ref={(el) => {
              refs.current[posSlot] = el
            }}
            className="matricula-casilla"
            maxLength={1}
            disabled={disabled}
            value={chars[posSlot]}
            inputMode={c === 'N' ? 'numeric' : 'text'}
            onChange={(e) => escribir(posSlot, e.target.value)}
            onKeyDown={(e) => onKeyDown(posSlot, e)}
            onFocus={(e) => e.target.select()}
            aria-label={`Casilla ${posSlot + 1}`}
          />
        )
      })}
    </div>
  )
}
