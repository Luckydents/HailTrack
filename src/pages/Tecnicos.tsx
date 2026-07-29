import { PanelColaboraciones } from '../components/PanelColaboraciones'
import { EnlaceVolver } from '../components/EnlaceVolver'

// Colaboradores con rol Técnico. Las colaboraciones con empresas viven en la
// pantalla de Empresas (sección "Empresas colaboradoras").
export function Tecnicos() {
  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/" />
        <h1>Técnicos</h1>
      </header>

      <PanelColaboraciones rolContraparte="tecnico" titulo="Técnicos colaboradores" />
    </div>
  )
}
