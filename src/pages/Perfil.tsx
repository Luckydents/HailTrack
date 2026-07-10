import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { capitalizarPalabras } from '../lib/texto'
import { NavPrincipal } from '../components/NavPrincipal'

export function Perfil() {
  const { session } = useAuth()
  const [searchParams] = useSearchParams()
  const passwordRef = useRef<HTMLInputElement>(null)

  const [email, setEmail] = useState(session?.user.email ?? '')
  const [nombre, setNombre] = useState((session?.user.user_metadata?.nombre as string) ?? '')
  const [password, setPassword] = useState('')
  const [confirmarPassword, setConfirmarPassword] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)

  useEffect(() => {
    if (searchParams.get('foco') === 'password') passwordRef.current?.focus()
  }, [searchParams])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setExito(null)

    if (password && password !== confirmarPassword) {
      setError('Las contraseñas no coinciden')
      return
    }
    if (password && password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres')
      return
    }

    setGuardando(true)

    const cambios: { email?: string; password?: string; data: { nombre: string } } = {
      data: { nombre },
    }
    if (email !== session?.user.email) cambios.email = email
    if (password) cambios.password = password

    const { error: errorAuth } = await supabase.auth.updateUser(cambios)

    setGuardando(false)

    if (errorAuth) {
      setError('No se pudo guardar: ' + errorAuth.message)
      return
    }

    setPassword('')
    setConfirmarPassword('')
    setExito(
      cambios.email
        ? 'Guardado. Revisa tu email para confirmar el cambio de dirección.'
        : 'Cambios guardados.'
    )
  }

  return (
    <div className="pantalla">
      <NavPrincipal />
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Mi perfil</h1>
      </header>

      <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
        <label>
          Nombre
          <input
            value={nombre}
            onChange={(e) => setNombre(capitalizarPalabras(e.target.value))}
            placeholder="Nombre completo"
          />
        </label>

        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label>
          Nueva contraseña
          <input
            ref={passwordRef}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Dejar en blanco para no cambiarla"
          />
        </label>

        <label>
          Confirmar contraseña
          <input
            type="password"
            value={confirmarPassword}
            onChange={(e) => setConfirmarPassword(e.target.value)}
          />
        </label>

        {error && <p className="mensaje-error">{error}</p>}
        {exito && <p className="nota-campo">{exito}</p>}

        <button type="submit" disabled={guardando}>
          {guardando ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </form>
    </div>
  )
}
