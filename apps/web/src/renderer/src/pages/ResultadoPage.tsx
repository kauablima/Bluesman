import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Eye, EyeOff, Lightbulb } from 'lucide-react'
import { api } from '../service/api'
import {
  FaixaMetadata,
  formatarTomResultado,
  formatarBpm,
  formatarDuracao,
  formatarAcorde,
  formatarTempoAcorde
} from '../utils/audioMetadata'
import { AnaliseComCompassos, obterCompassosAnalise } from '../utils/cifraCompasso'
import '../assets/upload.css'
import '../assets/resultado.css'
import { AcordeDiagrama } from '../components/acordeDiagrama'
import { GradeCompassos } from '../components/GradeCompassos'

function ResultadoPage(): React.JSX.Element {
  const { id } = useParams<{ id: string }>()

  const [faixa, setFaixa] = useState<FaixaMetadata | null>(null)
  const [analise, setAnalise] = useState<AnaliseComCompassos | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [exibirDicas, setExibirDicas] = useState(true)
  const [exibirDiagramas, setExibirDiagramas] = useState(true)

  useEffect(() => {
    async function carregarResultado(): Promise<void> {
      if (!id) {
        setErro('Faixa não identificada.')
        setCarregando(false)
        return
      }

      try {
        const [respostaFaixa, respostaAnalise] = await Promise.all([
          api.get<FaixaMetadata>(`/faixas/${id}`),
          api.get<AnaliseComCompassos>(`/faixas/${id}/analise`)
        ])

        setFaixa(respostaFaixa.data)
        setAnalise(respostaAnalise.data)
      } catch (error) {
        console.error('Erro ao carregar resultado:', error)

        const status = (error as {
          response?: { status?: number }
        }).response?.status

        if (status === 404) {
          setErro('Música não encontrada. Ela pode ter sido excluída.')
        } else if (status === 401) {
          setErro('Sua sessão expirou. Faça login novamente.')
        } else {
          setErro('Não foi possível analisar esta música. Tente novamente mais tarde.')
        }
      } finally {
        setCarregando(false)
      }
    }

    carregarResultado()
  }, [id])

  const { compassos, origem: origemCompassos } = useMemo(
    () =>
      analise
        ? obterCompassosAnalise(analise)
        : { compassos: [], origem: 'mock' as const },
    [analise]
  )

  if (carregando) {
    return (
      <div className="resultado-carregando" role="status">
        <div className="loading-spinner" />
        <h2>Analisando sua música...</h2>
        <p>
          Estamos preparando os acordes e os dados musicais.
          Isso pode levar alguns instantes.
        </p>
      </div>
    )
  }

  if (erro || !faixa || !analise) {
    return <p role="alert">{erro || 'Resultado indisponível.'}</p>
  }

  return (
    <div className="resultado-page">
      <header className="newscore-header">
        <h1 className="newscore-title font-display">
          Resultado musical
        </h1>
        <p className="newscore-subtitle">{faixa.nome_arquivo}</p>
      </header>

      <div className="newscore-divider" />

      <section className="resultado-metadados">
        <div className="resultado-meta-card resultado-meta-tom">
          <span className="resultado-meta-label">Tonalidade</span>
          <strong className="resultado-meta-value">
            {formatarTomResultado(analise.tom)}
          </strong>
        </div>

        <div className="resultado-meta-card">
          <span className="resultado-meta-label">Ritmo</span>
          <strong className="resultado-meta-value">
            {formatarBpm(analise.bpm)}
          </strong>
        </div>

        <div className="resultado-meta-card">
          <span className="resultado-meta-label">Duração</span>
          <strong className="resultado-meta-value">
            {formatarDuracao(analise.duracao_segundos)}
          </strong>
        </div>
      </section>

      <div className="resultado-controles-bar" role="toolbar" aria-label="Controles de visualização">
        <span className="resultado-controles-titulo">Visualização</span>
        <div className="resultado-controles-acoes">
          <button
            type="button"
            className={`resultado-toggle-btn ${exibirDicas ? 'resultado-toggle-btn--ativo' : ''}`}
            onClick={() => setExibirDicas((prev) => !prev)}
            aria-pressed={exibirDicas}
          >
            <Lightbulb size={15} aria-hidden="true" />
            {exibirDicas ? 'Ocultar dicas' : 'Exibir dicas'}
          </button>

          <button
            type="button"
            className={`resultado-toggle-btn ${exibirDiagramas ? 'resultado-toggle-btn--ativo' : ''}`}
            onClick={() => setExibirDiagramas((prev) => !prev)}
            aria-pressed={exibirDiagramas}
          >
            {exibirDiagramas ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            {exibirDiagramas ? 'Ocultar diagramas' : 'Exibir diagramas'}
          </button>
        </div>
      </div>

      <GradeCompassos
        compassos={compassos}
        origemDados={origemCompassos}
        exibirDicas={exibirDicas}
      />

      {exibirDiagramas && (
        <section className="resultado-acordes">
          <h2 className="font-display">Acordes identificados</h2>

          {analise.acordes.length === 0 ? (
            <p>Nenhum acorde identificado nesta música.</p>
          ) : (
            <div className="resultado-acordes-grid">
              {analise.acordes.map((item, index) => {
                const { cifra, nome } = formatarAcorde(item.acorde)

                return (
                  <article className="resultado-acorde-card" key={index}>
                    <span className="resultado-acorde-cifra">{cifra}</span>

                    <AcordeDiagrama chordName={cifra} isDimmed={false} />

                    <span className="resultado-acorde-nome">{nome}</span>

                    <span className="resultado-acorde-tempo">
                      {formatarTempoAcorde(item.inicio)}
                      {' — '}
                      {formatarTempoAcorde(item.fim)}
                    </span>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

export default ResultadoPage
