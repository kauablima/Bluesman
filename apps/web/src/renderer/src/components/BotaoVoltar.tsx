import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './BotaoVoltar.css'

interface BotaoVoltarProps {
  rotaPadrao?: string
  mensagemConfirmacao?: string
  antesDeVoltar?: () => void
}

export const BotaoVoltar: React.FC<BotaoVoltarProps> = ({
  rotaPadrao = '/dashboard',
  mensagemConfirmacao,
  antesDeVoltar
}) => {
  const navigate = useNavigate()
  const [mostrarModal, setMostrarModal] = useState(false)

  const pararAudios = (): void => {
    const audios = document.querySelectorAll('audio')
    audios.forEach((audio) => {
      audio.pause()
      audio.currentTime = 0
    })
  }

  const executarVolta = (): void => {
    pararAudios()
    if (antesDeVoltar) {
      antesDeVoltar()
    }
    if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate(rotaPadrao)
    }
  }

  const handleClick = (): void => {
    if (mensagemConfirmacao) {
      setMostrarModal(true)
      return
    }
    executarVolta()
  }

  const handleConfirmar = (): void => {
    setMostrarModal(false)
    executarVolta()
  }

  const handleCancelar = (): void => {
    setMostrarModal(false)
  }

  return (
    <>
      <div className="botao-voltar-bar">
        <button
          type="button"
          className="botao-voltar"
          onClick={handleClick}
          aria-label="Voltar para a tela anterior"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5" />
            <path d="M12 19l-7-7 7-7" />
          </svg>
          <span>Voltar</span>
        </button>
      </div>

      {mostrarModal && (
        <div className="botao-voltar-modal-overlay" role="dialog" aria-modal="true">
          <div className="botao-voltar-modal-content">
            <h3 className="botao-voltar-modal-title">Atenção</h3>
            <p className="botao-voltar-modal-message">{mensagemConfirmacao}</p>
            <div className="botao-voltar-modal-actions">
              <button
                type="button"
                className="botao-voltar-btn-cancelar"
                onClick={handleCancelar}
              >
                Continuar aqui
              </button>
              <button
                type="button"
                className="botao-voltar-btn-confirmar"
                onClick={handleConfirmar}
              >
                Voltar mesmo assim
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
