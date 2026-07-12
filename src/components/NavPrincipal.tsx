import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { MenuUsuario } from './MenuUsuario'

interface ItemNav {
  ruta: string
  etiqueta: string
  fin?: boolean
}

const SECCIONES: { id: string; titulo: string; items: ItemNav[] }[] = [
  {
    id: 'operaciones',
    titulo: 'Operaciones',
    items: [
      { ruta: '/', etiqueta: 'Reparaciones', fin: true },
      { ruta: '/presupuestos', etiqueta: 'Presupuestos' },
    ],
  },
  {
    id: 'negocio',
    titulo: 'Negocio',
    items: [
      { ruta: '/estadisticas', etiqueta: 'Estadísticas' },
      { ruta: '/empresas', etiqueta: 'Empresas' },
      { ruta: '/clientes', etiqueta: 'Clientes' },
    ],
  },
]

export function NavPrincipal() {
  const [seccionAbierta, setSeccionAbierta] = useState<string | null>(null)

  function alternar(id: string) {
    setSeccionAbierta((actual) => (actual === id ? null : id))
  }

  return (
    <nav className="nav-principal">
      <div className="nav-principal-cabecera">
        <div className="nav-principal-botones">
          {SECCIONES.map((seccion) => (
            <button
              key={seccion.id}
              type="button"
              className={
                seccionAbierta === seccion.id ? 'nav-principal-boton activo' : 'nav-principal-boton'
              }
              onClick={() => alternar(seccion.id)}
              aria-expanded={seccionAbierta === seccion.id}
            >
              {seccion.titulo} {seccionAbierta === seccion.id ? '▲' : '▼'}
            </button>
          ))}
        </div>
        <MenuUsuario />
      </div>

      {SECCIONES.map((seccion) =>
        seccionAbierta === seccion.id ? (
          <div key={seccion.id} className="nav-principal-desplegable">
            {seccion.items.map((item) => (
              <NavLink
                key={item.ruta}
                to={item.ruta}
                end={item.fin}
                className={({ isActive }) => (isActive ? 'activo' : '')}
                onClick={() => setSeccionAbierta(null)}
              >
                {item.etiqueta}
              </NavLink>
            ))}
          </div>
        ) : null
      )}
    </nav>
  )
}
