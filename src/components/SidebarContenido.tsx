import { NavLink } from 'react-router-dom'
import { MenuUsuario } from './MenuUsuario'
import { useAuth } from '../contexts/AuthContext'
import { puedeVerFacturacion } from '../lib/permisos'

interface ItemNav {
  ruta: string
  etiqueta: string
  fin?: boolean
}

// Tres bloques: lo que se hace cada día, lo que se administra del negocio y los
// catálogos que alimentan a los dos anteriores.
const SECCION_OPERACIONES: ItemNav[] = [
  { ruta: '/', etiqueta: 'Reparaciones', fin: true },
  { ruta: '/presupuestos', etiqueta: 'Presupuestos' },
  { ruta: '/vehiculos', etiqueta: 'Vehículos' },
]

const SECCION_NEGOCIO: ItemNav[] = [
  { ruta: '/estadisticas', etiqueta: 'Estadísticas' },
  { ruta: '/empresas', etiqueta: 'Empresas' },
  { ruta: '/clientes', etiqueta: 'Clientes' },
  // Las empresas colaboradoras viven dentro de "Empresas"; los técnicos
  // colaboradores y los peritos tienen su propia pantalla.
  { ruta: '/tecnicos', etiqueta: 'Técnicos' },
  { ruta: '/peritos', etiqueta: 'Peritos' },
]

const SECCION_RECURSOS: ItemNav[] = [
  { ruta: '/campanas', etiqueta: 'Campañas' },
  { ruta: '/servicios', etiqueta: 'Servicios' },
  { ruta: '/descuentos', etiqueta: 'Descuentos' },
]

// Facturas está desactivada para todo el mundo salvo las cuentas que la prueban
// (ver lib/permisos). Cuando vuelva, entra en Operaciones.
const ITEM_FACTURAS: ItemNav = { ruta: '/facturas', etiqueta: 'Facturas' }

// Alta de cuentas: registro público cerrado, solo un admin da de alta usuarios.
const ITEM_USUARIOS: ItemNav = { ruta: '/usuarios', etiqueta: 'Usuarios' }

// Contenido compartido entre el sidebar fijo de escritorio y el cajón
// deslizante de móvil — mismo marcado, mismas clases, para que ambos se
// vean y se comporten exactamente igual.
export function SidebarContenido({ onNavegar }: { onNavegar?: () => void }) {
  const { session, profile } = useAuth()
  const conFacturacion = puedeVerFacturacion(session?.user.email)
  const esAdmin = profile?.rol === 'admin'

  const secciones = [
    {
      titulo: 'Operaciones',
      items: conFacturacion ? [...SECCION_OPERACIONES, ITEM_FACTURAS] : SECCION_OPERACIONES,
    },
    {
      titulo: 'Negocio',
      items: esAdmin ? [...SECCION_NEGOCIO, ITEM_USUARIOS] : SECCION_NEGOCIO,
    },
    { titulo: 'Recursos', items: SECCION_RECURSOS },
  ]

  return (
    <>
      <div className="sidebar-logo logo-marca">
        <b>PDR</b>Track
      </div>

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
