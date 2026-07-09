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
