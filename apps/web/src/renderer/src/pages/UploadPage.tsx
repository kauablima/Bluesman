import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, Upload } from 'lucide-react'
import { api } from '../service/api'
import { FaixaMetadata, formatarTom, formatarBpm, formatarDuracao } from '../utils/audioMetadata'
import { cancelarMultiplasTranscricoes } from '../utils/cancelarTranscricao'
import '../assets/upload.css'
import { BotaoVoltar } from '../components/BotaoVoltar'

type StatusEnvio = 'ocioso' | 'enviando' | 'sucesso' | 'erro'

const INSTRUMENTOS = [
  {
    nome: 'Violão',
    valor: 'violao',
    foto: 'https://images.unsplash.com/photo-1510915361894-db8b60106cb1?auto=format&fit=crop&w=400&q=80'
  },
  {
    nome: 'Piano',
    valor: 'piano',
    foto: 'https://images.unsplash.com/photo-1552422535-c45813c61732?auto=format&fit=crop&w=400&q=80'
  }
]

const MAX_ARQUIVOS = 5
const MAX_TAMANHO_MB = 50
const LIMITE_TRANSCRICOES = 6

function UploadPage(): React.JSX.Element {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const popupActionRef = useRef<HTMLButtonElement>(null)

  const [step, setStep] = useState<1 | 2>(1)
  const [files, setFiles] = useState<File[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [instrumento, setInstrumento] = useState<(typeof INSTRUMENTOS)[number] | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [statusEnvio, setStatusEnvio] = useState<StatusEnvio>('ocioso')
  const [progresso, setProgresso] = useState(0)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [popupLimiteMsg, setPopupLimiteMsg] = useState('')
  const [popupTick, setPopupTick] = useState(0)

  // Limite simples de transcrições (máximo de 6)
  const [totalTranscricoes, setTotalTranscricoes] = useState<number | null>(null)

  // Estados do RF10 (processamento e metadados)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isCanceling, setIsCanceling] = useState(false)
  const [faixasResult, setFaixasResult] = useState<FaixaMetadata[]>([])
  const [showResultado, setShowResultado] = useState(false)
  const [concluido, setConcluido] = useState(false)

  const abortControllerRef = useRef<AbortController | null>(null)
  const canceladoRef = useRef(false)
  const enviandoRef = useRef(false)
  const faixasEmProcessamentoRef = useRef<number[]>([])

  const podeEnviar = files.length > 0 && Boolean(instrumento)

  const transcricoesUsadas = totalTranscricoes ?? 0
  const transcricoesRestantes =
    totalTranscricoes === null ? null : Math.max(0, LIMITE_TRANSCRICOES - totalTranscricoes)
  const limiteAtingido = totalTranscricoes !== null && totalTranscricoes >= LIMITE_TRANSCRICOES
  const excedeLimiteComSelecao =
    totalTranscricoes !== null && totalTranscricoes + files.length > LIMITE_TRANSCRICOES

  function dispararPopupLimite(mensagem: string): void {
    setPopupLimiteMsg(mensagem)
    setPopupTick((t) => t + 1)
  }

  useEffect(() => {
    if (popupLimiteMsg) {
      requestAnimationFrame(() => {
        popupActionRef.current?.focus()
      })
    }
  }, [popupLimiteMsg, popupTick])

  async function carregarContagemTranscricoes(signal?: AbortSignal): Promise<void> {
    try {
      const resposta = await api.get<unknown>('/faixas', { signal })
      const dados = resposta.data

      if (Array.isArray(dados)) {
        setTotalTranscricoes(dados.length)
      } else if (dados && typeof dados === 'object') {
        const obj = dados as {
          total?: number
          quantidade?: number
          usadas?: number
          faixas?: unknown[]
          items?: unknown[]
        }
        if (Array.isArray(obj.faixas)) {
          setTotalTranscricoes(obj.faixas.length)
        } else if (Array.isArray(obj.items)) {
          setTotalTranscricoes(obj.items.length)
        } else if (typeof obj.total === 'number') {
          setTotalTranscricoes(obj.total)
        } else if (typeof obj.quantidade === 'number') {
          setTotalTranscricoes(obj.quantidade)
        } else if (typeof obj.usadas === 'number') {
          setTotalTranscricoes(obj.usadas)
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'CanceledError') return
      console.error('Erro ao consultar quantidade de transcrições:', err)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void carregarContagemTranscricoes(controller.signal)

    return () => {
      controller.abort()
      canceladoRef.current = true
      enviandoRef.current = false
      abortControllerRef.current?.abort()
    }
  }, [])

  function handleFiles(newFiles: FileList | null): void {
    if (!newFiles) return

    if (limiteAtingido) {
      dispararPopupLimite(
        `Você atingiu o limite de ${LIMITE_TRANSCRICOES} transcrições nesse plano. Não é possível adicionar novos arquivos durante esse mês.`
      )
      return
    }

    const avisos: string[] = []
    const validos = Array.from(newFiles).filter((f) => {
      if (!/\.(mp3|wav)$/i.test(f.name)) {
        avisos.push(`"${f.name}" não é um formato suportado. Envie arquivos MP3 ou WAV.`)
        return false
      }
      if (f.size > MAX_TAMANHO_MB * 1024 * 1024) {
        avisos.push(`"${f.name}" excede ${MAX_TAMANHO_MB} MB e foi ignorado.`)
        return false
      }
      return true
    })

    const combinados = [...files, ...validos]
    if (combinados.length > MAX_ARQUIVOS) {
      avisos.push(`Máximo de ${MAX_ARQUIVOS} arquivos por envio.`)
    }
    const proximosArquivos = combinados.slice(0, MAX_ARQUIVOS)
    setAviso(avisos.join(' '))
    setFiles(proximosArquivos)

    if (
      totalTranscricoes !== null &&
      totalTranscricoes + proximosArquivos.length > LIMITE_TRANSCRICOES
    ) {
      const restantes = transcricoesRestantes ?? 0
      dispararPopupLimite(
        `Você selecionou ${proximosArquivos.length} arquivo(s), mas só resta(m) ${restantes} transcrição(ões) no limite de ${LIMITE_TRANSCRICOES}. Remova arquivos para continuar.`
      )
    }
  }

  function handleRemoveFile(indexToRemove: number): void {
    setFiles((atuais) => atuais.filter((_, i) => i !== indexToRemove))
    setErro('')
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    setIsDragging(false)
    handleFiles(event.dataTransfer.files)
  }

  function escolherInstrumento(inst: (typeof INSTRUMENTOS)[number]): void {
    // Piano ainda não está disponível
    if (inst.valor === 'piano') return

    // Apenas seleciona o instrumento, sem iniciar o envio
    setInstrumento(inst)
  }

  function abrirConfirmacao(): void {
    if (limiteAtingido) {
      dispararPopupLimite(
        `Limite de ${LIMITE_TRANSCRICOES} transcrições atingido. Remova os arquivos selecionados para encerrar o envio.`
      )
      return
    }
    if (excedeLimiteComSelecao) {
      const restantes = transcricoesRestantes ?? 0
      dispararPopupLimite(
        `Limite de ${LIMITE_TRANSCRICOES} transcrições excedido. Remova arquivos para manter no máximo ${restantes} transcrição(ões) neste envio.`
      )
      return
    }
    setErro('')
    setShowModal(true)
  }

  // Faz polling nos metadados das faixas até todas finalizarem ou serem canceladas
  async function pollFaixas(ids: number[], signal: AbortSignal): Promise<FaixaMetadata[]> {
    const maxTentativas = 40
    const delay = (ms: number): Promise<void> => new Promise((res) => setTimeout(res, ms))
    let faixasAtuais: FaixaMetadata[] = []

    for (let tentativa = 0; tentativa < maxTentativas; tentativa++) {
      if (signal.aborted || canceladoRef.current) {
        return faixasAtuais
      }

      await delay(1500)

      if (signal.aborted || canceladoRef.current) {
        return faixasAtuais
      }

      try {
        const promessas = ids.map((id) =>
          api.get<FaixaMetadata>(`/faixas/${id}`, { signal }).then((r) => r.data)
        )
        faixasAtuais = await Promise.all(promessas)

        // Se todas as faixas foram concluídas (processado ou erro)
        const todasFinalizadas = faixasAtuais.every(
          (f) => f.status === 'processado' || f.status === 'erro'
        )
        if (todasFinalizadas) {
          return faixasAtuais
        }
      } catch (err) {
        if (signal.aborted || canceladoRef.current) {
          return faixasAtuais
        }
        console.error('Erro durante polling de metadados:', err)
      }
    }
    return faixasAtuais
  }

  async function cancelarProcessamento(): Promise<void> {
    if (isCanceling) return

    setIsCanceling(true)
    canceladoRef.current = true
    abortControllerRef.current?.abort()

    const idsParaCancelar = [...faixasEmProcessamentoRef.current]
    await cancelarMultiplasTranscricoes(idsParaCancelar)
    await carregarContagemTranscricoes()

    faixasEmProcessamentoRef.current = []
    abortControllerRef.current = null
    enviandoRef.current = false
    setIsSending(false)
    setStatusEnvio('ocioso')
    setIsProcessing(false)
    setShowModal(false)
    setProgresso(0)
    setErro('')
    setAviso('Transcrição cancelada.')
    setIsCanceling(false)
  }

  // Ao clicar em Enviar: envia os arquivos com bloqueio de clique duplo e feedback claro de estado
  async function confirmar(): Promise<void> {
    if (!podeEnviar || !instrumento || enviandoRef.current || isSending) return

    if (limiteAtingido || excedeLimiteComSelecao) {
      const restantes = transcricoesRestantes ?? 0
      setShowModal(false)
      dispararPopupLimite(
        `Limite de ${LIMITE_TRANSCRICOES} transcrições excedido. Remova arquivos para enviar no máximo ${restantes}.`
      )
      return
    }

    enviandoRef.current = true
    const controller = new AbortController()
    abortControllerRef.current = controller
    canceladoRef.current = false
    faixasEmProcessamentoRef.current = []

    setIsSending(true)
    setStatusEnvio('enviando')
    setProgresso(0)
    setErro('')
    setAviso('')
    try {
      const formData = new FormData()
      files.forEach((f) => formData.append('arquivos', f))
      formData.append('instrumento', instrumento.valor)

      const response = await api.post<FaixaMetadata[]>('/faixas/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        signal: controller.signal,
        onUploadProgress: (progressEvent) => {
          const percent = Math.round(
            (progressEvent.loaded * 100) / (progressEvent.total ?? progressEvent.loaded)
          )
          setProgresso(percent)
        }
      })

      if (canceladoRef.current || controller.signal.aborted) {
        enviandoRef.current = false
        return
      }

      // Exibe feedback visual claro de envio concluído antes de avançar para o processamento
      setProgresso(100)
      setStatusEnvio('sucesso')
      await new Promise((resolve) => setTimeout(resolve, 650))

      if (canceladoRef.current || controller.signal.aborted) {
        enviandoRef.current = false
        return
      }

      enviandoRef.current = false
      setShowModal(false)
      setIsSending(false)
      setStatusEnvio('ocioso')
      setProgresso(0)

      const criadas = response.data
      setTotalTranscricoes((prev) =>
        prev === null ? (criadas?.length ?? files.length) : prev + (criadas?.length ?? files.length)
      )

      if (criadas && criadas.length > 0) {
        // RNF05: Apresentar indicador de carregamento durante o processamento
        setIsProcessing(true)
        const ids = criadas.map((f) => f.id_faixa)
        faixasEmProcessamentoRef.current = ids

        const finalizadas = await pollFaixas(ids, controller.signal)
        if (canceladoRef.current || controller.signal.aborted) return

        faixasEmProcessamentoRef.current = []
        setFaixasResult(finalizadas.length > 0 ? finalizadas : criadas)
        setIsProcessing(false)
        setShowResultado(true)
      } else {
        setConcluido(true)
      }
    } catch (e) {
      enviandoRef.current = false
      if (canceladoRef.current || controller.signal.aborted) {
        return
      }
      const responseData = (e as { response?: { status?: number; data?: { detail?: unknown } } })
        .response
      console.error('Erro ao enviar arquivos:', responseData?.data ?? e)

      const detail = responseData?.data?.detail
      const detailTexto = typeof detail === 'string' ? detail : ''
      const bloqueadoPorLimite =
        responseData?.status === 402 ||
        responseData?.status === 429 ||
        /limite|crédito|credito|transcriç|transcric/i.test(detailTexto)

      if (bloqueadoPorLimite) {
        setTotalTranscricoes(LIMITE_TRANSCRICOES)
        setErro(
          `Limite de ${LIMITE_TRANSCRICOES} transcrições atingido. Não é possível realizar novas transcrições.`
        )
      } else {
        setErro(detailTexto || 'Erro ao enviar os arquivos. Tente novamente.')
      }

      setIsSending(false)
      setStatusEnvio('erro')
      setIsProcessing(false)
      setProgresso(0)
    }
  }

  return (
    <>
      <BotaoVoltar
        rotaPadrao="/dashboard"
        mensagemConfirmacao="Essa ação irá fazer com que cancele a atual transcrição e não salvará os áudios importados"
      />
      {step === 1 && (
        <>
          <header className="newscore-header">
            <h1 className="newscore-title font-display">Nova Escrita</h1>
            <p className="newscore-subtitle">Gere partituras em poucos cliques</p>
            {totalTranscricoes !== null && (
              <p className="newscore-subtitle up-limit-counter">
                Transcrições: {transcricoesUsadas} de {LIMITE_TRANSCRICOES} (
                {transcricoesRestantes} restantes)
              </p>
            )}
          </header>
          <div className="newscore-divider"></div>

          {limiteAtingido && (
            <p className="up-modal-erro up-limit-banner" role="alert">
              Você atingiu o limite de {LIMITE_TRANSCRICOES} transcrições. Novas transcrições estão
              bloqueadas.
            </p>
          )}

          <div
            className={`dropzone-area ${isDragging ? 'active' : ''} ${
              limiteAtingido ? 'up-area-blocked' : ''
            }`}
            onDragOver={(e) => {
              e.preventDefault()
              if (!limiteAtingido) setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => {
              if (!limiteAtingido) inputRef.current?.click()
            }}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".mp3,.wav,audio/mpeg,audio/wav"
              multiple
              disabled={limiteAtingido}
              hidden
              onChange={(e) => {
                handleFiles(e.target.files)
                e.target.value = ''
              }}
            />
            <div className="dropzone-icon-wrapper">
              <span className="dropzone-icon">+</span>
            </div>
            <span className="dropzone-text">Envie ou selecione seu arquivo de áudio aqui</span>
            <span className="dropzone-subtext">Arquivos suportados: MP3, WAV</span>
          </div>

          {aviso && (
            <p className="up-modal-erro up-limit-banner" >
              {aviso}
            </p>
          )}

          {files.length > 0 && (
            <div className="up-files">
              {files.map((file, index) => (
                <div className="up-file-item" key={`${file.name}-${index}`}>
                  <span className="up-file-name">{file.name}</span>
                  <span className="up-file-size">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                  <button
                    type="button"
                    className="up-file-remove"
                    onClick={() => handleRemoveFile(index)}
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {step === 1 && (
        <div className="instrument-selection">
          <div className="up-file-list-preview">
            {files.map((f, i) => (
              <p key={`${f.name}-${i}`} className="up-file-preview-item">
                {f.name}
              </p>
            ))}
          </div>

          <header className="newscore-header">
            <h1 className="newscore-title font-display">Instrumento</h1>
            <p className="newscore-subtitle">Para qual instrumento você quer escrever?</p>
          </header>

          <div className="cards-grid">
            {INSTRUMENTOS.map((inst) => (
              <div
                key={inst.valor}
                className={`instrument-card ${instrumento?.valor === inst.valor ? 'selected' : ''}`}
                onClick={() => escolherInstrumento(inst)}
              >
                <img src={inst.foto} alt={inst.nome} className="instrument-photo" />
                <div className="instrument-name font-display">{inst.nome}</div>
                {inst.valor === 'piano' && (
                  <span className="instrument-coming-soon">Em breve</span>
                )}
              </div>
            ))}
          </div>
          {!podeEnviar && (
            <p className="up-form-hint" role="status">
              {files.length === 0 && 'Adicione pelo menos um arquivo MP3 ou WAV. '}
              {!instrumento && 'Selecione o instrumento Violão.'}
            </p>
          )}
          <button
            type="button"
            className={`btn btn-primary up-continue up-send-btn ${!podeEnviar || isSending || isProcessing ? 'up-send-btn--desabilitado' : ''}`}
            disabled={!podeEnviar || isSending || isProcessing}
            aria-disabled={!podeEnviar || isSending || isProcessing}
            onClick={abrirConfirmacao}
          >
            <Upload size={16} aria-hidden="true" />
            <span>Iniciar transcrição</span>
          </button>
        </div>
      )}

      {popupLimiteMsg && (
        <div
          key={popupTick}
          className="loading-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="popup-limite-titulo"
        >
          <div className="up-modal up-popup-modal">
            <h2 id="popup-limite-titulo" className="font-display up-modal-title">
              Limite de transcrições
            </h2>
            <p className="up-modal-erro up-popup-mensagem">
              {popupLimiteMsg}
            </p>
            <button
              ref={popupActionRef}
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => setPopupLimiteMsg('')}
            >
              Entendi, remover arquivos
            </button>
          </div>
        </div>
      )}

      {showModal && instrumento && (
        <div className="loading-overlay">
          <div className="up-modal">
            <h2 className="font-display up-modal-title">Confirmar envio</h2>
            <div className="up-modal-list">
              {files.map((f, i) => (
                <div className="up-modal-item" key={`${f.name}-${i}`}>
                  <span className="up-modal-file">{f.name}</span>
                  <span className="up-modal-inst">{instrumento.nome}</span>
                </div>
              ))}
            </div>
            {statusEnvio === 'enviando' && (
              <div className="up-progress-wrapper" role="status" aria-live="polite">
                <div className="up-progress-track">
                  <div
                    className="up-progress-bar"
                    style={{ width: `${progresso}%` }}
                  />
                </div>
                <p className="up-progress-label">
                  Enviando arquivo(s)... {progresso}%
                </p>
              </div>
            )}
            {statusEnvio === 'sucesso' && (
              <div className="up-send-feedback up-send-feedback--sucesso" role="status">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Envio concluído! Iniciando análise musical...</span>
              </div>
            )}
            {statusEnvio === 'erro' && erro && (
              <div className="up-send-feedback up-send-feedback--erro" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{erro}</span>
              </div>
            )}

            {/* Permite voltar à seleção sem perder arquivos ou instrumento */}
            <button
              type="button"
              className="btn btn-ghost btn-full up-modal-voltar-btn"
              disabled={isSending || statusEnvio === 'sucesso'}
              onClick={() => {
                setShowModal(false)
                setStatusEnvio('ocioso')
                setErro('')
              }}
            >
              Voltar
            </button>
            <button
              type="button"
              className={`btn btn-primary btn-full up-send-btn ${
                !podeEnviar
                  ? 'up-send-btn--desabilitado'
                  : statusEnvio === 'enviando'
                    ? 'up-send-btn--enviando'
                    : statusEnvio === 'sucesso'
                      ? 'up-send-btn--sucesso'
                      : statusEnvio === 'erro'
                        ? 'up-send-btn--erro'
                        : ''
              }`}
              disabled={
                !podeEnviar ||
                isSending ||
                statusEnvio === 'sucesso' ||
                limiteAtingido ||
                excedeLimiteComSelecao
              }
              aria-busy={statusEnvio === 'enviando'}
              onClick={() => {
                void confirmar()
              }}
            >
              {statusEnvio === 'enviando' ? (
                <>
                  <Loader2 size={16} className="up-send-spinner" aria-hidden="true" />
                  <span>Enviando... {progresso > 0 ? `${progresso}%` : ''}</span>
                </>
              ) : statusEnvio === 'sucesso' ? (
                <>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>Envio concluído!</span>
                </>
              ) : statusEnvio === 'erro' ? (
                <>
                  <RotateCcw size={16} aria-hidden="true" />
                  <span>Tentar novamente</span>
                </>
              ) : (
                <>
                  <Upload size={16} aria-hidden="true" />
                  <span>{files.length > 1 ? 'Enviar arquivos' : 'Enviar arquivo'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* RNF05: Indicador de carregamento durante o processamento do áudio */}
      {isProcessing && (
        <div className="loading-overlay">
          <div className="up-modal up-processing-modal">
            <div className="loading-spinner" />
            <h2 className="font-display up-modal-title up-processing-title">
              Processando Áudio
            </h2>
            <p className="up-processing-desc">
              Extraindo tom, ritmo (BPM) e duração com precisão via librosa...
            </p>
            <div className="up-processing-badge">
              <span className="up-processing-dot" />
              Análise musical em andamento
            </div>
            <div className="up-processing-cancel-wrapper">
              <button
                type="button"
                className="btn btn-ghost btn-full"
                disabled={isCanceling}
                onClick={() => {
                  void cancelarProcessamento()
                }}
              >
                {isCanceling ? 'Cancelando...' : 'Cancelar transcrição'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RF10: Exibição dos metadados extraídos (Tom, BPM, Duração) */}
      {showResultado && (
        <div className="loading-overlay">
          <div className="up-modal up-result-modal">
            <div className="up-result-header">
              <span className="up-result-icon">🎵</span>
              <div>
                <h2 className="font-display up-modal-title up-result-title">
                  Metadados Extraídos
                </h2>
                <p className="up-result-subtitle">
                  Análise de áudio concluída com sucesso
                </p>
              </div>
            </div>

            <div className="up-modal-list up-result-list">
              {faixasResult.map((faixa) => (
                <div key={faixa.id_faixa} className="up-result-card">
                  <div className="up-result-card-header">
                    <span className="up-result-filename">
                      {faixa.nome_arquivo}
                    </span>
                    <span className={`status-pill ${faixa.status}`}>
                      {faixa.status === 'processado'
                        ? '● Processado'
                        : faixa.status === 'erro'
                        ? '✕ Erro'
                        : '◌ Em análise'}
                    </span>
                  </div>

                  {faixa.status === 'processado' ? (
                    <div className="metadata-grid up-result-metadata-grid">
                      <div className="metadata-card">
                        <span className="metadata-icon">🎵</span>
                        <span className="metadata-label">Tom</span>
                        <span className="metadata-value">{formatarTom(faixa.tom)}</span>
                      </div>
                      <div className="metadata-card">
                        <span className="metadata-icon">⏱️</span>
                        <span className="metadata-label">Ritmo / BPM</span>
                        <span className="metadata-value">{formatarBpm(faixa.bpm)}</span>
                      </div>
                      <div className="metadata-card">
                        <span className="metadata-icon">⏳</span>
                        <span className="metadata-label">Duração</span>
                        <span className="metadata-value">
                          {formatarDuracao(faixa.duracao_segundos)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="up-result-error">
                      Não foi possível extrair os metadados deste áudio.
                    </p>
                  )}
                </div>
              ))}
            </div>

            <p className="up-result-footer-note">
              Os acordes já foram identificados e os metadados musicais foram salvos.
            </p>

            <div className="up-result-actions">
              <button
                type="button"
                className="btn btn-full up-result-new-btn"
                onClick={() => {
                  setShowResultado(false)
                  setFiles([])
                  setInstrumento(null)
                  setStep(1)
                  void carregarContagemTranscricoes()
                }}
              >
                Novo Envio
              </button>
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => navigate('/dashboard')}
              >
                Ver Partituras
              </button>
            </div>
          </div>
        </div>
      )}

      {concluido && (
        <div className="loading-overlay">
          <div className="up-modal">
            <h2 className="font-display up-modal-title">Acordes identificados</h2>
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => navigate('/dashboard')}
            >
              Ok
            </button>
          </div>
        </div>
      )}
    </>
  )
}

export default UploadPage
