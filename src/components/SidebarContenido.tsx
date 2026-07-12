import { NavLink } from 'react-router-dom'
import { MenuUsuario } from './MenuUsuario'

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
      { ruta: '/campanas', etiqueta: 'Campañas' },
    ],
  },
]

// Contenido compartido entre el sidebar fijo de escritorio y el cajón
// deslizante de móvil — mismo marcado, mismas clases, para que ambos se
// vean y se comporten exactamente igual.
export function SidebarContenido({ onNavegar }: { onNavegar?: () => void }) {
  return (
    <>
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
              onClick={onNavegar}
            >
              {item.etiqueta}
            </NavLink>
          ))}
        </div>
      ))}

      <div className="sidebar-perfil">
        <MenuUsuario onAccion={onNavegar} />
      </div>
    </>
  )
}
