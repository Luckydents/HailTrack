import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { SuplantacionProvider } from './contexts/SuplantacionContext'
import { RutaProtegida } from './components/RutaProtegida'
import { Login } from './pages/Login'
import { RestablecerPassword } from './pages/RestablecerPassword'
import { puedeVerFacturacion } from './lib/permisos'

// Páginas cargadas bajo demanda: cada una (y sus dependencias pesadas: jspdf,
// xlsx, etc.) sale del bundle inicial a su propio chunk, que se descarga solo al
// entrar en la ruta. Login/RestablecerPassword son la entrada pública y van
// eager para no mostrar el fallback en el primer pintado.
const MisPresupuestos = lazy(() => import('./pages/MisPresupuestos').then((m) => ({ default: m.MisPresupuestos })))
const MisPeritajes = lazy(() => import('./pages/MisPeritajes').then((m) => ({ default: m.MisPeritajes })))
const CambiarContrasena = lazy(() => import('./pages/CambiarContrasena').then((m) => ({ default: m.CambiarContrasena })))
const ListaReparaciones = lazy(() => import('./pages/ListaReparaciones').then((m) => ({ default: m.ListaReparaciones })))
const FichaReparacion = lazy(() => import('./pages/FichaReparacion').then((m) => ({ default: m.FichaReparacion })))
const GestionEmpresas = lazy(() => import('./pages/GestionEmpresas').then((m) => ({ default: m.GestionEmpresas })))
const GestionClientes = lazy(() => import('./pages/GestionClientes').then((m) => ({ default: m.GestionClientes })))
const Estadisticas = lazy(() => import('./pages/Estadisticas').then((m) => ({ default: m.Estadisticas })))
const Perfil = lazy(() => import('./pages/Perfil').then((m) => ({ default: m.Perfil })))
const PresupuestoForm = lazy(() => import('./pages/PresupuestoForm').then((m) => ({ default: m.PresupuestoForm })))
const Presupuestos = lazy(() => import('./pages/Presupuestos').then((m) => ({ default: m.Presupuestos })))
const CrearPresupuesto = lazy(() => import('./pages/CrearPresupuesto').then((m) => ({ default: m.CrearPresupuesto })))
const ImportarPresupuesto = lazy(() => import('./pages/ImportarPresupuesto').then((m) => ({ default: m.ImportarPresupuesto })))
const Vehiculos = lazy(() => import('./pages/Vehiculos').then((m) => ({ default: m.Vehiculos })))
const Facturas = lazy(() => import('./pages/Facturas').then((m) => ({ default: m.Facturas })))
const GestionCampanas = lazy(() => import('./pages/GestionCampanas').then((m) => ({ default: m.GestionCampanas })))
const GestionDescuentos = lazy(() => import('./pages/GestionDescuentos').then((m) => ({ default: m.GestionDescuentos })))
const GestionServicios = lazy(() => import('./pages/GestionServicios').then((m) => ({ default: m.GestionServicios })))
const Tecnicos = lazy(() => import('./pages/Tecnicos').then((m) => ({ default: m.Tecnicos })))
const Peritos = lazy(() => import('./pages/Peritos').then((m) => ({ default: m.Peritos })))
const Usuarios = lazy(() => import('./pages/Usuarios').then((m) => ({ default: m.Usuarios })))
const FichaPresupuesto = lazy(() => import('./pages/FichaPresupuesto').then((m) => ({ default: m.FichaPresupuesto })))

