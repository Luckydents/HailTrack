import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Desplegable } from './Desplegable'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { capitalizarPalabras } from '../lib/texto'
import { CampoFoto } from './CampoFoto'
import type { DatosFiscales, ComisionModo } from '../lib/tipos'
import { MONEDAS } from '../lib/moneda'
import { errorDePassword, REGLAS_PASSWORD } from '../lib/password'

type Pestana = 'cuenta' | 'seguridad'

function datosFiscalesVacios(): DatosFiscales {
  return { calle: '', ciudad: '', codigo_postal: '', provincia: '', pais: '' }
}

// Formulario de "Ajustes" (Instrucción 1.11): mismo contenido y misma lógica
// de guardado de siempre, reutilizado tanto en la página /perfil (para los
// enlaces "Ir a perfil" desde otras pantallas) como dentro del modal de
// Ajustes que abre el menú de usuario.
export function PerfilFormulario() {
  const { session, profile } = useAuth()
  const [searchParams] = useSearchParams()
  const passwordRef = useRef<HTMLInputElement>(null)

  const [pestana, setPestana] = useState<Pestana>(
    searchParams.get('foco') === 'password' ? 'seguridad' : 'cuenta'
  )

  const [email, setEmail] = useState(session?.user.email ?? '')
  const [nombre, setNombre] = useState((session?.user.user_metadata?.nombre as string) ?? '')
  const [nombreFiscal, setNombreFiscal] = useState('')
  const [nombreFiscalOriginal, setNombreFiscalOriginal] = useState('')
  const [nombreComercial, setNombreComercial] = useState('')
  const [mostrarNombreComercial, setMostrarNombreComercial] = useState(false)
  const [password, setPassword] = useState('')
  // Auth pide la contraseña actual para aceptar una nueva; solo se usa si se
  // está cambiando de verdad.
  const [passwordActual, setPasswordActual] = useState('')
  const [confirmarPassword, setConfirmarPassword] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)

  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [datosFiscales, setDatosFiscales] = useState<DatosFiscales>(datosFiscalesVacios())
  const [telefono, setTelefono] = useState('')
  const [personaContacto, setPersonaContacto] = useState('')
  const [moneda, setMoneda] = useState('EUR')
  // Texto (no número) para poder borrar el 0 y escribir decimales como "4.5"
  // sin que el estado controlado quite el punto intermedio.
  const [impuestosPctTexto, setImpuestosPctTexto] = useState('0')
  const [comisionPctTexto, setComisionPctTexto] = useState('0')
  const [comisionPiezaTexto, setComisionPiezaTexto] = useState('0')
  const [comisionPiezaModo, setComisionPiezaModo] = useState<ComisionModo>('incluida')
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
    setTelefono(profile.telefono ?? '')
    setPersonaContacto(profile.persona_contacto ?? '')
    setMoneda(profile.moneda ?? 'EUR')
    setImpuestosPctTexto(String(profile.impuestos_pct ?? 0))
    setComisionPctTexto(String(profile.comision_pct ?? 0))
    setComisionPiezaTexto(String(profile.comision_pieza_pct ?? 0))
    setComisionPiezaModo(profile.comision_pieza_modo ?? 'incluida')
    setNombreFiscal(profile.nombre_fiscal ?? '')
    setNombreFiscalOriginal(profile.nombre_fiscal ?? '')
    setNombreComercial(profile.nombre_comercial ?? '')
    setMostrarNombreComercial(profile.mostrar_nombre_comercial)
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
    if (password) {
      const motivo = errorDePassword(password)
      if (motivo) {
        setError(motivo)
        return
      }
      if (!passwordActual) {
        setError('Escribe tu contraseña actual para poder cambiarla.')
        return
      }
    }

    await guardarCambios()
  }

  async function guardarCambios() {
    setError(null)
    setExito(null)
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
          telefono: telefono || null,
          persona_contacto: personaContacto || null,
          moneda,
          impuestos_pct: Number(impuestosPctTexto) || 0,
          comision_pct: Number(comisionPctTexto) || 0,
          comision_pieza_pct: Number(comisionPiezaTexto) || 0,
          comision_pieza_modo: comisionPiezaModo,
          nombre_fiscal: nombreFiscal || null,
          nombre_comercial: nombreComercial || null,
          mostrar_nombre_comercial: mostrarNombreComercial && !!nombreComercial.trim(),
        })
        .eq('id', session.user.id)

      if (errorPerfil) {
        setGuardando(false)
        setError('No se pudo guardar el perfil: ' + errorPerfil.message)
        return
      }
    }

    const cambios: {
      email?: string
      password?: string
      current_password?: string
      data: { nombre: string }
    } = {
      data: { nombre },
    }
    if (email !== session?.user.email) cambios.email = email
    if (password) {
      cambios.password = password
      cambios.current_password = passwordActual
    }

    const { error: errorAuth } = await supabase.auth.updateUser(cambios)

    if (errorAuth) {
      setGuardando(false)
      setError('No se pudo guardar: ' + errorAuth.message)
      return
    }

    const cambioNombreFiscal = nombreFiscal !== nombreFiscalOriginal

    setGuardando(false)
    setPassword('')
    setConfirmarPassword('')
    setPasswordActual('')
    setNombreFiscalOriginal(nombreFiscal)
    setExito(
      cambios.email
        ? 'Guardado. Revisa tu email para confirmar el cambio de dirección.'
        : cambioNombreFiscal
          ? 'Nombre fiscal actualizado.'
          : 'Cambios guardados.'
    )
  }

  return (
    <>
      <div className="pestanas-ajustes" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'cuenta'}
          className={pestana === 'cuenta' ? 'activa' : ''}
          onClick={() => setPestana('cuenta')}
        >
          Cuenta
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'seguridad'}
          className={pestana === 'seguridad' ? 'activa' : ''}
          onClick={() => setPestana('seguridad')}
        >
          Seguridad
        </button>
      </div>

      <form className="formulario-ficha" onSubmit={handleSubmit}>
        {pestana === 'cuenta' && (
          <>
            <label>
              Nombre
              <input
                value={nombre}
                onChange={(e) => setNombre(capitalizarPalabras(e.target.value))}
                placeholder="Nombre completo"
              />
            </label>

            {session && (
              <CampoFoto
                label="Logo"
                ruta={logoUrl}
                carpetaId={session.user.id}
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

              <label>
                Nombre comercial
                <input
                  value={nombreComercial}
                  onChange={(e) => setNombreComercial(e.target.value)}
                  placeholder="Ej: Levabolli PDR"
                />
              </label>
              <label className="etiqueta-checkbox">
                <input
                  type="checkbox"
                  checked={mostrarNombreComercial}
                  disabled={!nombreComercial.trim()}
                  onChange={(e) => setMostrarNombreComercial(e.target.checked)}
                />
                Mostrar nombre comercial en presupuestos
              </label>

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
                <label>
                  Persona de contacto
                  <input
                    value={personaContacto}
                    onChange={(e) => setPersonaContacto(e.target.value)}
                  />
                </label>
                <label>
                  Teléfono
                  <input
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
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
                inputMode="decimal"
                value={impuestosPctTexto}
                onChange={(e) => setImpuestosPctTexto(e.target.value)}
                onFocus={(e) => e.target.select()}
                required
              />
            </label>

            <label>
              Moneda
              <Desplegable
                valor={moneda}
                onCambiar={setMoneda}
                opciones={MONEDAS.map((m) => ({
                  valor: m.codigo,
                  etiqueta: `${m.nombre} (${m.simbolo})`,
                }))}
              />
              <span className="nota-campo">
                Moneda general. Cada presupuesto puede cambiarla; los importes se convierten al
                tipo de cambio oficial.
              </span>
            </label>

            <label>
              Comisión (%)
              <input
                type="number"
                min={0}
                max={100}
                step="0.01"
                inputMode="decimal"
                value={comisionPctTexto}
                onChange={(e) => setComisionPctTexto(e.target.value)}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <p className="nota-campo">
              Tu parte del reparto cuando participas en un presupuesto. Se ve en las fichas, nunca en
              el PDF.
            </p>

            <fieldset>
              <legend>Cambio de pieza</legend>
              <label>
                Comisión por defecto (%)
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  inputMode="decimal"
                  value={comisionPiezaTexto}
                  onChange={(e) => setComisionPiezaTexto(e.target.value)}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <label>
                Cómo mostrarla en el PDF
                <Desplegable
                  valor={comisionPiezaModo}
                  onCambiar={(v) => setComisionPiezaModo(v as ComisionModo)}
                  opciones={[
                    { valor: 'incluida', etiqueta: 'Incluida en el precio de la pieza' },
                    { valor: 'aparte', etiqueta: 'Como línea de gestión aparte' },
                  ]}
                />
              </label>
            </fieldset>
          </>
        )}

        {pestana === 'seguridad' && (
          <>
            <label>
              Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <p className="nota-campo">
              Al cambiar el email se envía un enlace de confirmación a la nueva dirección; el cambio
              no se aplica hasta que lo confirmes.
            </p>

            <label>
              Nueva contraseña
              <input
                ref={passwordRef}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Dejar en blanco para no cambiarla"
                autoComplete="new-password"
              />
              <span className="nota-campo">{REGLAS_PASSWORD}</span>
            </label>

            <label>
              Confirmar contraseña
              <input
                type="password"
                value={confirmarPassword}
                onChange={(e) => setConfirmarPassword(e.target.value)}
                autoComplete="new-password"
              />
            </label>

            {/* Auth exige la contraseña actual para cambiarla
                (security_update_password_require_current_password). Solo se pide
                cuando de verdad se está cambiando. */}
            {password !== '' && (
              <label>
                Contraseña actual
                <input
                  type="password"
                  value={passwordActual}
                  onChange={(e) => setPasswordActual(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
            )}
          </>
        )}

        {error && <p className="mensaje-error">{error}</p>}
        {exito && <p className="nota-campo">{exito}</p>}

        <button type="submit" disabled={guardando}>
          {guardando ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </form>

    </>
  )
}
