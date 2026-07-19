import { Link } from 'react-router-dom'
import { PanelColaboraciones } from '../components/PanelColaboraciones'

// Colaboradores con rol Técnico. Las colaboraciones con empresas viven en la
// pantalla de Empresas (sección "Empresas colaboradoras").
export function Tecnicos() {
  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Técnicos</h1>
      </header>

      <PanelColaboraciones rolContraparte="tecnico" titulo="Técnicos colaboradores" />
    </div>
  )
}
