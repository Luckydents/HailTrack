import { NavLink } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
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
  const { profile } = useAuth()
  const esEmpresa = profile?.rol === 'empresa'

  const seccionNegocio: ItemNav[] = [
    { ruta: '/estadisticas', etiqueta: 'Estadísticas' },
    { ruta: '/empresas', etiqueta: 'Empresas' },
    { ruta: '/clientes', etiqueta: 'Clientes' },
    { ruta: '/campanas', etiqueta: 'Campañas' },
    { ruta: '/descuentos', etiqueta: 'Descuentos' },
    esEmpresa
      ? { ruta: '/colaboradores', etiqueta: 'Colaboradores' }
      : { ruta: '/empresas-colaboradoras', etiqueta: 'Empresas colaboradoras' },
  ]

  // Una cuenta empresa que también trabaja como técnico necesita las dos: invitar
  // (Colaboradores) y confirmar invitaciones de otras empresas (Empresas colaboradoras).
  if (esEmpresa) {
    seccionNegocio.push({ ruta: '/empresas-colaboradoras', etiqueta: 'Empresas colaboradoras' })
  }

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
