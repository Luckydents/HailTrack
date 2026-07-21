import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabaseClient'
import { type ReparacionFormulario, type TipoTrabajo, type Entidad } from '../lib/tipos'
import { sugerirCampana } from '../lib/campanaSugerida'
import { CampoFoto } from './CampoFoto'
import { SelectorEntidad } from './SelectorEntidad'
import { SelectorEmpresaOColaboradora } from './SelectorEmpresaOColaboradora'
import { SelectorCampana } from './SelectorCampana'
import { AvisoCampana } from './AvisoCampana'
import { COLORES, MARCAS, PAISES, modelosDeMarca } from '../lib/referenciaVehiculo'
import { MatriculaCasillas } from './MatriculaCasillas'

const TIPOS_TRABAJO: TipoTrabajo[] = ['Granizo', 'Golpes y colisiones', 'Otros servicios']

interface Props {
  datos: ReparacionFormulario
  actualizar: <K extends keyof ReparacionFormulario>(campo: K, valor: ReparacionFormulario[K]) => void
  vehiculoId: string
  soloLectura?: boolean
  porcentajeManual: boolean
  setPorcentajeManual: (v: boolean) => void
  // "presupuesto": paso 1 del asistente de crear presupuesto — oculta campos
  // que solo tienen sentido una vez la reparación está en marcha (tipo de
  // trabajo, porcentaje de reparto, horas invertidas). La ficha de
  // reparación (FichaReparacion) sigue mostrándolos todos como siempre.
  contexto?: 'reparacion' | 'presupuesto'
  // El tipo de trabajo se elige al CREAR el presupuesto y a partir de ahí queda
  // fijo (define el desglose). Por eso la ficha lo bloquea, pero el asistente de
  // creación NO: ahí hay que poder elegirlo.
  tipoTrabajoBloqueado?: boolean
  // Campos específicos de cada pantalla (nº de presupuesto, empresa
  // colaboradora, fotos laterales) que van dentro de estos mismos
  // fieldsets en vez de duplicarlos aparte.
  extraDatosGenerales?: ReactNode
  extraFotos?: ReactNode
  // Cuando viene (solo en crear presupuesto): filtra el desplegable de Cliente a
  // los clientes de esa empresa colaboradora, y "+" los crea en su cuenta.
  colaboradoraId?: string | null
}

