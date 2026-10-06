import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import WelcomePage from './pages/WelcomePage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import UploadPage from './pages/UploadPage'
import InstitucionalPage from './pages/InstitucionalPage'
import UploadLayout from './pages/UploadLayout'
import SaibaMaisLayout from './pages/SaibaMaisLayout'
import ProfileScreen from './pages/ProfileScreen' // Importei a página do perfil

function App(): React.JSX.Element {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<WelcomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/institucional" element={<InstitucionalPage />} />
        <Route path="/saiba-mais" element={<SaibaMaisLayout><InstitucionalPage embedded /></SaibaMaisLayout>} />
        <Route path="/upload" element={<UploadLayout><UploadPage /></UploadLayout>} />
        
        {/* Adicionei a rota para tela de perfil */}
        <Route path="/profile" element={<ProfileScreen />} /> 
        
        {/* Se a rota não existir, volta para a tela inicial */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}

export default App
