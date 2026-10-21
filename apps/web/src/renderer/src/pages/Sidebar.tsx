import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { api } from '../service/api'
import logo from '../assets/logo.png'
import '../assets/dashboard.css'

function Sidebar(): React.JSX.Element {
  const [userName, setUserName] = useState('')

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
    <aside className="sidebar">
      <img src={logo} alt="Bluesman Logo" className="sidebar-logo" />

      <nav className="sidebar-menu">
        <NavLink to="/dashboard" style={{ textDecoration: 'none' }}>
          {({ isActive }) => (
            <div
              className="menu-item"
              style={isActive ? undefined : { color: 'var(--color-cinza-claro)' }}
            >
              <svg className="menu-icon" viewBox="0 0 24 24">
                <path
                  d="M9 18V5l12-2v13"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <circle cx="6" cy="18" r="3" fill="currentColor" />
                <circle cx="18" cy="16" r="3" fill="currentColor" />
              </svg>
              Partituras
            </div>
          )}
        </NavLink>

        <NavLink to="/saiba-mais" style={{ textDecoration: 'none' }}>
          {({ isActive }) => (
            <div
              className="menu-item"
              style={isActive ? undefined : { color: 'var(--color-cinza-claro)' }}
            >
              <svg className="menu-icon" viewBox="0 0 24 24">
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                />
                <path
                  d="M12 11v6M12 7.5v.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              Saiba mais
            </div>
          )}
        </NavLink>
      </nav>

      <Link
        to="/profile"
        style={{
          textDecoration: 'none',
          display: 'block',
          marginTop: 'auto'
        }}
      >
        <div className="user-profile" style={{ marginTop: 0, cursor: 'pointer' }}>
          <div className="avatar"></div>
          <span className="user-name">{userName}</span>
        </div>
      </Link>
    </aside>
  )
}

export default Sidebar
