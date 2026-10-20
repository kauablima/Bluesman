import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../service/api'
import logo from '../assets/logo.png'
import '../assets/dashboard.css'

// Layout da tela de upload do MVP: sidebar com "Voltar" + nome do usuário, e o conteúdo ao lado
function UploadLayout({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [userName, setUserName] = useState('')

  // Busca o nome do usuário no endpoint /auth/me ao carregar a tela
  useEffect(() => {
    const token = localStorage.getItem('@Bluesman:token')
    if (token) {
      api
        .get('/auth/me')
        .then((res) => setUserName(res.data.nome))
        .catch(() => setUserName('Usuário'))
    }
  }, [])

  return (
    <div className="newscore-container">
      {/* SIDEBAR */}
      <aside className="sidebar">
        <img src={logo} alt="Bluesman Logo" className="sidebar-logo" />
        <nav className="sidebar-menu">
          <Link to="/dashboard" style={{ textDecoration: 'none' }}>
            <div className="menu-item">
              <span style={{ fontSize: '20px' }}>←</span>
              Voltar
            </div>
          </Link>

          <Link to="/dashboard" style={{ textDecoration: 'none' }}>
            <div className="menu-item">
              Minhas partituras
            </div>
          </Link>

          <Link to="/saiba-mais" style={{ textDecoration: 'none' }}>
            <div className="menu-item">
              Saiba mais
            </div>
          </Link>
        </nav>
        {/* Perfil clicável com redirecionamento para o ProfileScreen */}
        <Link to="/profile" style={{ textDecoration: 'none', display: 'block', marginTop: 'auto' }}>
          <div className="user-profile" style={{ marginTop: 0, cursor: 'pointer' }}>
            <div className="avatar"></div>
            <span className="user-name">{userName}</span>
          </div>
        </Link>
      </aside>

      {/* CONTEÚDO PRINCIPAL */}
      <main className="newscore-main">{children}</main>
    </div>
  )
}

export default UploadLayout
