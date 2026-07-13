import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { RutaProtegida } from './components/RutaProtegida'
import { Login } from './pages/Login'
import { ListaCoches } from './pages/ListaCoches'
import { FichaCoche } from './pages/FichaCoche'
import { GestionEmpresas } from './pages/GestionEmpresas'
import { GestionClientes } from './pages/GestionClientes'
import { Estadisticas } from './pages/Estadisticas'
import { Perfil } from './pages/Perfil'
import { PresupuestoForm } from './pages/PresupuestoForm'
import { Presupuestos } from './pages/Presupuestos'
import { CrearPresupuesto } from './pages/CrearPresupuesto'
import { GestionCampanas } from './pages/GestionCampanas'
import { Colaboradores } from './pages/Colaboradores'
import { EmpresasColaboradoras } from './pages/EmpresasColaboradoras'
import { FichaPresupuesto } from './pages/FichaPresupuesto'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <RutaProtegida>
                <ListaCoches />
              </RutaProtegida>
            }
          />
          <Route
            path="/coches/nuevo"
            element={
              <RutaProtegida>
                <FichaCoche />
              </RutaProtegida>
            }
          />
          <Route
            path="/coches/:id"
            element={
              <RutaProtegida>
                <FichaCoche />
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
            path="/colaboradores"
            element={
              <RutaProtegida>
                <Colaboradores />
              </RutaProtegida>
            }
          />
          <Route
            path="/empresas-colaboradoras"
            element={
              <RutaProtegida>
                <EmpresasColaboradoras />
              </RutaProtegida>
            }
          />
          <Route
            path="/coches/:cocheId/presupuesto/nuevo"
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
