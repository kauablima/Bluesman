import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import WelcomePage from './pages/WelcomePage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import UploadPage from './pages/UploadPage'
import InstitucionalPage from './pages/InstitucionalPage'

function App(): React.JSX.Element {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<WelcomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/institucional" element={<InstitucionalPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
        <Route path="/upload" element={<UploadPage />} />
      </Routes>
    </HashRouter>
  )
}

export default App
