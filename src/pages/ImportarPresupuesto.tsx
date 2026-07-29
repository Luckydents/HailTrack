import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { uuid } from '../lib/uuid'
import { useAuth } from '../contexts/AuthContext'
import { formatearEuros } from '../lib/calculo'
import { subirArchivo, rutaConDueno } from '../lib/storage'
import { extraerPresupuestoPdf, type PresupuestoExtraido } from '../lib/extraerPresupuestoPdf'
import { CampoArchivo } from '../components/CampoArchivo'
import { SelectorEntidad } from '../components/SelectorEntidad'
import { SelectorColaboradora } from '../components/SelectorColaboradora'
import { Desplegable } from '../components/Desplegable'
import type { Entidad, OrigenPresupuesto } from '../lib/tipos'
import { EnlaceVolver } from '../components/EnlaceVolver'

// Los dos escenarios de presupuesto ajeno que se importan por PDF. El tercero
// (ambas empresas en PDRTrack) no pasa por aquí: ahí no hay PDF que importar,
// el presupuesto se asigna como empresa colaboradora.
const ORIGENES: { valor: OrigenPresupuesto; etiqueta: string; ayuda: string }[] = [
  {
    valor: 'importado_pdf',
    etiqueta: 'Absorbo el trabajo (la empresa de origen ya no participa)',
    ayuda: 'El cliente pasa a ser tuyo. La factura irá a nombre del cliente final.',
  },
  {
    valor: 'subcontrata_pdf',
    etiqueta: 'Me subcontratan (la empresa de origen no usa PDRTrack)',
    ayuda: 'La factura irá a nombre de la empresa de origen, no del cliente final.',
  },
]

type Paso = 'subir' | 'revisar'

