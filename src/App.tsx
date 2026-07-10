import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { RutaProtegida } from './components/RutaProtegida'
import { Login } from './pages/Login'
import { ListaCoches } from './pages/ListaCoches'
import { FichaCoche } from './pages/FichaCoche'
import { GestionEmpresas } from './pages/GestionEmpresas'
import { GestionTalleres } from './pages/GestionTalleres'
import { Estadisticas } from './pages/Estadisticas'
import { Perfil } from './pages/Perfil'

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
            path="/talleres"
            element={
              <RutaProtegida>
                <GestionTalleres />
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
