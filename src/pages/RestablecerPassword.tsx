import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { errorDePassword, REGLAS_PASSWORD } from '../lib/password'

// Página a la que lleva el enlace del email de "He olvidado mi contraseña".
// Supabase, al abrir el enlace, establece una sesión de recuperación (detecta
// los tokens en la URL). Aquí el usuario fija su nueva contraseña con
// auth.updateUser({ password }).
export function RestablecerPassword() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [hecho, setHecho] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (password !== confirmar) {
      setError('Las contraseñas no coinciden')
      return
    }
    const motivo = errorDePassword(password)
    if (motivo) {
      setError(motivo)
      return
    }

    setGuardando(true)
    const { error } = await supabase.auth.updateUser({ password })
    setGuardando(false)

    if (error) {
      setError(
        'No se pudo cambiar la contraseña. El enlace puede haber caducado; pide uno nuevo desde ' +
          '"He olvidado mi contraseña".'
      )
      return
    }
    setHecho(true)
  }

  return (
    <div className="pantalla-centrada">
      <form className="tarjeta formulario-login" onSubmit={handleSubmit}>
        <h1>Nueva contraseña</h1>

        {hecho ? (
          <>
            <p className="nota-campo">Contraseña actualizada.</p>
            <button type="button" onClick={() => navigate('/')}>
              Continuar
            </button>
          </>
        ) : (
          <>
            <label>
              Nueva contraseña
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoFocus
              />
              <span className="nota-campo">{REGLAS_PASSWORD}</span>
            </label>
            <label>
              Confirmar contraseña
              <input
                type="password"
                value={confirmar}
                onChange={(e) => setConfirmar(e.target.value)}
                required
              />
            </label>

            {error && <p className="mensaje-error">{error}</p>}

            <button type="submit" disabled={guardando}>
              {guardando ? 'Guardando...' : 'Cambiar contraseña'}
            </button>
          </>
        )}
      </form>
    </div>
  )
}