export function ImportarPresupuesto() {
  const navigate = useNavigate()
  const { profile } = useAuth()

  const [paso, setPaso] = useState<Paso>('subir')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [extrayendo, setExtrayendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const [origen, setOrigen] = useState<OrigenPresupuesto>('importado_pdf')
  const [empresaOrigenId, setEmpresaOrigenId] = useState<string | null>(null)
  const [comisionOrigen, setComisionOrigen] = useState('0')
  const [tecnicoId, setTecnicoId] = useState<string | null>(null)

  // Datos extraídos, ya editables por el usuario.
  const [numPresupuesto, setNumPresupuesto] = useState('')
  const [marca, setMarca] = useState('')
  const [modelo, setModelo] = useState('')
  const [color, setColor] = useState('')
  const [matricula, setMatricula] = useState('')
  const [bastidor, setBastidor] = useState('')
  const [clienteId, setClienteId] = useState<string | null>(null)
  const [clienteEntidad, setClienteEntidad] = useState<Entidad | null>(null)
  const [total, setTotal] = useState('0')
  const [observaciones, setObservaciones] = useState('')
  const [clienteLeido, setClienteLeido] = useState('')

  function volcar(d: PresupuestoExtraido) {
    setNumPresupuesto(d.num_presupuesto ?? '')
    setMarca(d.marca ?? '')
    setModelo(d.modelo ?? '')
    setColor(d.color ?? '')
    setMatricula(d.matricula ?? '')
    setBastidor(d.bastidor ?? '')
    setClienteLeido(d.cliente_nombre ?? '')
    // Se usa la base imponible si viene; si no, el total leído. Los impuestos se
    // aplican al facturar, no aquí.
    setTotal(String(d.total_base ?? d.total ?? 0))
    setObservaciones(
      [d.empresa_emisora ? `Presupuesto original de ${d.empresa_emisora}` : null, d.observaciones]
        .filter(Boolean)
        .join('\n')
    )
  }

  async function analizar() {
    if (!archivo) return
    setExtrayendo(true)
    setError(null)
    try {
      volcar(await extraerPresupuestoPdf(archivo))
      setPaso('revisar')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer el PDF.')
    } finally {
      setExtrayendo(false)
    }
  }

  // Sin IA disponible (o si falla) siempre se puede rellenar a mano.
  function rellenarAMano() {
    setError(null)
    setPaso('revisar')
  }

  const totalNum = Number(total) || 0
  const faltaCliente = !clienteId
  const faltaEmpresaOrigen = origen === 'subcontrata_pdf' && !empresaOrigenId

  async function guardar() {
    if (!profile?.nombre_fiscal?.trim()) {
      setError('Debes completar tu nombre fiscal para crear presupuestos.')
      return
    }
    setGuardando(true)
    setError(null)

    const vehiculoId = uuid()
    const { error: errorVehiculo } = await supabase.from('vehiculos').upsert({
      id: vehiculoId,
      marca,
      modelo,
      color,
      matricula,
      bastidor,
    })
    if (errorVehiculo) {
      setGuardando(false)
      setError('No se pudo guardar el vehículo: ' + errorVehiculo.message)
      return
    }

    // El PDF original se guarda como prueba de dónde salió el presupuesto.
    let rutaPdf: string | null = null
    if (archivo) {
      try {
        const usuarioId = profile?.id
        if (!usuarioId) throw new Error('Sin usuario autenticado: no se puede subir el archivo.')
        rutaPdf = await subirArchivo(rutaConDueno(usuarioId, `presupuestos-origen/${vehiculoId}.pdf`), archivo)
      } catch {
        // No bloquea: el presupuesto vale igual, el PDF se puede volver a subir.
      }
    }

    const { data: presupuesto, error: errorPresupuesto } = await supabase
      .from('presupuestos')
      .insert({
        vehiculo_id: vehiculoId,
        cliente_id: clienteId,
        cliente_usuario_id: clienteEntidad?.usuario_id ?? null,
        campana: clienteEntidad?.campana ?? null,
        tipo_trabajo: 'Otros servicios',
        tarifa_hora: profile?.tarifa_hora ?? 0,
        total_horas: 0,
        total_desmontaje: 0,
        total_presupuesto: totalNum,
        total_facturar: totalNum,
        tecnico_colaborador_id: tecnicoId,
        origen_tipo: origen,
        empresa_origen_id: origen === 'subcontrata_pdf' ? empresaOrigenId : null,
        comision_origen_pct: Number(comisionOrigen) || 0,
        pdf_origen_url: rutaPdf,
        observaciones: observaciones || null,
      })
      .select('id')
      .single()

    if (errorPresupuesto || !presupuesto) {
      // El vehículo se escribió justo antes y no hay transacción desde el
      // cliente: sin esto quedaría un coche sin presupuesto ni reparación
      // ensuciando la pantalla de Vehículos.
      await supabase.from('vehiculos').delete().eq('id', vehiculoId)
      setGuardando(false)
      setError('No se pudo guardar el presupuesto: ' + (errorPresupuesto?.message ?? ''))
      return
    }

    // Una sola línea con el importe del presupuesto original: el desglose real
    // vive en el PDF de la otra empresa, no se reinventa aquí.
    await supabase.from('presupuesto_lineas').insert({
      presupuesto_id: presupuesto.id,
      panel: numPresupuesto ? `Presupuesto original ${numPresupuesto}` : 'Presupuesto original',
      es_servicio: true,
      servicio_titulo: numPresupuesto
        ? `Presupuesto original ${numPresupuesto}`
        : 'Presupuesto original',
      servicio_cantidad: 1,
      servicio_precio_unitario: totalNum,
      subtotal_panel: totalNum,
    })

    setGuardando(false)
    navigate(`/presupuestos/${presupuesto.id}`)
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/presupuestos" />
        <h1>Presupuesto externo</h1>
      </header>

      {paso === 'subir' && (
        <div className="tarjeta formulario-ficha">
          <p className="nota-campo">
            Sube el PDF del presupuesto que hizo la otra empresa. Se leerán los datos
            automáticamente y podrás revisarlos antes de guardar.
          </p>

          <CampoArchivo
            accept={{ 'application/pdf': ['.pdf'] }}
            onArchivo={(f) => {
              setArchivo(f)
              setError(null)
            }}
            esPdf={!!archivo}
            previewUrl={archivo ? archivo.name : null}
          />
          {archivo && <p className="nota-campo">{archivo.name}</p>}

          {error && <p className="mensaje-error">{error}</p>}

          <div className="acciones-lista">
            <button
              type="button"
              className="boton-cta"
              disabled={!archivo || extrayendo}
              onClick={analizar}
            >
              {extrayendo ? 'Leyendo el PDF...' : 'Extraer datos con IA'}
            </button>
            <button type="button" className="boton-secundario" onClick={rellenarAMano}>
              Rellenar a mano
            </button>
          </div>
        </div>
      )}

      {paso === 'revisar' && (
        <div className="tarjeta formulario-ficha">
          <p className="nota-campo">Revisa los datos leídos y corrige lo que haga falta.</p>

          <fieldset>
            <legend>Origen del presupuesto</legend>
            <label>
              Situación
              <Desplegable
                valor={origen}
                onCambiar={(v) => setOrigen(v as OrigenPresupuesto)}
                opciones={ORIGENES.map((o) => ({ valor: o.valor, etiqueta: o.etiqueta }))}
              />
            </label>
            <p className="nota-campo">{ORIGENES.find((o) => o.valor === origen)?.ayuda}</p>

            {origen === 'subcontrata_pdf' && (
              <SelectorEntidad
                tabla="empresas"
                etiqueta="Empresa de origen (a quién se le factura)"
                valor={empresaOrigenId}
                onCambiar={(id) => setEmpresaOrigenId(id)}
                requerido
              />
            )}

            <label>
              Comisión para la empresa de origen (%)
              <input
                type="number"
                step="0.01"
                min={0}
                max={100}
                value={comisionOrigen}
                onChange={(e) => setComisionOrigen(e.target.value)}
                onFocus={(e) => e.target.select()}
              />
            </label>

            <SelectorColaboradora
              valor={tecnicoId}
              onCambiar={setTecnicoId}
              rolFiltro="tecnico"
              etiqueta="Asignar a técnico colaborador (opcional)"
              vacio="Sin técnico colaborador"
            />
          </fieldset>

          <fieldset>
            <legend>Vehículo</legend>
            <div className="grid-campos">
              <label>
                Marca
                <input value={marca} onChange={(e) => setMarca(e.target.value)} />
              </label>
              <label>
                Modelo
                <input value={modelo} onChange={(e) => setModelo(e.target.value)} />
              </label>
              <label>
                Color
                <input value={color} onChange={(e) => setColor(e.target.value)} />
              </label>
              <label>
                Matrícula
                <input value={matricula} onChange={(e) => setMatricula(e.target.value)} />
              </label>
              <label>
                Bastidor (VIN)
                <input value={bastidor} onChange={(e) => setBastidor(e.target.value)} />
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Cliente</legend>
            {clienteLeido && (
              <p className="nota-campo">En el PDF pone: {clienteLeido}</p>
            )}
            <SelectorEntidad
              tabla="clientes"
              etiqueta="Cliente"
              valor={clienteId}
              onCambiar={(id, entidad) => {
                setClienteId(id)
                setClienteEntidad(entidad)
              }}
              requerido
            />
            {faltaCliente && <p className="mensaje-error">El cliente es obligatorio</p>}
          </fieldset>

          <fieldset>
            <legend>Presupuesto</legend>
            <div className="grid-campos">
              <label>
                Nº del presupuesto original
                <input
                  value={numPresupuesto}
                  onChange={(e) => setNumPresupuesto(e.target.value)}
                />
              </label>
              <label>
                Total a facturar (€)
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={total}
                  onChange={(e) => setTotal(e.target.value)}
                  onFocus={(e) => e.target.select()}
                />
              </label>
            </div>
            <div className="precio-destacado">
              <span>Total del presupuesto</span>
              <strong>{formatearEuros(totalNum)}</strong>
            </div>
            <label>
              Observaciones
              <textarea
                rows={3}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
              />
            </label>
          </fieldset>

          {faltaEmpresaOrigen && (
            <p className="mensaje-error">
              Elige la empresa de origen: es a quien se le va a facturar.
            </p>
          )}
          {error && <p className="mensaje-error">{error}</p>}

          <div className="acciones-lista">
            <button type="button" className="boton-secundario" onClick={() => setPaso('subir')}>
              ← Atrás
            </button>
            <button
              type="button"
              className="boton-cta"
              disabled={guardando || faltaCliente || faltaEmpresaOrigen}
              onClick={guardar}
            >
              {guardando ? 'Guardando...' : 'Guardar presupuesto'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
