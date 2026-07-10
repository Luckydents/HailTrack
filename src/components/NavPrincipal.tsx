import { NavLink } from 'react-router-dom'
import { MenuUsuario } from './MenuUsuario'

export function NavPrincipal() {
  return (
    <nav className="nav-principal">
      <div className="nav-principal-links">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'activo' : '')}>
          Coches
        </NavLink>
        <NavLink to="/estadisticas" className={({ isActive }) => (isActive ? 'activo' : '')}>
          Estadísticas
        </NavLink>
        <NavLink to="/empresas" className={({ isActive }) => (isActive ? 'activo' : '')}>
          Empresas
        </NavLink>
        <NavLink to="/talleres" className={({ isActive }) => (isActive ? 'activo' : '')}>
          Talleres
        </NavLink>
      </div>
      <MenuUsuario />
    </nav>
  )
}
