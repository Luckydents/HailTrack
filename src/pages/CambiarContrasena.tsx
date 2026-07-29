import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { errorDePassword, REGLAS_PASSWORD } from '../lib/password'

export function CambiarContrasena() {
  const navigate = useNavigate()
  const [passwordActual, setPasswordActual] = useState('')
  const [password, setPassword] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    const motivo = errorDePassword(password)
    if (motivo) {
      setError(motivo)
      return
    }
    setGuardando(true)
    setError(null)
    // Auth exige la contraseña actual para aceptar una nueva
    // (security_update_password_require_current_password). Aquí la actual es la
    // temporal que le han pasado al usuario al darlo de alta.
    const { error: err } = await supabase.auth.updateUser({
      password,
      current_password: passwordActual,
      data: { must_change_password: false },
    })
    setGuardando(false)
    if (err) {
      setError('No se pudo cambiar la contraseña: ' + err.message)
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <div className="pantalla">
      <form className="formulario-ficha tarjeta" onSubmit={guardar}>
        <h1>Cambia tu contraseña</h1>
        <p className="nota-campo">Es tu primer acceso: define una contraseña nueva.</p>
        <label>
          Contraseña temporal
          <input
            type="password"
            value={passwordActual}
            onChange={(e) => setPasswordActual(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        <label>
          Contraseña nueva
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
          />
          <span className="nota-campo">{REGLAS_PASSWORD}</span>
        </label>
        {error && <p className="mensaje-error">{error}</p>}
        <button type="submit" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar'}</button>
      </form>
    </div>
  )
}
