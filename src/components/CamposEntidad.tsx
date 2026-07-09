import { capitalizarPalabras } from '../lib/texto'
import type { EntidadFormulario } from '../lib/tipos'

interface Props {
  datos: EntidadFormulario
  actualizar: <K extends keyof EntidadFormulario>(campo: K, valor: EntidadFormulario[K]) => void
}

export function CamposEntidad({ datos, actualizar }: Props) {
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
        Porcentaje (%)
        <input
          type="number"
          step="1"
          value={datos.porcentaje}
          onChange={(e) => actualizar('porcentaje', Number(e.target.value))}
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
