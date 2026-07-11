import { NavLink } from 'react-router-dom'

interface ItemNav {
  ruta: string
  etiqueta: string
  fin?: boolean
}

const SECCIONES: { titulo: string; items: ItemNav[] }[] = [
  {
    titulo: 'Operaciones',
    items: [
      { ruta: '/', etiqueta: 'Reparaciones', fin: true },
      { ruta: '/presupuestos', etiqueta: 'Presupuestos' },
    ],
  },
  {
    titulo: 'Negocio',
    items: [
      { ruta: '/estadisticas', etiqueta: 'Estadísticas' },
      { ruta: '/empresas', etiqueta: 'Empresas' },
      { ruta: '/clientes', etiqueta: 'Clientes' },
    ],
  },
]

export function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">HailTrack</div>

      {SECCIONES.map((seccion) => (
        <div key={seccion.titulo} className="sidebar-seccion">
          <div className="sidebar-etiqueta-seccion">{seccion.titulo}</div>
          {seccion.items.map((item) => (
            <NavLink
              key={item.ruta}
              to={item.ruta}
              end={item.fin}
              className={({ isActive }) => 'sidebar-item' + (isActive ? ' activo' : '')}
            >
              {item.etiqueta}
            </NavLink>
          ))}
        </div>
      ))}
    </aside>
  )
}
