// Utiliza o padrão GoF Facade (`ApiFacade` de `service/api.ts`) para centralizar chamadas à API.
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { EyeOff, Lightbulb, Type } from 'lucide-react'
import { ApiFacade } from '../service/api'
import {
  FaixaMetadata,
  formatarTomResultado,
  formatarBpm,
  formatarDuracao
} from '../utils/audioMetadata'
import {
  AnaliseComCompassos,
  extrairAcordesUnicos,
  obterCompassosAnalise
} from '../utils/cifraCompasso'
import '../assets/upload.css'
import '../assets/resultado.css'
import { BarraAcordesUnicos, GradeCompassos } from '../components/GradeCompassos'
import { BotaoVoltar } from '../components/BotaoVoltar'
import { PlayerAudioResultado } from '../components/PlayerAudioResultado'
import { useAudioSync } from '../hooks/useAudioSync'

function ResultadoPage(): React.JSX.Element {
  const { id } = useParams<{ id: string }>()

  const [faixa, setFaixa] = useState<FaixaMetadata | null>(null)
  const [analise, setAnalise] = useState<AnaliseComCompassos | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [exibirDiagramasNaGrade, setExibirDiagramasNaGrade] = useState(false)
  const [exibirLegenda, setExibirLegenda] = useState(true)
  const [rolagemAutomatica, setRolagemAutomatica] = useState(true)

  useEffect(() => {
    async function carregarResultado(): Promise<void> {
      if (!id) {
        setErro('Faixa não identificada.')
        setCarregando(false)
        return
      }

      try {
        const [respostaFaixa, respostaAnalise] = await Promise.all([
          ApiFacade.detalharFaixa<FaixaMetadata>(id),
          ApiFacade.obterAnalise<AnaliseComCompassos>(id)
        ])

        setFaixa(respostaFaixa)
        setAnalise(respostaAnalise)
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

  const acordesUnicos = useMemo(() => extrairAcordesUnicos(compassos), [compassos])

  const audioSync = useAudioSync({
    idFaixa: id,
    compassos,
    duracaoFallback: analise?.duracao_segundos ?? null
  })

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
    <div className="resultado-page resultado-page--com-player">
      <header className="newscore-header">
        <BotaoVoltar />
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

      <BarraAcordesUnicos
        acordes={acordesUnicos}
        acordeAtivoCifra={audioSync.acordeAtivoCifra}
      />

      <div className="resultado-controles-bar" role="toolbar" aria-label="Controles de visualização">
        <span className="resultado-controles-titulo">Visualização</span>
        <div className="resultado-controles-acoes">
          <button
            type="button"
            className={`resultado-toggle-btn ${exibirDiagramasNaGrade ? 'resultado-toggle-btn--ativo' : ''}`}
            onClick={() => setExibirDiagramasNaGrade((prev) => !prev)}
            aria-pressed={exibirDiagramasNaGrade}
          >
            {exibirDiagramasNaGrade ? (
              <EyeOff size={15} aria-hidden="true" />
            ) : (
              <Lightbulb size={15} aria-hidden="true" />
            )}
            {exibirDiagramasNaGrade ? 'Ocultar diagramas' : 'Exibir dicas'}
          </button>

          <button
            type="button"
            className={`resultado-toggle-btn ${exibirLegenda ? 'resultado-toggle-btn--ativo' : ''}`}
            onClick={() => setExibirLegenda((prev) => !prev)}
            aria-pressed={exibirLegenda}
          >
            {exibirLegenda ? (
              <EyeOff size={15} aria-hidden="true" />
            ) : (
              <Type size={15} aria-hidden="true" />
            )}
            {exibirLegenda ? 'Ocultar legenda' : 'Exibir legenda'}
          </button>
        </div>
      </div>

      <GradeCompassos
        compassos={compassos}
        origemDados={origemCompassos}
        exibirDiagramasInline={exibirDiagramasNaGrade}
        exibirLegenda={exibirLegenda}
        compassoAtivoNumero={audioSync.compassoAtivoNumero}
        tempoAtualSegundos={audioSync.tempoAtivo}
        rolagemAutomatica={rolagemAutomatica}
        isReproduzindo={audioSync.isTocando}
        onCompassoClick={
          !audioSync.isIndisponivel
            ? (compasso) => audioSync.irParaTempo(compasso.inicio)
            : undefined
        }
      />

      <PlayerAudioResultado
        status={audioSync.status}
        isTocando={audioSync.isTocando}
        isIndisponivel={audioSync.isIndisponivel}
        mensagemIndisponivel={audioSync.mensagemIndisponivel}
        tempoAtual={audioSync.tempoAtual}
        duracao={audioSync.duracao}
        compassoAtivoNumero={audioSync.compassoAtivoNumero}
        acordeAtivoCifra={audioSync.acordeAtivoCifra}
        acordeAtivoNome={audioSync.acordeAtivoNome}
        rolagemAutomatica={rolagemAutomatica}
        onAlternarRolagemAutomatica={() => setRolagemAutomatica((prev) => !prev)}
        onAlternarReproducao={() => {
          void audioSync.alternarReproducao()
        }}
        onBuscarTempo={audioSync.irParaTempo}
      />
    </div>
  )
}

export default ResultadoPage
