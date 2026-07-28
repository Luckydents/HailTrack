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
  { ruta: '/vehiculos', etiqueta: 'Vehículos' },
  { ruta: '/facturas', etiqueta: 'Facturas' },
]

const SECCION_NEGOCIO: ItemNav[] = [
  { ruta: '/estadisticas', etiqueta: 'Estadísticas' },
  { ruta: '/empresas', etiqueta: 'Empresas' },
  { ruta: '/clientes', etiqueta: 'Clientes' },
  { ruta: '/campanas', etiqueta: 'Campañas' },
  { ruta: '/descuentos', etiqueta: 'Descuentos' },
  { ruta: '/servicios', etiqueta: 'Servicios' },
  // Las empresas colaboradoras viven dentro de "Empresas"; los técnicos
  // colaboradores tienen su propia pantalla.
  { ruta: '/tecnicos', etiqueta: 'Técnicos' },
]

const SECCIONES = [
  { titulo: 'Operaciones', items: SECCION_OPERACIONES },
  { titulo: 'Negocio', items: SECCION_NEGOCIO },
]

// Contenido compartido entre el sidebar fijo de escritorio y el cajón
// deslizante de móvil — mismo marcado, mismas clases, para que ambos se
// vean y se comporten exactamente igual.
export function SidebarContenido({ onNavegar }: { onNavegar?: () => void }) {
  return (
    <>
      <div className="sidebar-logo logo-marca">
        <b>PDR</b>Track
      </div>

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
