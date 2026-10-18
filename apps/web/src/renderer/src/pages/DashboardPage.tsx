import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../service/api'
import { FaixaMetadata, formatarTom, formatarBpm, formatarDuracao } from '../utils/audioMetadata'
import logo from '../assets/logo.png'
import '../assets/dashboard.css'
import '../assets/upload.css'

type Faixa = FaixaMetadata

function DashboardPage(): React.JSX.Element {
  const [scores, setScores] = useState<Faixa[]>([])
  const navigate = useNavigate()
  const [paraExcluir, setParaExcluir] = useState<Faixa | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [avisoCifra, setAvisoCifra] = useState<Faixa | null>(null)
  const [erroExcluir, setErroExcluir] = useState('')

  const excluirFaixa = async (): Promise<void> => {
    if (!paraExcluir) return
    setExcluindo(true)
    setErroExcluir('')
    try {
      await api.delete(`/faixas/${paraExcluir.id_faixa}`)
      setScores((atuais) => atuais.filter((f) => f.id_faixa !== paraExcluir.id_faixa))
      if (avisoCifra?.id_faixa === paraExcluir.id_faixa) {
        setAvisoCifra(null)
      }
      setParaExcluir(null)
    } catch (error) {
      console.error('Erro ao excluir faixa:', error)
      setErroExcluir('Erro ao excluir a faixa. Tente novamente.')
    } finally {
      setExcluindo(false)
    }
  }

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

      // Se o modal de detalhes estiver aberto com uma faixa, atualiza os dados dela também
      setAvisoCifra((faixaAtual) => {
        if (!faixaAtual) return null
        const atualizada = response.data.find((f) => f.id_faixa === faixaAtual.id_faixa)
        return atualizada || faixaAtual
      })
    } catch (error) {
      console.error('Erro ao buscar partituras:', error)
      // Se o token expirou ou for inválido, derruba pro login
      if ((error as { response?: { status?: number } }).response?.status === 401) {
        navigate('/login')
      }
    }
  }

  useEffect(() => {
    fetchPartituras()
  }, [navigate])

  // Auto-refresh: se houver faixas sendo processadas em segundo plano, consulta periodicamente
  useEffect(() => {
    const temProcessando = scores.some(
      (s) => s.status === 'enviado' || s.status === 'processando'
    )
    if (!temProcessando) return

    const intervalId = setInterval(() => {
      fetchPartituras()
    }, 2500)

    return () => clearInterval(intervalId)
  }, [scores])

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

        {/* Perfil clicável com redirecionamento para o ProfileScreen */}
        <Link to="/profile" style={{ textDecoration: 'none', marginTop: 'auto' }}>
          <div className="user-profile" style={{ marginTop: 0, cursor: 'pointer' }}>
            <div className="avatar"></div>
            <span className="user-name">{userName}</span>
          </div>
        </Link>
        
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
            <div></div>
          </div>

          {/* Linhas da Lista */}
          {scores.map((score) => {
            const metadadosTexto = [
              score.tom ? formatarTom(score.tom) : null,
              score.bpm ? formatarBpm(score.bpm) : null,
              score.duracao_segundos ? formatarDuracao(score.duracao_segundos) : null
            ]
              .filter(Boolean)
              .join(' • ')

            return (
              <div
                key={score.id_faixa}
                className="score-grid-layout faixa-cols score-row"
                onClick={() => setAvisoCifra(score)}
              >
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
                  <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    <span className="score-text" title={score.nome_arquivo}>
                      {score.nome_arquivo.replace(/\.[^/.]+$/, '')}
                    </span>
                    {score.status === 'processado' && metadadosTexto && (
                      <span
                        style={{
                          fontSize: '11px',
                          color: 'var(--color-amarelo-principal)',
                          marginTop: '2px',
                          fontWeight: 500
                        }}
                      >
                        {metadadosTexto}
                      </span>
                    )}
                  </div>
                </div>
                <div className="score-subtext" style={{ textTransform: 'capitalize' }}>
                  {score.instrumento}
                </div>
                <div className="score-subtext" style={{ textTransform: 'uppercase' }}>
                  {score.formato}
                </div>
                <div>
                  <span className={`status-pill ${score.status}`}>
                    {score.status === 'processado'
                      ? '● Processado'
                      : score.status === 'processando'
                      ? '◌ Analisando...'
                      : score.status === 'erro'
                      ? '✕ Erro'
                      : '● Enviado'}
                  </span>
                </div>
                <div className="score-subtext">{formatarData(score.criado_em)}</div>
                <div style={{ textAlign: 'right' }}>
                  <button
                    type="button"
                    className="up-file-remove"
                    style={{ color: '#ff6b6b' }}
                    onClick={(e) => {
                      e.stopPropagation()
                      setErroExcluir('')
                      setParaExcluir(score)
                    }}
                  >
                    Excluir
                  </button>
                </div>
              </div>
            )
          })}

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

      {paraExcluir && (
        <div className="loading-overlay">
          <div className="up-modal">
            <h2 className="font-display up-modal-title">Excluir faixa?</h2>
            <p style={{ color: 'var(--color-cinza-claro)', fontSize: '14px', marginBottom: '1.5rem' }}>
              {paraExcluir.nome_arquivo} será excluída. Essa ação não pode ser desfeita.
            </p>
            {erroExcluir && <p className="up-modal-erro">{erroExcluir}</p>}
            <div style={{ display: 'flex', gap: '1rem' }}>
              <button
                type="button"
                className="btn btn-full"
                style={{
                  background: 'transparent',
                  border: '2px solid var(--color-cinza-escuro-3)',
                  color: 'var(--color-branco)'
                }}
                disabled={excluindo}
                onClick={() => setParaExcluir(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-full"
                style={{ background: '#e5484d', border: 'none', color: '#fff' }}
                disabled={excluindo}
                onClick={excluirFaixa}
              >
                {excluindo ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RF10: Modal de Detalhes da Faixa com Metadados */}
      {avisoCifra && (
        <div className="loading-overlay">
          <div className="up-modal" style={{ maxWidth: '520px' }}>
            <div className="rf10-detail-header">
              <div style={{ maxWidth: '75%' }}>
                <h2 className="font-display rf10-track-name" title={avisoCifra.nome_arquivo}>
                  {avisoCifra.nome_arquivo.replace(/\.[^/.]+$/, '')}
                </h2>
                <p className="rf10-track-meta">
                  Instrumento: <strong style={{ color: 'var(--color-branco)', textTransform: 'capitalize' }}>{avisoCifra.instrumento}</strong>
                  {' • '}
                  Formato: <strong style={{ color: 'var(--color-branco)', textTransform: 'uppercase' }}>{avisoCifra.formato}</strong>
                  {' • '}
                  {formatarData(avisoCifra.criado_em)}
                </p>
              </div>
              <span className={`status-pill ${avisoCifra.status}`}>
                {avisoCifra.status === 'processado'
                  ? '● Processado'
                  : avisoCifra.status === 'processando'
                  ? '◌ Processando'
                  : avisoCifra.status === 'erro'
                  ? '✕ Erro'
                  : '● Enviado'}
              </span>
            </div>

            {/* Metadados RF10 */}
            {avisoCifra.status === 'processado' ? (
              <>
                <div className="metadata-grid">
                  <div className="metadata-card">
                    <span className="metadata-icon">🎵</span>
                    <span className="metadata-label">Tom</span>
                    <span className="metadata-value">{formatarTom(avisoCifra.tom)}</span>
                  </div>
                  <div className="metadata-card">
                    <span className="metadata-icon">⏱️</span>
                    <span className="metadata-label">Ritmo / BPM</span>
                    <span className="metadata-value">{formatarBpm(avisoCifra.bpm)}</span>
                  </div>
                  <div className="metadata-card">
                    <span className="metadata-icon">⏳</span>
                    <span className="metadata-label">Duração</span>
                    <span className="metadata-value">{formatarDuracao(avisoCifra.duracao_segundos)}</span>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: 'var(--color-cinza-escuro-2)',
                    borderRadius: '10px',
                    padding: '0.85rem 1rem',
                    marginBottom: '1.25rem',
                    border: '1px solid var(--color-cinza-escuro-3)'
                  }}
                >
                  <p style={{ color: 'var(--color-cinza-claro)', fontSize: '13px', margin: 0, lineHeight: 1.5 }}>
                    
                    A transcrição visual de cifras está em desenvolvimento.
                  </p>
                </div>
              </>
            ) : avisoCifra.status === 'processando' ? (
              <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                <div className="loading-spinner" />
                <p style={{ color: 'var(--color-branco)', fontWeight: 600, marginTop: '1rem', marginBottom: '0.25rem' }}>
                  Analisando áudio com librosa...
                </p>
                <p style={{ color: 'var(--color-cinza-claro)', fontSize: '13px' }}>
                  Extraindo tom, BPM e duração. Os dados atualizarão automaticamente assim que prontos.
                </p>
              </div>
            ) : avisoCifra.status === 'erro' ? (
              <div
                style={{
                  backgroundColor: 'rgba(255, 107, 107, 0.1)',
                  borderRadius: '10px',
                  padding: '1rem',
                  marginBottom: '1.25rem',
                  border: '1px solid rgba(255, 107, 107, 0.3)'
                }}
              >
                <p style={{ color: '#ff6b6b', fontSize: '13px', margin: 0 }}>
                  Não foi possível extrair os metadados musicais desta faixa. Verifique se o arquivo de áudio é válido.
                </p>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                <p style={{ color: 'var(--color-cinza-claro)', fontSize: '14px' }}>
                  Áudio aguardando início do processamento.
                </p>
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-full"
                style={{
                  background: 'transparent',
                  border: '1px solid var(--color-cinza-escuro-3)',
                  color: '#ff6b6b'
                }}
                onClick={() => {
                  const paraDeletar = avisoCifra
                  setAvisoCifra(null)
                  setParaExcluir(paraDeletar)
                }}
              >
                Excluir Faixa
              </button>
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => setAvisoCifra(null)}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default DashboardPage
