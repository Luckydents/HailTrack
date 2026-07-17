import { NavLink } from 'react-router-dom'
import { MenuUsuario } from './MenuUsuario'

interface ItemNav {
  ruta: string
  etiqueta: string
  fin?: boolean
}

const SECCION_OPERACIONES: ItemNav[] = [
  { ruta: '/', etiqueta: 'Reparaciones', fin: true },
  { ruta: '/presupuestos', etiqueta: 'Presupuestos' },
]

// Contenido compartido entre el sidebar fijo de escritorio y el cajón
// deslizante de móvil — mismo marcado, mismas clases, para que ambos se
// vean y se comporten exactamente igual.
export function SidebarContenido({ onNavegar }: { onNavegar?: () => void }) {
  const seccionNegocio: ItemNav[] = [
    { ruta: '/estadisticas', etiqueta: 'Estadísticas' },
    { ruta: '/empresas', etiqueta: 'Empresas' },
    { ruta: '/clientes', etiqueta: 'Clientes' },
    { ruta: '/campanas', etiqueta: 'Campañas' },
    { ruta: '/descuentos', etiqueta: 'Descuentos' },
    { ruta: '/servicios', etiqueta: 'Servicios' },
    // Una sola pantalla de colaboraciones para todos: invitar (solo empresa),
    // aceptar/denegar/cancelar. Antes había dos (Colaboradores / Empresas
    // colaboradoras) que acabaron mostrando lo mismo.
    { ruta: '/colaboradores', etiqueta: 'Colaboraciones' },
  ]

  const secciones = [
    { titulo: 'Operaciones', items: SECCION_OPERACIONES },
    { titulo: 'Negocio', items: seccionNegocio },
  ]

  return (
    <>
      <div className="sidebar-logo">HailTrack</div>

      {secciones.map((seccion) => (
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
