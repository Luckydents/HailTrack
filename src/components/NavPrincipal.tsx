import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { MenuUsuario } from './MenuUsuario'

interface ItemNav {
  ruta: string
  etiqueta: string
  fin?: boolean
}

interface Seccion {
  id: string
  titulo: string
  items: ItemNav[]
  prefijos: string[]
}

const SECCIONES: Seccion[] = [
  {
    id: 'operaciones',
    titulo: 'Operaciones',
    items: [
      { ruta: '/', etiqueta: 'Reparaciones', fin: true },
      { ruta: '/presupuestos', etiqueta: 'Presupuestos' },
    ],
    prefijos: ['/', '/coches', '/presupuestos'],
  },
  {
    id: 'negocio',
    titulo: 'Negocio',
    items: [
      { ruta: '/estadisticas', etiqueta: 'Estadísticas' },
      { ruta: '/empresas', etiqueta: 'Empresas' },
      { ruta: '/clientes', etiqueta: 'Clientes' },
    ],
    prefijos: ['/estadisticas', '/empresas', '/clientes'],
  },
]

function coincidePrefijo(pathname: string, prefijo: string): boolean {
  if (prefijo === '/') return pathname === '/'
  return pathname === prefijo || pathname.startsWith(prefijo + '/')
}

export function NavPrincipal() {
  const [seccionAbierta, setSeccionAbierta] = useState<string | null>(null)
  const location = useLocation()

  function alternar(id: string) {
    setSeccionAbierta((actual) => (actual === id ? null : id))
  }

  return (
    <nav className="nav-principal">
      <div className="nav-principal-cabecera">
        <div className="nav-principal-botones">
          {SECCIONES.map((seccion) => {
            const abierta = seccionAbierta === seccion.id
            const enEstaSeccion = seccion.prefijos.some((p) => coincidePrefijo(location.pathname, p))
            const clases = ['nav-principal-boton']
            if (abierta) clases.push('activo')
            if (enEstaSeccion) clases.push('aqui')

            return (
              <button
                key={seccion.id}
                type="button"
                className={clases.join(' ')}
                onClick={() => alternar(seccion.id)}
                aria-expanded={abierta}
              >
                {seccion.titulo} {abierta ? '▲' : '▼'}
              </button>
            )
          })}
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
