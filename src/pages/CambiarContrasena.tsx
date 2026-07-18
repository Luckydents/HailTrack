import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

export function CambiarContrasena() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    setGuardando(true)
    setError(null)
    const { error: err } = await supabase.auth.updateUser({
      password,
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
          Contraseña nueva
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="mensaje-error">{error}</p>}
        <button type="submit" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar'}</button>
      </form>
    </div>
  )
}
