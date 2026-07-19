import { GestionEntidades } from '../components/GestionEntidades'
import { PanelColaboraciones } from '../components/PanelColaboraciones'

export function GestionEmpresas() {
  return (
    <GestionEntidades
      tabla="empresas"
      columnaFk="empresa_id"
      etiqueta="Empresa"
      etiquetaPlural="Empresas"
      tituloCatalogo="Empresas (catálogo)"
      encabezadoExtra={
        <PanelColaboraciones rolContraparte="empresa" titulo="Empresas colaboradoras" />
      }
    />
  )
}
