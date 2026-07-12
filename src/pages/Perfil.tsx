import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { capitalizarPalabras } from '../lib/texto'
import { CampoFoto } from '../components/CampoFoto'
import type { DatosFiscales } from '../lib/tipos'

function datosFiscalesVacios(): DatosFiscales {
  return { calle: '', ciudad: '', codigo_postal: '', provincia: '', pais: '' }
}

export function Perfil() {
  const { session, profile } = useAuth()
  const [searchParams] = useSearchParams()
  const passwordRef = useRef<HTMLInputElement>(null)

  const [email, setEmail] = useState(session?.user.email ?? '')
  const [nombre, setNombre] = useState((session?.user.user_metadata?.nombre as string) ?? '')
  const [nombreFiscal, setNombreFiscal] = useState('')
  const [password, setPassword] = useState('')
  const [confirmarPassword, setConfirmarPassword] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)

  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [datosFiscales, setDatosFiscales] = useState<DatosFiscales>(datosFiscalesVacios())
  const [impuestosPct, setImpuestosPct] = useState(0)
  const [perfilCargado, setPerfilCargado] = useState(false)

  useEffect(() => {
    if (searchParams.get('foco') === 'password') passwordRef.current?.focus()
  }, [searchParams])

  // Solo se sincroniza una vez, la primera vez que "profile" llega del
  // contexto. Supabase refresca el token de sesión en segundo plano de
  // forma periódica, y cada refresco dispara onAuthStateChange →
  // AuthContext vuelve a pedir el perfil y cambia la referencia de
  // "profile" — si este efecto reaccionara a cada cambio, pisaría lo que
  // el usuario esté editando con los valores viejos de la BD a mitad de
  // edición (bug real, verificado: los cambios se guardaban con éxito
  // pero con los valores de antes de la edición).
  useEffect(() => {
    if (!profile || perfilCargado) return
    setLogoUrl(profile.logo_url)
    setDatosFiscales({ ...datosFiscalesVacios(), ...(profile.datos_fiscales ?? {}) })
    setImpuestosPct(profile.impuestos_pct ?? 0)
    setNombreFiscal(profile.nombre_fiscal ?? '')
    setPerfilCargado(true)
  }, [profile, perfilCargado])

  function actualizarDatoFiscal(campo: keyof DatosFiscales, valor: string) {
    setDatosFiscales((prev) => ({ ...prev, [campo]: valor }))
  }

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

    // Importante: se guarda primero la tabla profiles y solo después se llama a
    // auth.updateUser(). auth.updateUser() dispara un evento de auth
    // (onAuthStateChange) que AuthContext usa para recargar el perfil desde la
    // BD; si esa recarga llega antes de guardar profiles, el useEffect de esta
    // pantalla resetea datosFiscales/impuestosPct/logoUrl a los valores viejos
    // justo antes de guardarlos, y el guardado "tiene éxito" pero no persiste
    // nada nuevo. Guardando profiles primero, esa recarga ya trae los valores
    // recién guardados.
    if (session) {
      const { error: errorPerfil } = await supabase
        .from('profiles')
        .update({
          logo_url: logoUrl,
          datos_fiscales: datosFiscales,
          impuestos_pct: impuestosPct,
          nombre_fiscal: nombreFiscal || null,
        })
        .eq('id', session.user.id)

      if (errorPerfil) {
        setGuardando(false)
        setError('No se pudo guardar el perfil: ' + errorPerfil.message)
        return
      }
    }

    const cambios: { email?: string; password?: string; data: { nombre: string } } = {
      data: { nombre },
    }
    if (email !== session?.user.email) cambios.email = email
    if (password) cambios.password = password

    const { error: errorAuth } = await supabase.auth.updateUser(cambios)

    if (errorAuth) {
      setGuardando(false)
      setError('No se pudo guardar: ' + errorAuth.message)
      return
    }

    setGuardando(false)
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

        {session && (
          <CampoFoto
            label="Logo"
            ruta={logoUrl}
            cocheId={session.user.id}
            carpetaBase="perfiles"
            nombreArchivo="logo"
            onSubido={(ruta) => setLogoUrl(ruta)}
          />
        )}

        <fieldset>
          <legend>Datos fiscales</legend>
          <label>
            Nombre fiscal / legal
            <input
              value={nombreFiscal}
              onChange={(e) => setNombreFiscal(e.target.value)}
              placeholder="Ej. Lucky Life Capital SLU"
            />
          </label>
          <p className="nota-campo">
            Sus 2 primeras letras se usan para numerar tus presupuestos (ej. "LU-P26-0000001").
          </p>
          <div className="grid-campos">
            <label>
              Calle
              <input
                value={datosFiscales.calle ?? ''}
                onChange={(e) => actualizarDatoFiscal('calle', e.target.value)}
              />
            </label>
            <label>
              Ciudad
              <input
                value={datosFiscales.ciudad ?? ''}
                onChange={(e) => actualizarDatoFiscal('ciudad', e.target.value)}
              />
            </label>
            <label>
              Código postal
              <input
                value={datosFiscales.codigo_postal ?? ''}
                onChange={(e) => actualizarDatoFiscal('codigo_postal', e.target.value)}
              />
            </label>
            <label>
              Provincia
              <input
                value={datosFiscales.provincia ?? ''}
                onChange={(e) => actualizarDatoFiscal('provincia', e.target.value)}
              />
            </label>
            <label>
              País
              <input
                value={datosFiscales.pais ?? ''}
                onChange={(e) => actualizarDatoFiscal('pais', e.target.value)}
              />
            </label>
          </div>
        </fieldset>

        <label>
          Impuestos (%)
          <input
            type="number"
            min={0}
            max={100}
            step="0.01"
            value={impuestosPct}
            onChange={(e) => setImpuestosPct(Number(e.target.value))}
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