export function CamposDatosVehiculo({
  datos,
  actualizar,
  vehiculoId,
  soloLectura = false,
  porcentajeManual,
  setPorcentajeManual,
  contexto = 'reparacion',
  tipoTrabajoBloqueado = false,
  extraDatosGenerales,
  extraFotos,
  colaboradoraId = null,
}: Props) {
  const esPresupuesto = contexto === 'presupuesto'

  const [clienteEntidad, setClienteEntidad] = useState<Entidad | null>(null)
  const [empresaEntidad, setEmpresaEntidad] = useState<Entidad | null>(null)

  // Carga (o recarga) la entidad de una tabla por id; null si no hay id.
  async function cargarEntidad(
    tabla: 'clientes' | 'empresas',
    id: string | null
  ): Promise<Entidad | null> {
    if (!id) return null
    const { data } = await supabase.from(tabla).select('*').eq('id', id).single()
    return (data as Entidad) ?? null
  }

  async function recargarEntidades() {
    setClienteEntidad(await cargarEntidad('clientes', datos.cliente_id))
    setEmpresaEntidad(await cargarEntidad('empresas', datos.empresa_id))
  }

  useEffect(() => {
    let vivo = true
    cargarEntidad('clientes', datos.cliente_id).then((e) => {
      if (vivo) setClienteEntidad(e)
    })
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.cliente_id])

  useEffect(() => {
    let vivo = true
    cargarEntidad('empresas', datos.empresa_id).then((e) => {
      if (vivo) setEmpresaEntidad(e)
    })
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.empresa_id])

  // Autorelleno: si el campo campaña está vacío, sugerir a partir de las por
  // defecto de cliente y empresa. No pisa lo tecleado (lo garantiza el helper) y
  // no actúa en solo lectura.
  useEffect(() => {
    if (soloLectura) return
    const { sugerida } = sugerirCampana({
      clienteCampana: clienteEntidad?.campana ?? null,
      empresaCampana: empresaEntidad?.campana ?? null,
      actual: datos.campana,
    })
    if (sugerida != null && sugerida !== (datos.campana ?? '')) {
      actualizar('campana', sugerida)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteEntidad, empresaEntidad])

  return (
    <>
      <fieldset disabled={soloLectura}>
        <legend>Datos generales</legend>

        <div className="grid-campos grid-cabecera">
          <SelectorCampana valor={datos.campana} onCambiar={(nombre) => actualizar('campana', nombre)} />

          <label>
            Tipo de trabajo
            <select
              name="tipo_trabajo"
              value={datos.tipo_trabajo}
              // Se bloquea solo en la ficha (ya creado); en el asistente de
              // creación hay que poder elegirlo.
              disabled={tipoTrabajoBloqueado}
              onChange={(e) => actualizar('tipo_trabajo', e.target.value as TipoTrabajo)}
            >
              {TIPOS_TRABAJO.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          {!esPresupuesto && (
            <SelectorEmpresaOColaboradora
              empresaId={datos.empresa_id}
              empresaColaboradoraId={datos.empresa_colaboradora_id}
              onCambiarEmpresa={(id, entidad) => {
                actualizar('empresa_id', id)
                if (!porcentajeManual && entidad) actualizar('porcentaje', entidad.porcentaje)
              }}
              onCambiarColaboradora={(id) => actualizar('empresa_colaboradora_id', id)}
            />
          )}

          <SelectorEntidad
            tabla="clientes"
            etiqueta="Cliente"
            valor={datos.cliente_id}
            creadoPorFiltro={colaboradoraId}
            onCambiar={(id, entidad) => {
              actualizar('cliente_id', id)
              if (!porcentajeManual && entidad) actualizar('porcentaje', entidad.porcentaje)
            }}
            requerido
          />

          {!esPresupuesto && (
            <label>
              Porcentaje (%)
              <input
                name="porcentaje"
                type="number"
                step="1"
                value={datos.porcentaje}
                onChange={(e) => {
                  setPorcentajeManual(true)
                  actualizar('porcentaje', Number(e.target.value))
                }}
              />
            </label>
          )}

          {extraDatosGenerales}

          {!soloLectura && (
            <AvisoCampana
              campanaElegida={datos.campana}
              cliente={clienteEntidad}
              empresa={empresaEntidad}
              onActualizado={recargarEntidades}
            />
          )}
        </div>
      </fieldset>

      <fieldset disabled={soloLectura}>
        <legend>Datos del vehículo</legend>

        <div className="grid-campos">
          <label>
            Marca
            <input
              name="marca"
              list="lista-marcas"
              value={datos.marca ?? ''}
              onChange={(e) => actualizar('marca', e.target.value)}
            />
            <datalist id="lista-marcas">
              {MARCAS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>
          <label>
            Modelo
            <input
              name="modelo"
              list="lista-modelos"
              value={datos.modelo ?? ''}
              onChange={(e) => actualizar('modelo', e.target.value)}
            />
            <datalist id="lista-modelos">
              {modelosDeMarca(datos.marca).map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>
          <label>
            Color
            <input
              name="color"
              list="lista-colores"
              value={datos.color ?? ''}
              onChange={(e) => actualizar('color', e.target.value)}
            />
            <datalist id="lista-colores">
              {COLORES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
        </div>

        {/* País (mini, solo el código), Matrícula (amplia) y Bastidor (más
            estrecho) en su propia fila, para dar el máximo espacio a la matrícula. */}
        <div className="fila-matricula">
          <label className="campo-pais">
            País
            <select
              name="pais"
              className="select-pais"
              value={datos.pais ?? ''}
              onChange={(e) => actualizar('pais', e.target.value)}
              title={datos.pais || 'País'}
            >
              <option value="">—</option>
              {PAISES.map((p) => (
                <option key={p.codigo} value={p.nombre} title={p.nombre}>
                  {p.codigo}
                </option>
              ))}
            </select>
          </label>
          <label className="campo-matricula">
            Matrícula
            <MatriculaCasillas
              pais={datos.pais}
              value={datos.matricula ?? ''}
              onChange={(v) => actualizar('matricula', v)}
              disabled={soloLectura}
            />
          </label>
          <label className="campo-bastidor">
            Bastidor (VIN)
            <input
              name="bastidor"
              value={datos.bastidor ?? ''}
              onChange={(e) => actualizar('bastidor', e.target.value)}
            />
          </label>
        </div>

        {!esPresupuesto && (
          <div className="grid-campos">
            <label>
              Horas invertidas
              <input
                name="horas_invertidas"
                type="number"
                min={0}
                step="0.5"
                placeholder="Ej: 4.5"
                value={datos.horas_invertidas ?? ''}
                onChange={(e) =>
                  actualizar('horas_invertidas', e.target.value === '' ? null : Number(e.target.value))
                }
              />
            </label>
          </div>
        )}

        <div className="fotos-coche">
          <CampoFoto
            label="Foto frontal"
            ruta={datos.foto_frontal_url}
            carpetaId={vehiculoId}
            nombreArchivo="frontal"
            soloLectura={soloLectura}
            onSubido={(ruta) => actualizar('foto_frontal_url', ruta)}
          />
          <CampoFoto
            label="Foto trasera"
            ruta={datos.foto_trasera_url}
            carpetaId={vehiculoId}
            nombreArchivo="trasera"
            soloLectura={soloLectura}
            onSubido={(ruta) => actualizar('foto_trasera_url', ruta)}
          />
          <CampoFoto
            label="Foto bastidor (VIN)"
            ruta={datos.foto_bastidor_url}
            carpetaId={vehiculoId}
            nombreArchivo="bastidor"
            soloLectura={soloLectura}
            onSubido={(ruta) => actualizar('foto_bastidor_url', ruta)}
          />
        </div>

        {extraFotos}
      </fieldset>
    </>
  )
}
