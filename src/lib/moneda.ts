// Monedas soportadas y utilidades de formato/conversión. La moneda por defecto
// del usuario se elige en el perfil; cada presupuesto puede tener la suya.

export interface Moneda {
  codigo: string
  nombre: string
  simbolo: string
}

export const MONEDAS: Moneda[] = [
  { codigo: 'EUR', nombre: 'Euro', simbolo: '€' },
  { codigo: 'USD', nombre: 'Dólar estadounidense', simbolo: '$' },
  { codigo: 'CHF', nombre: 'Franco suizo', simbolo: 'CHF' },
  { codigo: 'GBP', nombre: 'Libra esterlina', simbolo: '£' },
  { codigo: 'SEK', nombre: 'Corona sueca', simbolo: 'kr' },
  { codigo: 'NOK', nombre: 'Corona noruega', simbolo: 'kr' },
  { codigo: 'DKK', nombre: 'Corona danesa', simbolo: 'kr' },
  { codigo: 'PLN', nombre: 'Złoty polaco', simbolo: 'zł' },
  { codigo: 'CZK', nombre: 'Corona checa', simbolo: 'Kč' },
  { codigo: 'MAD', nombre: 'Dírham marroquí', simbolo: 'DH' },
]

export const MONEDA_DEFECTO = 'EUR'

export function monedaDe(codigo: string | null | undefined): Moneda {
  return MONEDAS.find((m) => m.codigo === codigo) ?? MONEDAS[0]
}

export function simboloMoneda(codigo: string | null | undefined): string {
  return monedaDe(codigo).simbolo
}

// Formatea un importe en la moneda indicada (símbolo detrás, estilo europeo).
export function formatearMoneda(valor: number, codigo: string | null | undefined): string {
  const n = (valor ?? 0).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${n} ${simboloMoneda(codigo)}`
}

// Tipos de cambio respecto al EUR. Se rellenan con la API oficial (BCE vía
// open.er-api.com) y se cachean; si falla la red se usan estos de respaldo.
const RESPALDO_EUR: Record<string, number> = {
  EUR: 1,
  USD: 1.08,
  CHF: 0.95,
  GBP: 0.85,
  SEK: 11.3,
  NOK: 11.6,
  DKK: 7.46,
  PLN: 4.3,
  CZK: 25.2,
  MAD: 10.9,
}

let cacheRates: { base: string; rates: Record<string, number>; ts: number } | null = null

// Devuelve el tipo de cambio EUR -> codigo. Cachea 1 h; respaldo si falla la red.
export async function tipoCambioDesdeEur(codigo: string): Promise<number> {
  if (codigo === 'EUR') return 1
  const ahora = Date.now()
  if (cacheRates && ahora - cacheRates.ts < 3600_000 && cacheRates.rates[codigo]) {
    return cacheRates.rates[codigo]
  }
  try {
    const resp = await fetch('https://open.er-api.com/v6/latest/EUR')
    const data = (await resp.json()) as { result?: string; rates?: Record<string, number> }
    if (data.result === 'success' && data.rates) {
      cacheRates = { base: 'EUR', rates: data.rates, ts: ahora }
      if (data.rates[codigo]) return data.rates[codigo]
    }
  } catch {
    // Sin red: se usa el respaldo.
  }
  return RESPALDO_EUR[codigo] ?? 1
}

// Convierte un importe de EUR a la moneda indicada.
export async function convertirDesdeEur(valorEur: number, codigo: string): Promise<number> {
  const tc = await tipoCambioDesdeEur(codigo)
  return valorEur * tc
}
