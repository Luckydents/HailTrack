import { useEffect, useState, type FocusEvent } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros } from '../lib/calculo'
import { useAuth } from '../contexts/AuthContext'
import {
  calcularSubtotalPanel,
  horasPorPanel,
  type FactoresValor,
  type FilaMatriz,
} from '../lib/precioMatriz'
import { GRUPOS_PANELES, PANELES } from '../lib/paneles'
import { SelectorColaboradora } from '../components/SelectorColaboradora'

interface LineaPanel {
  panel: string
  golpesS: number
  golpesM: number
  golpesL: number
  golpesXl: number
  aluminum: boolean
  pushToPaint: boolean
  pegamento: boolean
}

function seleccionarAlEnfocar(e: FocusEvent<HTMLInputElement>) {
  e.target.select()
}

function lineaVacia(panel: string): LineaPanel {
  return {
    panel,
    golpesS: 0,
    golpesM: 0,
    golpesL: 0,
    golpesXl: 0,
    aluminum: false,
    pushToPaint: false,
    pegamento: false,
  }
}

export function PresupuestoForm() {
  const { reparacionId } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const esEmpresa = profile?.rol === 'empresa'

  const [matriz, setMatriz] = useState<FilaMatriz[]>([])
  const [lineas, setLineas] = useState<LineaPanel[]>(() => PANELES.map(lineaVacia))
  const [desmontaje, setDesmontaje] = useState(0)
  const [descuentoPct, setDescuentoPct] = useState(0)
  const [colaboradoraId, setColaboradoraId] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('precio_matriz')
      .select('*')
      .then(({ data }) => {
        setMatriz((data ?? []) as FilaMatriz[])
        setCargando(false)
      })
  }, [])

  const tarifaHora = profile?.tarifa_hora ?? 80
  const factoresValor: FactoresValor = {
    aluminum: profile?.factor_aluminum ?? 1.25,
    pushToPaint: profile?.factor_push_to_paint ?? 0.85,
    pegamento: profile?.factor_pegamento ?? 1.15,
  }

  function actualizarLinea(index: number, cambios: Partial<LineaPanel>) {
    setLineas((prev) => prev.map((l, i) => (i === index ? { ...l, ...cambios } : l)))
  }

  const subtotales = lineas.map((l) =>
    calcularSubtotalPanel(
      matriz,
      { s: l.golpesS, m: l.golpesM, l: l.golpesL, xl: l.golpesXl },
      { aluminum: l.aluminum, pushToPaint: l.pushToPaint, pegamento: l.pegamento },
      factoresValor,
      tarifaHora
    )
  )

  const totalPresupuesto = subtotales.reduce((acc, s) => acc + s, 0)
  const totalBruto = totalPresupuesto + desmontaje
  const importeDescuento = totalBruto * (descuentoPct / 100)
  const totalFacturar = totalBruto - importeDescuento

  let acumulado = 0
  const gruposConRango = GRUPOS_PANELES.map((grupo) => {
    const inicio = acumulado
    acumulado += grupo.paneles.length
    return { ...grupo, inicio }
  })

  const totalHoras = lineas.reduce(
    (acc, l) =>
      acc +
      horasPorPanel(matriz, 'S', l.golpesS) +
      horasPorPanel(matriz, 'M', l.golpesM) +
      horasPorPanel(matriz, 'L', l.golpesL) +
      horasPorPanel(matriz, 'XL', l.golpesXl),
    0
  )

  async function handleGuardar() {
    if (!profile?.nombre_fiscal?.trim()) {
      setError('Debes completar tu nombre fiscal para crear presupuestos.')
      return
    }

    setGuardando(true)
    setError(null)

    // Un presupuesto cuelga del VEHÍCULO, no de la reparación. Se crea para el
    // coche de esta reparación, y hereda su pagador y su campaña.
    const { data: reparacion } = await supabase
      .from('reparaciones')
      .select('vehiculo_id, cliente_id, empresa_id, campana')
      .eq('id', reparacionId)
      .single()

    if (!reparacion) {
      setGuardando(false)
      setError('No se encontró la reparación.')
      return
    }

    const { data: presupuesto, error: errorPresupuesto } = await supabase
      .from('presupuestos')
      .insert({
        vehiculo_id: reparacion.vehiculo_id,
        cliente_id: reparacion.cliente_id,
        empresa_id: reparacion.empresa_id,
        campana: reparacion.campana,
        tarifa_hora: tarifaHora,
        total_horas: totalHoras,
        total_desmontaje: desmontaje,
        total_presupuesto: totalPresupuesto,
        descuento_pct: descuentoPct,
        total_facturar: totalFacturar,
        empresa_colaboradora_id: colaboradoraId,
      })
      .select('id')
      .single()

    if (errorPresupuesto || !presupuesto) {
      setGuardando(false)
      setError('No se pudo guardar: ' + (errorPresupuesto?.message ?? ''))
      return
    }

    const filas = lineas.map((l, i) => ({
      presupuesto_id: presupuesto.id,
      panel: l.panel,
      golpes_s: l.golpesS,
      golpes_m: l.golpesM,
      golpes_l: l.golpesL,
      golpes_xl: l.golpesXl,
      factor_aluminum: l.aluminum,
      factor_push_to_paint: l.pushToPaint,
      factor_pegamento: l.pegamento,
      subtotal_panel: subtotales[i],
    }))

    const { error: errorLineas } = await supabase.from('presupuesto_lineas').insert(filas)

    setGuardando(false)

    if (errorLineas) {
      setError('Presupuesto guardado pero hubo un error con las líneas: ' + errorLineas.message)
      return
    }

    navigate(`/reparaciones/${reparacionId}`)
  }

  if (cargando) return <p className="mensaje-carga">Cargando...</p>

  if (!profile?.nombre_fiscal?.trim()) {
    return (
      <div className="pantalla">
        <header className="cabecera-pagina">
          <Link to={`/reparaciones/${reparacionId}`} className="enlace-volver">
            ← Volver
          </Link>
          <h1>Nuevo presupuesto</h1>
        </header>
        <p className="mensaje-error">Debes completar tu nombre fiscal para crear presupuestos.</p>
        <Link to="/perfil" className="boton-secundario">
          Ir a perfil
        </Link>
      </div>
    )
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to={`/reparaciones/${reparacionId}`} className="enlace-volver">
          ← Volver
        </Link>
        <h1>Nuevo presupuesto</h1>
      </header>

      <div className="tarjeta formulario-ficha">
        <div className="precio-destacado">
          <span>Total a facturar</span>
          <strong>{formatearEuros(totalFacturar)}</strong>
        </div>

        <div className="grupos-paneles">
          {gruposConRango.map((grupo) => (
            <div key={grupo.vista} className="grupo-paneles">
              <h3>{grupo.vista}</h3>
              {grupo.paneles.map((_, j) => {
                const i = grupo.inicio + j
                const linea = lineas[i]
                return (
                  <fieldset key={i}>
                    <legend>{linea.panel}</legend>
                    <div className="grid-campos">
                      <label>
                        S
                        <input
                          type="number"
                          min={0}
                          value={linea.golpesS}
                          onChange={(e) => actualizarLinea(i, { golpesS: Number(e.target.value) })}
                          onFocus={seleccionarAlEnfocar}
                        />
                      </label>
                      <label>
                        M
                        <input
                          type="number"
                          min={0}
                          value={linea.golpesM}
                          onChange={(e) => actualizarLinea(i, { golpesM: Number(e.target.value) })}
                          onFocus={seleccionarAlEnfocar}
                        />
                      </label>
                      <label>
                        L
                        <input
                          type="number"
                          min={0}
                          value={linea.golpesL}
                          onChange={(e) => actualizarLinea(i, { golpesL: Number(e.target.value) })}
                          onFocus={seleccionarAlEnfocar}
                        />
                      </label>
                      <label>
                        XL
                        <input
                          type="number"
                          min={0}
                          value={linea.golpesXl}
                          onChange={(e) => actualizarLinea(i, { golpesXl: Number(e.target.value) })}
                          onFocus={seleccionarAlEnfocar}
                        />
                      </label>
                    </div>
                    <div className="checks-fila">
                      <label className="etiqueta-checkbox">
                        <input
                          type="checkbox"
                          checked={linea.aluminum}
                          onChange={(e) => actualizarLinea(i, { aluminum: e.target.checked })}
                        />
                        Aluminio
                      </label>
                      <label className="etiqueta-checkbox">
                        <input
                          type="checkbox"
                          checked={linea.pushToPaint}
                          onChange={(e) => actualizarLinea(i, { pushToPaint: e.target.checked })}
                        />
                        Push to paint
                      </label>
                      <label className="etiqueta-checkbox">
                        <input
                          type="checkbox"
                          checked={linea.pegamento}
                          onChange={(e) => actualizarLinea(i, { pegamento: e.target.checked })}
                        />
                        Pegamento
                      </label>
                    </div>
                    <p className="nota-campo">Subtotal: {formatearEuros(subtotales[i])}</p>
                  </fieldset>
                )
              })}
            </div>
          ))}
        </div>

        {!esEmpresa && (
          <fieldset>
            <legend>Empresa colaboradora</legend>
            <SelectorColaboradora valor={colaboradoraId} onCambiar={setColaboradoraId} />
          </fieldset>
        )}

        <fieldset>
          <legend>Desmontaje</legend>
          <label>
            Importe (€)
            <input
              type="number"
              step="0.01"
              min={0}
              value={desmontaje}
              onChange={(e) => setDesmontaje(Number(e.target.value))}
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>Descuento</legend>
          <label>
            Porcentaje (%)
            <input
              type="number"
              step="1"
              min={0}
              max={100}
              value={descuentoPct}
              onChange={(e) => setDescuentoPct(Number(e.target.value))}
              onFocus={seleccionarAlEnfocar}
            />
          </label>
          {descuentoPct > 0 && <p className="nota-campo">Descuento: -{formatearEuros(importeDescuento)}</p>}
        </fieldset>

        {error && <p className="mensaje-error">{error}</p>}

        <button type="button" disabled={guardando} onClick={handleGuardar}>
          {guardando ? 'Guardando...' : 'Guardar presupuesto'}
        </button>
      </div>
    </div>
  )
}
