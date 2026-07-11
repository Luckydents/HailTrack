import { NavLink } from 'react-router-dom'
import { MenuUsuario } from './MenuUsuario'

export function NavPrincipal() {
  return (
    <nav className="nav-principal">
      <div className="nav-principal-links">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'activo' : '')}>
          Reparaciones
        </NavLink>
        <NavLink to="/presupuestos" className={({ isActive }) => (isActive ? 'activo' : '')}>
          Presupuestos
        </NavLink>
        <NavLink to="/estadisticas" className={({ isActive }) => (isActive ? 'activo' : '')}>
          Estadísticas
        </NavLink>
        <NavLink to="/empresas" className={({ isActive }) => (isActive ? 'activo' : '')}>
          Empresas
        </NavLink>
        <NavLink to="/clientes" className={({ isActive }) => (isActive ? 'activo' : '')}>
          Clientes
        </NavLink>
      </div>
      <MenuUsuario />
    </nav>
  )
}
