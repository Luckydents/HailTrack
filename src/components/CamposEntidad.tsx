import { capitalizarPalabras } from '../lib/texto'
import { SelectorCampana } from './SelectorCampana'
import type { DatosFiscales, EntidadFormulario } from '../lib/tipos'

interface Props {
  datos: EntidadFormulario
  actualizar: <K extends keyof EntidadFormulario>(campo: K, valor: EntidadFormulario[K]) => void
}

export function CamposEntidad({ datos, actualizar }: Props) {
  function actualizarDatoFiscal(campo: keyof DatosFiscales, valor: string) {
    actualizar('datos_fiscales', { ...datos.datos_fiscales, [campo]: valor })
  }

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
      <label>
        Comisión (%)
        <input
          type="number"
          step="1"
          min={0}
          value={datos.porcentaje}
          onChange={(e) => actualizar('porcentaje', Number(e.target.value))}
          onFocus={(e) => e.target.select()}
          required
        />
      </label>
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
      <label>
        Dirección fiscal
        <input
          value={datos.direccion_fiscal ?? ''}
          onChange={(e) => actualizar('direccion_fiscal', e.target.value)}
        />
      </label>

      <div className="grid-campos">
        <label>
          Calle
          <input
            value={datos.datos_fiscales?.calle ?? ''}
            onChange={(e) => actualizarDatoFiscal('calle', e.target.value)}
          />
        </label>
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
