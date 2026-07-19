import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { RutaProtegida } from './components/RutaProtegida'
import { Login } from './pages/Login'
import { RestablecerPassword } from './pages/RestablecerPassword'
import { MisPresupuestos } from './pages/MisPresupuestos'
import { MisPeritajes } from './pages/MisPeritajes'
import { CambiarContrasena } from './pages/CambiarContrasena'
import { ListaReparaciones } from './pages/ListaReparaciones'
import { FichaReparacion } from './pages/FichaReparacion'
import { GestionEmpresas } from './pages/GestionEmpresas'
import { GestionClientes } from './pages/GestionClientes'
import { Estadisticas } from './pages/Estadisticas'
import { Perfil } from './pages/Perfil'
import { PresupuestoForm } from './pages/PresupuestoForm'
import { Presupuestos } from './pages/Presupuestos'
import { CrearPresupuesto } from './pages/CrearPresupuesto'
import { Vehiculos } from './pages/Vehiculos'
import { Facturas } from './pages/Facturas'
import { GestionCampanas } from './pages/GestionCampanas'
import { GestionDescuentos } from './pages/GestionDescuentos'
import { GestionServicios } from './pages/GestionServicios'
import { Tecnicos } from './pages/Tecnicos'
import { FichaPresupuesto } from './pages/FichaPresupuesto'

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
          <Route
            path="/facturas"
            element={
              <RutaProtegida>
                <Facturas />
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
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
