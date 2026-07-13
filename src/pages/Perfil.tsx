import { Link } from 'react-router-dom'
import { PerfilFormulario } from '../components/PerfilFormulario'

export function Perfil() {
  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Mi perfil</h1>
      </header>

      <div className="tarjeta">
        <PerfilFormulario />
      </div>
    </div>
  )
}
