import { PerfilFormulario } from '../components/PerfilFormulario'
import { EnlaceVolver } from '../components/EnlaceVolver'

export function Perfil() {
  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/" />
        <h1>Mi perfil</h1>
      </header>

      <div className="tarjeta">
        <PerfilFormulario />
      </div>
    </div>
  )
}
