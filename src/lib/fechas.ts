// Conversión entre timestamptz (ISO, tal como se guarda en Supabase) y el formato
// que necesita un <input type="datetime-local"> (hora local, sin zona horaria).

export function aInputDatetime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function deInputDatetime(valor: string): string | null {
  if (!valor) return null
  return new Date(valor).toISOString()
}

// Igual que las anteriores, pero para <input type="date"> (sin hora).
export function aInputDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function deInputDate(valor: string): string | null {
  if (!valor) return null
  return new Date(`${valor}T00:00:00`).toISOString()
}

export function hoyInputDate(): string {
  return aInputDate(new Date().toISOString())
}
