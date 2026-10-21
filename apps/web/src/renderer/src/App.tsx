import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import WelcomePage from './pages/WelcomePage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import UploadPage from './pages/UploadPage'
import InstitucionalPage from './pages/InstitucionalPage'
import BluesManLayout from './pages/BluesManLayout'
import ProfileScreen from './pages/ProfileScreen' // Importei a página do perfil
import ResultadoPage from './pages/ResultadoPage'

function App(): React.JSX.Element {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<WelcomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/institucional" element={<InstitucionalPage />} />
        {/* Páginas que compartilham a mesma sidebar */}
        <Route element={<BluesManLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/saiba-mais"element={<InstitucionalPage embedded />} />
          <Route path="/resultado/:id" element={<ResultadoPage />} />
        </Route>
        {/* Adicionei a rota para tela de perfil */}
        <Route path="/profile" element={<ProfileScreen />} />

        {/* Se a rota não existir, volta para a tela inicial */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}

export default App
