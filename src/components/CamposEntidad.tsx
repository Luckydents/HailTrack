import { capitalizarPalabras } from '../lib/texto'
import { SelectorCampana } from './SelectorCampana'
import type { DatosFiscales, EntidadFormulario } from '../lib/tipos'

interface Props {
  datos: EntidadFormulario
  actualizar: <K extends keyof EntidadFormulario>(campo: K, valor: EntidadFormulario[K]) => void
  // Qué parte del reparto es "la de esta ficha": se destaca para dejar claro qué
  // porcentaje cobra el cliente en su ficha y la empresa en la suya.
  parteDestacada?: 'cliente' | 'empresa'
}

export function CamposEntidad({ datos, actualizar, parteDestacada = 'cliente' }: Props) {
  function actualizarDatoFiscal(campo: keyof DatosFiscales, valor: string) {
    actualizar('datos_fiscales', { ...datos.datos_fiscales, [campo]: valor })
  }

  const sumaReparto =
    (datos.comision_empresa_pct ?? 0) +
    (datos.comision_cliente_pct ?? 0) +
    (datos.comision_tecnico_pct ?? 0)

  // La clase marca el campo propio de la ficha en la que estamos.
  const clasePropia = (parte: 'cliente' | 'empresa' | 'tecnico') =>
    parte === parteDestacada ? 'campo-destacado' : undefined

  return (
    <>
      <label>
        Nombre comercial
        <input
          value={datos.nombre_comercial}
          onChange={(e) => actualizar('nombre_comercial', capitalizarPalabras(e.target.value))}
          required
          autoFocus
        />
      </label>
      {/* El reparto de comisión es el oficial: el campo suelto "Comisión (%)"
          que había aquí se retiró. Estos porcentajes son los que se llevan al
          presupuesto y a la ficha de reparación. */}
      <fieldset className="reparto-comision">
        <legend>Reparto de comisión (%)</legend>
        <div className="grid-campos">
          <label className={clasePropia('empresa')}>
            Empresa
            <input
              type="number"
              step="1"
              min={0}
              max={100}
              value={datos.comision_empresa_pct ?? 0}
              onChange={(e) => actualizar('comision_empresa_pct', Number(e.target.value))}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <label className={clasePropia('cliente')}>
            Cliente
            <input
              type="number"
              step="1"
              min={0}
              max={100}
              value={datos.comision_cliente_pct ?? 0}
              onChange={(e) => actualizar('comision_cliente_pct', Number(e.target.value))}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <label className={clasePropia('tecnico')}>
            Técnico / colaboradora
            <input
              type="number"
              step="1"
              min={0}
              max={100}
              value={datos.comision_tecnico_pct ?? 0}
              onChange={(e) => actualizar('comision_tecnico_pct', Number(e.target.value))}
              onFocus={(e) => e.target.select()}
            />
          </label>
        </div>
        {sumaReparto !== 100 && (
          <p className="mensaje-alerta">
            Los tres porcentajes deben sumar 100 % (ahora suman {sumaReparto} %).
          </p>
        )}
      </fieldset>

      <label>
        Nombre fiscal
        <input
          value={datos.nombre_fiscal ?? ''}
          onChange={(e) => actualizar('nombre_fiscal', e.target.value)}
        />
      </label>
      <label>
        CIF/NIF
        <input value={datos.cif_nif ?? ''} onChange={(e) => actualizar('cif_nif', e.target.value)} />
      </label>
      {/* La calle es `direccion_fiscal`, no `datos_fiscales.calle`: había dos
          campos para lo mismo y se rellenaba uno u otro sin criterio. Queda uno.
          Ver lib/direccion.ts y la migración 0103, que unifica los datos. */}
      <fieldset>
        <legend>Dirección fiscal</legend>
        <label>
          Calle
          <input
            value={datos.direccion_fiscal ?? ''}
            onChange={(e) => actualizar('direccion_fiscal', e.target.value)}
          />
        </label>

        <div className="grid-campos">
          <label>
            Ciudad
            <input
              value={datos.datos_fiscales?.ciudad ?? ''}
              onChange={(e) => actualizarDatoFiscal('ciudad', e.target.value)}
            />
          </label>
          <label>
            Código postal
            <input
              value={datos.datos_fiscales?.codigo_postal ?? ''}
              onChange={(e) => actualizarDatoFiscal('codigo_postal', e.target.value)}
            />
          </label>
          <label>
            Provincia
            <input
              value={datos.datos_fiscales?.provincia ?? ''}
              onChange={(e) => actualizarDatoFiscal('provincia', e.target.value)}
            />
          </label>
          <label>
            País
            <input
              value={datos.datos_fiscales?.pais ?? ''}
              onChange={(e) => actualizarDatoFiscal('pais', e.target.value)}
            />
          </label>
        </div>
      </fieldset>

      <SelectorCampana
        valor={datos.campana}
        onCambiar={(nombre) => actualizar('campana', nombre)}
      />

      <label>
        Teléfono
        <input value={datos.telefono ?? ''} onChange={(e) => actualizar('telefono', e.target.value)} />
      </label>
      <label>
        Email
        <input
          type="email"
          value={datos.email ?? ''}
          onChange={(e) => actualizar('email', e.target.value)}
        />
      </label>
      <label>
        Persona de contacto
        <input
          value={datos.persona_contacto ?? ''}
          onChange={(e) => actualizar('persona_contacto', e.target.value)}
        />
      </label>
    </>
  )
}
