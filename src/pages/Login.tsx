import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { capitalizarPalabras } from '../lib/texto'

export function Login() {
  const { session } = useAuth()
  const [modo, setModo] = useState<'login' | 'signup'>('login')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmarPassword, setConfirmarPassword] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [mensajeExito, setMensajeExito] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  if (session) return <Navigate to="/" replace />

  function cambiarModo(nuevoModo: 'login' | 'signup') {
    setModo(nuevoModo)
    setError(null)
    setMensajeExito(null)
    setPassword('')
    setConfirmarPassword('')
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setEnviando(true)

    const { error } = await supabase.auth.signInWithPassword({ email, password })

    setEnviando(false)
    if (error) setError('Email o contraseña incorrectos.')
  }

  async function handleSignup(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (password !== confirmarPassword) {
      setError('Las contraseñas no coinciden')
      return
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres')
      return
    }

    setEnviando(true)
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { nombre } },
    })
    setEnviando(false)

    if (error) {
      setError(error.message)
      return
    }

    cambiarModo('login')
    setEmail('')
    setMensajeExito('Cuenta creada. Revisa tu email para confirmarla y luego inicia sesión.')
  }

  return (
    <div className="pantalla-centrada">
      <form
        className="tarjeta formulario-login"
        onSubmit={modo === 'login' ? handleLogin : handleSignup}
      >
        <h1>Gestión de temporada</h1>

        {mensajeExito && <p className="nota-campo">{mensajeExito}</p>}

        {modo === 'signup' && (
          <label>
            Nombre (opcional)
            <input
              value={nombre}
              onChange={(e) => setNombre(capitalizarPalabras(e.target.value))}
            />
          </label>
        )}

        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus
          />
        </label>

        <label>
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {modo === 'signup' && (
          <label>
            Confirmar contraseña
            <input
              type="password"
              value={confirmarPassword}
              onChange={(e) => setConfirmarPassword(e.target.value)}
              required
            />
          </label>
        )}

        {error && <p className="mensaje-error">{error}</p>}

        <button type="submit" disabled={enviando}>
          {enviando
            ? modo === 'login'
              ? 'Entrando...'
              : 'Creando cuenta...'
            : modo === 'login'
              ? 'Entrar'
              : 'Crear cuenta'}
        </button>

        <button
          type="button"
          className="boton-enlace"
          onClick={() => cambiarModo(modo === 'login' ? 'signup' : 'login')}
        >
          {modo === 'login' ? 'Crear cuenta' : '¿Ya tienes cuenta? Inicia sesión'}
        </button>
      </form>
    </div>
  )
}
