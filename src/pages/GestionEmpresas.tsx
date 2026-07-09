import { GestionEntidades } from '../components/GestionEntidades'

export function GestionEmpresas() {
  return (
    <GestionEntidades
      tabla="empresas"
      columnaFk="empresa_id"
      etiqueta="Empresa"
      etiquetaPlural="Empresas"
    />
  )
}
