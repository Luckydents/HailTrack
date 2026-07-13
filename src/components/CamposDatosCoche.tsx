import type { ReactNode } from 'react'
import { aInputDatetime, deInputDatetime } from '../lib/fechas'
import { type CocheFormulario, type TipoTrabajo } from '../lib/tipos'
import { CampoFoto } from './CampoFoto'
import { SelectorEntidad } from './SelectorEntidad'
import { SelectorCampana } from './SelectorCampana'

const TIPOS_TRABAJO: TipoTrabajo[] = ['Granizo', 'Golpe de parking', 'Colisión']

interface Props {
  datos: CocheFormulario
  actualizar: <K extends keyof CocheFormulario>(campo: K, valor: CocheFormulario[K]) => void
  cocheId: string
  soloLectura?: boolean
  porcentajeManual: boolean
  setPorcentajeManual: (v: boolean) => void
  // "presupuesto": paso 1 del asistente de crear presupuesto — oculta campos
  // que solo tienen sentido una vez la reparación está en marcha (tipo de
  // trabajo, porcentaje de reparto, horas de inicio/fin). La ficha de
  // reparación (FichaCoche) sigue mostrándolos todos como siempre.
  contexto?: 'reparacion' | 'presupuesto'
  // Campos específicos de cada pantalla (nº de presupuesto, empresa
  // colaboradora, fotos laterales) que van dentro de estos mismos
  // fieldsets en vez de duplicarlos aparte.
  extraDatosGenerales?: ReactNode
  extraFotos?: ReactNode
}

export function CamposDatosCoche({
  datos,
  actualizar,
  cocheId,
  soloLectura = false,
  porcentajeManual,
  setPorcentajeManual,
  contexto = 'reparacion',
  extraDatosGenerales,
  extraFotos,
}: Props) {
  const esPresupuesto = contexto === 'presupuesto'

  return (
    <>
      <fieldset disabled={soloLectura}>
        <legend>Datos generales</legend>

        <div className="grid-campos grid-cabecera">
          <SelectorCampana valor={datos.campana} onCambiar={(nombre) => actualizar('campana', nombre)} />

          {!esPresupuesto && (
            <label>
              Tipo de trabajo
              <select
                name="tipo_trabajo"
                value={datos.tipo_trabajo}
                onChange={(e) => actualizar('tipo_trabajo', e.target.value as TipoTrabajo)}
              >
                {TIPOS_TRABAJO.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          )}

          {!esPresupuesto && (
            <SelectorEntidad
              tabla="empresas"
              etiqueta="Empresa"
              valor={datos.empresa_id}
              onCambiar={(id, entidad) => {
                actualizar('empresa_id', id)
                if (!porcentajeManual && entidad) actualizar('porcentaje', entidad.porcentaje)
              }}
              requerido
            />
          )}

          <SelectorEntidad
            tabla="clientes"
            etiqueta="Cliente"
            valor={datos.cliente_id}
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
        </div>
      </fieldset>

      <fieldset disabled={soloLectura}>
        <legend>Datos del coche</legend>

        <div className="grid-campos">
          <label>
            Marca
            <input
              name="marca"
              value={datos.marca ?? ''}
              onChange={(e) => actualizar('marca', e.target.value)}
            />
          </label>
          <label>
            Modelo
            <input
              name="modelo"
              value={datos.modelo ?? ''}
              onChange={(e) => actualizar('modelo', e.target.value)}
            />
          </label>
          <label>
            Color
            <input
              name="color"
              value={datos.color ?? ''}
              onChange={(e) => actualizar('color', e.target.value)}
            />
          </label>
          <label>
            Matrícula
            <input
              name="matricula"
              value={datos.matricula ?? ''}
              onChange={(e) => actualizar('matricula', e.target.value)}
            />
          </label>
          <label>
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
              Hora inicio
              <input
                name="hora_inicio"
                type="datetime-local"
                value={aInputDatetime(datos.hora_inicio)}
                onChange={(e) => actualizar('hora_inicio', deInputDatetime(e.target.value))}
              />
            </label>
            <label>
              Hora fin
              <input
                name="hora_fin"
                type="datetime-local"
                value={aInputDatetime(datos.hora_fin)}
                onChange={(e) => actualizar('hora_fin', deInputDatetime(e.target.value))}
              />
            </label>
          </div>
        )}

        <div className="fotos-coche">
          <CampoFoto
            label="Foto frontal"
            ruta={datos.foto_frontal_url}
            cocheId={cocheId}
            nombreArchivo="frontal"
            soloLectura={soloLectura}
            onSubido={(ruta) => actualizar('foto_frontal_url', ruta)}
          />
          <CampoFoto
            label="Foto trasera"
            ruta={datos.foto_trasera_url}
            cocheId={cocheId}
            nombreArchivo="trasera"
            soloLectura={soloLectura}
            onSubido={(ruta) => actualizar('foto_trasera_url', ruta)}
          />
          <CampoFoto
            label="Foto bastidor (VIN)"
            ruta={datos.foto_bastidor_url}
            cocheId={cocheId}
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
