import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../service/api'
import {
  AnaliseMetadata,
  FaixaMetadata,
  formatarTomResultado,
  formatarBpm,
  formatarDuracao,
  formatarAcorde,
  formatarTempoAcorde
} from '../utils/audioMetadata'
import '../assets/upload.css'
import '../assets/resultado.css'
import { AcordeDiagrama } from '../components/acordeDiagrama'

function ResultadoPage(): React.JSX.Element {
  const { id } = useParams<{ id: string }>()

  const [faixa, setFaixa] = useState<FaixaMetadata | null>(null)
  const [analise, setAnalise] = useState<AnaliseMetadata | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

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
          api.get<AnaliseMetadata>(`/faixas/${id}/analise`)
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
      <section className="resultado-acordes">
        <h2 className="font-display">Acordes identificados</h2>

        {analise.acordes.length === 0 ? (
          <p>Nenhum acorde identificado nesta música.</p>
        ) : (
          <div className="resultado-acordes-grid">
            {Array.from(
              new Map(
                analise.acordes.map((item) => {
                  const { cifra } = formatarAcorde(item.acorde)
                  return [cifra, item]
                })
              ).values()
            ).map((item) => {
              const { cifra, nome } = formatarAcorde(item.acorde)

              return (
                <article className="resultado-acorde-card" key={cifra}>
                  <span className="resultado-acorde-cifra">{cifra}</span>

                  <AcordeDiagrama
                    chordName={cifra}
                    isDimmed={false}
                  />

                  <span className="resultado-acorde-nome">{nome}</span>
                </article>
              )
            })}
          </div>
        )}
      </section>
      <section className="resultado-sequencia">
        <h2 className="font-display">Sequência de acordes</h2>

        <div className="resultado-sequencia-lista">
          {analise.acordes.map((item, index) => {
            const { cifra } = formatarAcorde(item.acorde)

            return (
              <article className="resultado-sequencia-item" key={index}>
                <strong>{cifra}</strong>
                <span>
                  {formatarTempoAcorde(item.inicio)}
                  {' — '}
                  {formatarTempoAcorde(item.fim)}
                </span>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}

export default ResultadoPage