// Puerta de la facturación. Va dentro de RutaProtegida, así que aquí ya hay
// sesión; si la cuenta no es de las que la prueban, la ruta no existe para ella.
function SoloConFacturacion({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  if (!puedeVerFacturacion(session?.user.email)) return <Navigate to="/" replace />
  return <>{children}</>
}

// FichaReparacion congela su cocheId al montar. Sin una key por vehículo, React
// reutiliza la instancia al pasar de una ficha a otra (mismo componente, misma
// posición en el árbol) y la ficha se queda apuntando al coche anterior: pasa al
// vincular un presupuesto existente desde /reparaciones/nueva. La key la obliga a
// remontar con el vehículo nuevo.
function FichaReparacionPorId() {
  const { id } = useParams()
  return <FichaReparacion key={id} />
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SuplantacionProvider>
        <Suspense fallback={<p className="mensaje-carga">Cargando...</p>}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/restablecer" element={<RestablecerPassword />} />
            <Route path="/mis-presupuestos" element={<MisPresupuestos />} />
            <Route path="/mis-peritajes" element={<MisPeritajes />} />
            <Route path="/cambiar-contrasena" element={<CambiarContrasena />} />
            <Route
              path="/"
              element={
                <RutaProtegida>
                  <ListaReparaciones />
                </RutaProtegida>
              }
            />
            <Route
              path="/reparaciones/nueva"
              element={
                <RutaProtegida>
                  <FichaReparacion />
                </RutaProtegida>
              }
            />
            <Route
              path="/reparaciones/:id"
              element={
                <RutaProtegida>
                  <FichaReparacionPorId />
                </RutaProtegida>
              }
            />
            <Route
              path="/presupuestos"
              element={
                <RutaProtegida>
                  <Presupuestos />
                </RutaProtegida>
              }
            />
            <Route
              path="/vehiculos"
              element={
                <RutaProtegida>
                  <Vehiculos />
                </RutaProtegida>
              }
            />
            {/* Facturación desactivada salvo para las cuentas que la prueban:
                entrar a mano en /facturas devuelve a Reparaciones. */}
            <Route
              path="/facturas"
              element={
                <RutaProtegida>
                  <SoloConFacturacion>
                    <Facturas />
                  </SoloConFacturacion>
                </RutaProtegida>
              }
            />
            <Route
              path="/presupuestos/crear"
              element={
                <RutaProtegida>
                  <CrearPresupuesto />
                </RutaProtegida>
              }
            />
            <Route
              path="/presupuestos/importar"
              element={
                <RutaProtegida>
                  <ImportarPresupuesto />
                </RutaProtegida>
              }
            />
            <Route
              path="/presupuestos/:id"
              element={
                <RutaProtegida>
                  <FichaPresupuesto />
                </RutaProtegida>
              }
            />
            <Route
              path="/estadisticas"
              element={
                <RutaProtegida>
                  <Estadisticas />
                </RutaProtegida>
              }
            />
            <Route
              path="/empresas"
              element={
                <RutaProtegida>
                  <GestionEmpresas />
                </RutaProtegida>
              }
            />
            <Route
              path="/clientes"
              element={
                <RutaProtegida>
                  <GestionClientes />
                </RutaProtegida>
              }
            />
            <Route
              path="/campanas"
              element={
                <RutaProtegida>
                  <GestionCampanas />
                </RutaProtegida>
              }
            />
            <Route
              path="/descuentos"
              element={
                <RutaProtegida>
                  <GestionDescuentos />
                </RutaProtegida>
              }
            />
            <Route
              path="/servicios"
              element={
                <RutaProtegida>
                  <GestionServicios />
                </RutaProtegida>
              }
            />
            <Route
              path="/tecnicos"
              element={
                <RutaProtegida>
                  <Tecnicos />
                </RutaProtegida>
              }
            />
            <Route
              path="/peritos"
              element={
                <RutaProtegida>
                  <Peritos />
                </RutaProtegida>
              }
            />
            <Route
              path="/usuarios"
              element={
                <RutaProtegida>
                  <Usuarios />
                </RutaProtegida>
              }
            />
            {/* Rutas viejas: las empresas colaboradoras viven ahora en /empresas y los
                técnicos colaboradores en /tecnicos. */}
            <Route path="/colaboradores" element={<Navigate to="/tecnicos" replace />} />
            <Route path="/empresas-colaboradoras" element={<Navigate to="/empresas" replace />} />
            <Route
              path="/reparaciones/:reparacionId/presupuesto/nuevo"
              element={
                <RutaProtegida>
                  <PresupuestoForm />
                </RutaProtegida>
              }
            />
            <Route
              path="/perfil"
              element={
                <RutaProtegida>
                  <Perfil />
                </RutaProtegida>
              }
            />
          </Routes>
        </Suspense>
        </SuplantacionProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
