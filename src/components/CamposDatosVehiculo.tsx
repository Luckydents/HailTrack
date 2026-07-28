import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabaseClient'
import { type ReparacionFormulario, type TipoTrabajo, type Entidad } from '../lib/tipos'
import { sugerirCampana } from '../lib/campanaSugerida'
import { CampoFoto } from './CampoFoto'
import { SelectorEntidad } from './SelectorEntidad'
import { SelectorEmpresaOColaboradora } from './SelectorEmpresaOColaboradora'
import { SelectorCampana } from './SelectorCampana'
import { AvisoCampana } from './AvisoCampana'
import { COLORES, MARCAS, modelosDeMarca } from '../lib/referenciaVehiculo'
import { MatriculaCasillas } from './MatriculaCasillas'
import { SelectorPais } from './SelectorPais'
import { Desplegable } from './Desplegable'
import { DesplegableEditable } from './DesplegableEditable'

const TIPOS_TRABAJO: TipoTrabajo[] = ['Granizo', 'Golpes y colisiones', 'Otros servicios']

interface Props {
  datos: ReparacionFormulario
  actualizar: <K extends keyof ReparacionFormulario>(campo: K, valor: ReparacionFormulario[K]) => void
  vehiculoId: string
  // Sin permiso de edición: bloquea absolutamente todo, incluidas las horas.
  soloLectura?: boolean
  // Los datos vienen de un presupuesto enlazado: bloquea los campos que manda el
  // presupuesto, pero NO las horas invertidas ni la visualización de las fotos.
  datosBloqueados?: boolean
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
  datosBloqueados = false,
  contexto = 'reparacion',
  tipoTrabajoBloqueado = false,
  extraDatosGenerales,
  extraFotos,
  colaboradoraId = null,
}: Props) {
  const esPresupuesto = contexto === 'presupuesto'
  const camposBloqueados = soloLectura || datosBloqueados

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
    if (camposBloqueados) return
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
      {/* La fecha del trabajo y las horas son propias de la reparación: no
          vienen del presupuesto, así que se editan aunque el resto esté
          bloqueado por uno enlazado. Solo las frena la falta de permisos. */}
      {!esPresupuesto && (
        <fieldset disabled={soloLectura}>
          <legend>Datos de la reparación</legend>

          <div className="grid-campos">
            <label>
              Fecha de reparación *
              <input
                name="fecha_reparacion"
                type="date"
                required
                value={datos.fecha_reparacion ?? ''}
                onChange={(e) => actualizar('fecha_reparacion', e.target.value)}
              />
            </label>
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
        </fieldset>
      )}

      <fieldset disabled={camposBloqueados}>
        <legend>Datos generales</legend>

        <div className="grid-campos grid-cabecera">
          <SelectorCampana valor={datos.campana} onCambiar={(nombre) => actualizar('campana', nombre)} />

          <label>
            Tipo de trabajo
            {/* Se bloquea solo en la ficha (ya creado); en el asistente de
                creación hay que poder elegirlo. */}
            <Desplegable
              valor={datos.tipo_trabajo}
              disabled={tipoTrabajoBloqueado}
              onCambiar={(v) => actualizar('tipo_trabajo', v as TipoTrabajo)}
              opciones={TIPOS_TRABAJO.map((t) => ({ valor: t, etiqueta: t }))}
            />
          </label>

          {!esPresupuesto && (
            <SelectorEmpresaOColaboradora
              empresaId={datos.empresa_id}
              empresaColaboradoraId={datos.empresa_colaboradora_id}
              onCambiarEmpresa={(id) => actualizar('empresa_id', id)}
              onCambiarColaboradora={(id) => actualizar('empresa_colaboradora_id', id)}
            />
          )}

          <SelectorEntidad
            tabla="clientes"
            etiqueta="Cliente"
            valor={datos.cliente_id}
            creadoPorFiltro={colaboradoraId}
            onCambiar={(id) => actualizar('cliente_id', id)}
            requerido
          />

          {extraDatosGenerales}

          {!camposBloqueados && (
            <AvisoCampana
              campanaElegida={datos.campana}
              cliente={clienteEntidad}
              empresa={empresaEntidad}
              onActualizado={recargarEntidades}
            />
          )}
        </div>
      </fieldset>

      <fieldset disabled={camposBloqueados}>
        <legend>Datos del vehículo</legend>

        <div className="grid-campos">
          <label>
            Marca
            <DesplegableEditable
              name="marca"
              valor={datos.marca ?? ''}
              opciones={MARCAS}
              disabled={camposBloqueados}
              onCambiar={(v) => actualizar('marca', v)}
            />
          </label>
          <label>
            Modelo
            <DesplegableEditable
              name="modelo"
              valor={datos.modelo ?? ''}
              opciones={modelosDeMarca(datos.marca)}
              disabled={camposBloqueados}
              onCambiar={(v) => actualizar('modelo', v)}
            />
          </label>
          <label>
            Color
            <DesplegableEditable
              name="color"
              valor={datos.color ?? ''}
              opciones={COLORES}
              disabled={camposBloqueados}
              onCambiar={(v) => actualizar('color', v)}
            />
          </label>
        </div>

        {/* País (mini, solo el código), Matrícula (amplia) y Bastidor (más
            estrecho) en su propia fila, para dar el máximo espacio a la matrícula. */}
        <div className="fila-matricula">
          <label className="campo-pais">
            País
            <SelectorPais
              valor={datos.pais}
              onCambiar={(v) => actualizar('pais', v)}
              disabled={camposBloqueados}
            />
          </label>
          <label className="campo-matricula">
            Matrícula
            <MatriculaCasillas
              pais={datos.pais}
              value={datos.matricula ?? ''}
              onChange={(v) => actualizar('matricula', v)}
              disabled={camposBloqueados}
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

      </fieldset>

      {/* Las fotos van FUERA del fieldset deshabilitado: un fieldset disabled
          anula también el botón de la miniatura y dejaba las fotos sin poder
          verse. Cada CampoFoto bloquea por su cuenta la subida. */}
      <div className="bloque-fotos">
        <div className="fotos-coche">
          <CampoFoto
            label="Foto frontal"
            ruta={datos.foto_frontal_url}
            carpetaId={vehiculoId}
            nombreArchivo="frontal"
            soloLectura={camposBloqueados}
            onSubido={(ruta) => actualizar('foto_frontal_url', ruta)}
          />
          <CampoFoto
            label="Foto trasera"
            ruta={datos.foto_trasera_url}
            carpetaId={vehiculoId}
            nombreArchivo="trasera"
            soloLectura={camposBloqueados}
            onSubido={(ruta) => actualizar('foto_trasera_url', ruta)}
          />
          <CampoFoto
            label="Foto bastidor (VIN)"
            ruta={datos.foto_bastidor_url}
            carpetaId={vehiculoId}
            nombreArchivo="bastidor"
            soloLectura={camposBloqueados}
            onSubido={(ruta) => actualizar('foto_bastidor_url', ruta)}
          />
        </div>

        {extraFotos}
      </div>
    </>
  )
}
