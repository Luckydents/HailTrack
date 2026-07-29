import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { capitalizarPalabras } from '../lib/texto'
import { errorDePassword, REGLAS_PASSWORD } from '../lib/password'

export function Login() {
  const { session } = useAuth()
  const [modo, setModo] = useState<'login' | 'signup' | 'reset'>('login')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmarPassword, setConfirmarPassword] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [mensajeExito, setMensajeExito] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  if (session) return <Navigate to="/" replace />

  function cambiarModo(nuevoModo: 'login' | 'signup' | 'reset') {
    setModo(nuevoModo)
    setError(null)
    setMensajeExito(null)
    setPassword('')
    setConfirmarPassword('')
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setMensajeExito(null)
    setEnviando(true)

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/restablecer`,
    })
    setEnviando(false)

    // No se revela si el email existe o no (buena práctica): mismo mensaje.
    if (error) {
      setError('No se pudo enviar el email. Inténtalo de nuevo.')
      return
    }
    setMensajeExito('Si el email existe, te hemos enviado un enlace para restablecer la contraseña.')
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
    const motivo = errorDePassword(password)
    if (motivo) {
      setError(motivo)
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
        onSubmit={modo === 'login' ? handleLogin : modo === 'signup' ? handleSignup : handleReset}
      >
        <div className="login-marca">
          <h1 className="login-logo logo-marca">
            <b>PDR</b>Track
          </h1>
        </div>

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

        {modo !== 'reset' && (
          <label>
            Contraseña
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
        )}

        {modo === 'signup' && <p className="nota-campo">{REGLAS_PASSWORD}</p>}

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
              : modo === 'signup'
                ? 'Creando cuenta...'
                : 'Enviando...'
            : modo === 'login'
              ? 'Entrar'
              : modo === 'signup'
                ? 'Crear cuenta'
                : 'Enviar enlace'}
        </button>

        {modo === 'reset' ? (
          <button type="button" className="boton-enlace" onClick={() => cambiarModo('login')}>
            Volver a iniciar sesión
          </button>
        ) : (
          <>
            <button
              type="button"
              className="boton-enlace"
              onClick={() => cambiarModo(modo === 'login' ? 'signup' : 'login')}
            >
              {modo === 'login' ? 'Crear cuenta' : '¿Ya tienes cuenta? Inicia sesión'}
            </button>
            {modo === 'login' && (
              <button type="button" className="boton-enlace" onClick={() => cambiarModo('reset')}>
                He olvidado mi contraseña
              </button>
            )}
          </>
        )}
      </form>
    </div>
  )
}
