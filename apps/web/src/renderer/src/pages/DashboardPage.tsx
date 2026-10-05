import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../service/api'
import logo from '../assets/logo.png'
import '../assets/dashboard.css'

interface Faixa {
  id_faixa: number
  nome_arquivo: string
  instrumento: string
  formato: string
  status: string
  criado_em: string
}

function DashboardPage(): React.JSX.Element {
  const [scores, setScores] = useState<Faixa[]>([])
  const navigate = useNavigate()

  // Nome do usuário logado
  const [userName, setUserName] = useState('')

  // Busca o nome do usuário no endpoint /auth/me ao carregar o dashboard
  useEffect(() => {
    const token = localStorage.getItem('@Bluesman:token')
    if (token) {
      api
        .get('/auth/me')
        .then((res) => setUserName(res.data.nome))
        .catch(() => setUserName('Usuário'))
    }
  }, [])

  useEffect(() => {
    // Função para buscar as faixas no back-end
    const fetchPartituras = async (): Promise<void> => {
      const token = localStorage.getItem('@Bluesman:token')

      // Se não tiver token, manda de volta pro login
      if (!token) {
        navigate('/login')
        return
      }
      try {
        const response = await api.get<Faixa[]>('/faixas')
        setScores(response.data)
      } catch (error) {
        console.error('Erro ao buscar partituras:', error)
        // Se o token expirou ou for inválido, derruba pro login
        if ((error as { response?: { status?: number } }).response?.status === 401) {
          navigate('/login')
        }
      }
    }
    fetchPartituras()
  }, [navigate])

  // Função auxiliar para formatar a data que vem do banco
  const formatarData = (dataString: string): string => {
    const data = new Date(dataString)
    return data.toLocaleDateString('pt-BR')
  }

  return (
    <div className="dashboard-container">
      {/* BARRA LATERAL (SIDEBAR) */}
      <aside className="sidebar">
        <img src={logo} alt="Bluesman Logo" className="sidebar-logo" />

        <nav className="sidebar-menu">
          <div className="menu-item">
            <svg className="menu-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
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
          <Link to="/saiba-mais" style={{ textDecoration: 'none' }}>
            <div className="menu-item" style={{ color: 'var(--color-cinza-claro)' }}>
              <svg className="menu-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" fill="none" />
                <path d="M12 11v6M12 7.5v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Saiba mais
            </div>
          </Link>
        </nav>
        <div className="user-profile">
          <div className="avatar"></div>
          <span className="user-name">{userName}</span>
        </div>
      </aside>

      {/* CONTEÚDO PRINCIPAL */}
      <main className="dashboard-main">
        <header className="dashboard-header">
          <div className="header-titles">
            <h1 className="welcome-title font-display">Bem-Vindo!</h1>
            <span className="music-count">
              {scores.length} {scores.length === 1 ? 'Música' : 'Músicas'}
            </span>
          </div>

          <Link to="/upload" className="btn btn-primary btn-add">
            + Adicionar
          </Link>
        </header>

        {/* TABELA DE PARTITURAS */}
        <section className="scores-list">
          {/* Cabeçalho da Lista */}
          <div className="score-grid-layout faixa-cols list-header">
            <div>ARQUIVO</div>
            <div>INSTRUMENTO</div>
            <div>FORMATO</div>
            <div>STATUS</div>
            <div>DATA</div>
          </div>

          {/* Linhas da Lista */}
          {scores.map((score) => (
            <div key={score.id_faixa} className="score-grid-layout faixa-cols score-row">
              <div className="score-title-col">
                <div
                  className="score-thumb"
                  style={{
                    backgroundColor: 'var(--color-cinza-escuro-3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.2rem'
                  }}
                >
                  🎵
                </div>
                <span className="score-text">{score.nome_arquivo.replace(/\.[^/.]+$/, '')}</span>
              </div>
              <div className="score-subtext" style={{ textTransform: 'capitalize' }}>
                {score.instrumento}
              </div>
              <div className="score-subtext" style={{ textTransform: 'uppercase' }}>
                {score.formato}
              </div>
              <div className="score-subtext" style={{ textTransform: 'capitalize' }}>
                {score.status}
              </div>
              <div className="score-subtext">{formatarData(score.criado_em)}</div>
            </div>
          ))}

          {/* Mensagem caso o banco esteja vazio */}
          {scores.length === 0 && (
            <p
              style={{
                color: 'var(--color-cinza-claro)',
                marginTop: '2rem',
                textAlign: 'center'
              }}
            >
              Você ainda não possui partituras. Clique em &quot;+ Adicionar&quot; para começar!
            </p>
          )}
        </section>
      </main>
    </div>
  )
}

export default DashboardPage