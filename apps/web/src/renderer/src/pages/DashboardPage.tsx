// Utiliza o padrão GoF Facade (`ApiFacade` de `service/api.ts`) para centralizar chamadas à API.
import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiFacade } from '../service/api'
import {
  FaixaMetadata,
  formatarTom,
  formatarTomResultado,
  formatarBpm,
  formatarDuracao
} from '../utils/audioMetadata'
import {
  cancelarFaixaTranscricao,
  filtrarFaixasAtivas
} from '../utils/cancelarTranscricao'
import '../assets/dashboard.css'
import '../assets/upload.css'

type Faixa = FaixaMetadata

interface AnaliseResumo {
  tom: string | null
  bpm: number | null
  duracao_segundos: number | null
}

const LIMITE_TRANSCRICOES = 6

function DashboardPage(): React.JSX.Element {
  const [scores, setScores] = useState<Faixa[]>([])
  const navigate = useNavigate()
  const popupRef = useRef<HTMLButtonElement>(null)
  const [paraExcluir, setParaExcluir] = useState<Faixa | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [avisoCifra, setAvisoCifra] = useState<Faixa | null>(null)
  const [erroExcluir, setErroExcluir] = useState('')
  const [cancelandoProcessamento, setCancelandoProcessamento] = useState(false)
  const [feedbackCancelamento, setFeedbackCancelamento] = useState('')
  const [avisoLimite, setAvisoLimite] = useState('')

  const limiteAtingido = scores.length >= LIMITE_TRANSCRICOES

  const abrirAvisoLimite = (mensagem?: string): void => {
    setAvisoLimite(
      mensagem ||
        `Você não tem mais transcrições disponíveis (limite de ${LIMITE_TRANSCRICOES} transcrições atingido).`
    )
  }

  useEffect(() => {
    if (avisoLimite) {
      popupRef.current?.focus()
    }
  }, [avisoLimite])

  const cancelarProcessamentoFaixa = async (faixa: Faixa): Promise<void> => {
    if (cancelandoProcessamento) return
    setCancelandoProcessamento(true)
    setFeedbackCancelamento('')

    setScores((atuais) => atuais.filter((item) => item.id_faixa !== faixa.id_faixa))
    setAvisoCifra(null)

    const resultado = await cancelarFaixaTranscricao(faixa.id_faixa)
    setFeedbackCancelamento(resultado.mensagem)
    setCancelandoProcessamento(false)
  }

  const excluirFaixa = async (): Promise<void> => {
    if (!paraExcluir) return
    setExcluindo(true)
    setErroExcluir('')
    try {
      await ApiFacade.excluirFaixa(paraExcluir.id_faixa)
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

  const fetchPartituras = async (): Promise<void> => {
    const token = localStorage.getItem('@Bluesman:token')

    if (!token) {
      navigate('/login')
      return
    }
    try {
      const dadosFaixas = await ApiFacade.listarFaixas<Faixa[]>()
      const faixasBase = Array.isArray(dadosFaixas) ? dadosFaixas : []

      const faixasCompletas = await Promise.all(
        faixasBase.map(async (faixa) => {
          const faltandoDados =
            !faixa.tom || faixa.bpm == null || faixa.duracao_segundos == null

          if (faixa.status === 'processado' && faltandoDados) {
            try {
              const analise = await ApiFacade.obterAnalise<AnaliseResumo>(faixa.id_faixa)
              return {
                ...faixa,
                tom: faixa.tom || analise.tom,
                bpm: faixa.bpm ?? analise.bpm,
                duracao_segundos:
                  faixa.duracao_segundos ?? analise.duracao_segundos
              }
            } catch {
              return faixa
            }
          }

          return faixa
        })
      )

      const ativas = filtrarFaixasAtivas(faixasCompletas)
      setScores(ativas)

      setAvisoCifra((faixaAtual) => {
        if (!faixaAtual) return null
        const atualizada = ativas.find((f) => f.id_faixa === faixaAtual.id_faixa)
        return atualizada || null
      })
    } catch (error) {
      console.error('Erro ao buscar partituras:', error)
      if ((error as { response?: { status?: number } }).response?.status === 401) {
        navigate('/login')
      }
    }
  }

  useEffect(() => {
    fetchPartituras()
  }, [navigate])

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

  const formatarData = (dataString: string): string => {
    const data = new Date(dataString)
    return data.toLocaleDateString('pt-BR')
  }

  const exibirTom = (tom?: string | null): string => {
    if (!tom || !tom.trim()) return '—'
    return formatarTomResultado(tom)
  }

  const exibirDuracao = (duracao?: number | null): string => {
    if (typeof duracao !== 'number' || Number.isNaN(duracao) || duracao <= 0) return '—'
    return formatarDuracao(duracao)
  }

  const exibirBpm = (bpm?: number | null): string => {
    if (typeof bpm !== 'number' || Number.isNaN(bpm) || bpm <= 0) return '—'
    return formatarBpm(bpm)
  }

  return (
    <>
      <header className="dashboard-header">
        <div className="header-titles">
          <h1 className="welcome-title font-display">Bem-Vindo!</h1>
          <span className="music-count">
            {scores.length} {scores.length === 1 ? 'Música' : 'Músicas'}
          </span>
        </div>

        {limiteAtingido ? (
          <button
            type="button"
            className="btn btn-primary btn-add"
            onClick={() => abrirAvisoLimite()}
          >
            + Adicionar
          </button>
        ) : (
          <Link to="/upload" className="btn btn-primary btn-add">
            + Adicionar
          </Link>
        )}
      </header>

      <section className="scores-list">
        <div className="score-grid-layout faixa-cols list-header">
          <div>ARQUIVO</div>
          <div>INSTRUMENTO</div>
          <div>TOM</div>
          <div>DURAÇÃO</div>
          <div>BPM</div>
          <div></div>
        </div>

        {scores.map((score) => (
          <div
            key={score.id_faixa}
            className="score-grid-layout faixa-cols score-row"
            onClick={() => navigate(`/resultado/${score.id_faixa}`)}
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
              </div>
            </div>
            <div className="score-subtext" style={{ textTransform: 'capitalize' }}>
              {score.instrumento}
            </div>
            <div className="score-subtext">
              {exibirTom(score.tom)}
            </div>
            <div className="score-subtext">
              {exibirDuracao(score.duracao_segundos)}
            </div>
            <div className="score-subtext">
              {exibirBpm(score.bpm)}
            </div>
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
        ))}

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

      {avisoLimite && (
        <div
          className="loading-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="aviso-limite-titulo"
        >
          <div className="up-modal" style={{ textAlign: 'center' }}>
            <h2 id="aviso-limite-titulo" className="font-display up-modal-title">
              Limite de transcrições
            </h2>
            <p className="up-modal-erro" style={{ marginBottom: '1.25rem' }}>
              {avisoLimite}
            </p>
            <button
              ref={popupRef}
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => setAvisoLimite('')}
            >
              Entendi
            </button>
          </div>
        </div>
      )}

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
                <div style={{ marginTop: '1.25rem' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-full"
                    disabled={cancelandoProcessamento}
                    onClick={() => {
                      void cancelarProcessamentoFaixa(avisoCifra)
                    }}
                  >
                    {cancelandoProcessamento ? 'Cancelando...' : 'Cancelar transcrição'}
                  </button>
                </div>
              </div>
            ) : avisoCifra.status === 'cancelado' ? (
              <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                <p style={{ color: 'var(--color-cinza-claro)', fontSize: '14px' }}>
                  {feedbackCancelamento || 'Transcrição cancelada.'}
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
    </>
  )
}

export default DashboardPage
