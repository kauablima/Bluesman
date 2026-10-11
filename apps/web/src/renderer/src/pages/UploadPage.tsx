import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../service/api'
import '../assets/upload.css'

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

const MAX_ARQUIVOS = 6
const MAX_TAMANHO_MB = 50

function UploadPage(): React.JSX.Element {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)

  const [step, setStep] = useState<1 | 2>(1)
  const [files, setFiles] = useState<File[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [instrumento, setInstrumento] = useState<(typeof INSTRUMENTOS)[number] | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [progresso, setProgresso] = useState(0)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [concluido, setConcluido] = useState(false)

  function handleFiles(newFiles: FileList | null): void {
    if (!newFiles) return

    const avisos: string[] = []
    const validos = Array.from(newFiles).filter((f) => {
      if (!/\.(mp3|wav)$/i.test(f.name)) return false
      if (f.size > MAX_TAMANHO_MB * 1024 * 1024) {
        avisos.push(`"${f.name}" excede ${MAX_TAMANHO_MB} MB e foi ignorado.`)
        return false
      }
      return true
    })

    const total = [...files, ...validos]
    const mensagens: string[] = [...avisos]
    if (total.length > MAX_ARQUIVOS) mensagens.push(`Máximo de ${MAX_ARQUIVOS} arquivos por envio.`)
    setAviso(mensagens.join(' '))
    setFiles(total.slice(0, MAX_ARQUIVOS))
  }

  function handleRemoveFile(indexToRemove: number): void {
    setFiles((atuais) => atuais.filter((_, i) => i !== indexToRemove))
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    setIsDragging(false)
    handleFiles(event.dataTransfer.files)
  }

  function escolherInstrumento(inst: (typeof INSTRUMENTOS)[number]): void {
    setInstrumento(inst)
    setShowModal(true)
  }

  // Ao clicar em Ok: envia os arquivos e volta para a home
  async function confirmar(): Promise<void> {
    if (!instrumento) return
    setIsSending(true)
    setProgresso(0)
    setErro('')
    try {
      const formData = new FormData()
      files.forEach((f) => formData.append('arquivos', f))
      formData.append('instrumento', instrumento.valor)
      await api.post('/faixas/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          const percent = Math.round(
            (progressEvent.loaded * 100) / (progressEvent.total ?? progressEvent.loaded)
          )
          setProgresso(percent)
        }
      })
      setShowModal(false)
      setIsSending(false)
      setProgresso(0)
      setConcluido(true)
    } catch (e) {
      console.error('Erro ao enviar arquivos:', (e as { response?: { data?: unknown } }).response?.data ?? e)
      const detail = (e as { response?: { data?: { detail?: unknown } } }).response?.data?.detail
      setErro(typeof detail === 'string' ? detail : 'Erro ao enviar os arquivos. Tente novamente.')
      setIsSending(false)
      setProgresso(0)
    }
  }

  return (
    <>
      {step === 1 && (
        <>
          <header className="newscore-header">
            <h1 className="newscore-title font-display">Nova Escrita</h1>
            <p className="newscore-subtitle">Gere partituras em poucos cliques</p>
          </header>
          <div className="newscore-divider"></div>

          <div
            className={`dropzone-area ${isDragging ? 'active' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".mp3,.wav,audio/mpeg,audio/wav"
              multiple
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
            <p className="up-modal-erro" style={{ marginTop: '1rem' }}>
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
              <button
                type="button"
                className="btn btn-primary up-continue"
                onClick={() => setStep(2)}
              >
                Continuar
              </button>
            </div>
          )}
        </>
      )}

      {step === 2 && (
        <div className="instrument-selection">
          <div style={{ marginBottom: '3rem' }}>
            {files.map((f, i) => (
              <p
                key={`${f.name}-${i}`}
                style={{
                  color: 'var(--color-cinza-claro)',
                  fontSize: '14px',
                  marginTop: '0.5rem',
                  textAlign: 'center'
                }}
              >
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
              </div>
            ))}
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
            {isSending && (
              <div style={{ margin: '1rem 0' }}>
                <div
                  style={{
                    height: '6px',
                    borderRadius: '3px',
                    background: 'var(--color-cinza-escuro, #2a2a2a)',
                    overflow: 'hidden'
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${progresso}%`,
                      background: 'var(--color-primaria, #7c3aed)',
                      borderRadius: '3px',
                      transition: 'width 0.2s ease'
                    }}
                  />
                </div>
                <p
                  style={{
                    textAlign: 'center',
                    fontSize: '12px',
                    marginTop: '0.4rem',
                    color: 'var(--color-cinza-claro)'
                  }}
                >
                  Enviando... {progresso}%
                </p>
              </div>
            )}
            {erro && <p className="up-modal-erro">{erro}</p>}
            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={isSending}
              onClick={confirmar}
            >
              {isSending ? 'Enviando...' : 'Ok'}
            </button>
          </div>
        </div>
      )}
      {concluido && (
        <div className="loading-overlay">
          <div className="up-modal">
            <h2 className="font-display up-modal-title">Transcrição em construção</h2>
            <p style={{ color: 'var(--color-cinza-claro)', fontSize: '14px', marginBottom: '1.5rem' }}>
              A partir daqui você veria a cifra transcrita do seu áudio, mas essa tela ainda está
              em construção. Suas faixas já estão salvas na página inicial.
            </p>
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
