import React from 'react'
import { LocateFixed, Pause, Play, VolumeX } from 'lucide-react'
import { StatusReproducaoAudio } from '../hooks/useAudioSync'
import { formatarTempoCompasso } from '../utils/cifraCompasso'
import '../assets/playerAudio.css'

export interface PlayerAudioResultadoProps {
  status: StatusReproducaoAudio
  isTocando: boolean
  isIndisponivel: boolean
  mensagemIndisponivel?: string
  tempoAtual: number
  duracao: number
  compassoAtivoNumero?: number | null
  acordeAtivoCifra?: string | null
  acordeAtivoNome?: string | null
  rolagemAutomatica: boolean
  onAlternarRolagemAutomatica: () => void
  onAlternarReproducao: () => void
  onBuscarTempo: (segundos: number) => void
}

/**
 * Barra de reprodução fixa na base da janela (RF12 / Task #45).
 * Mantém Tocar/Pausar, progresso, acorde atual e toggle de rolagem automática
 * sempre acessíveis sem precisar rolar a página.
 */
export const PlayerAudioResultado: React.FC<PlayerAudioResultadoProps> = ({
  status,
  isTocando,
  isIndisponivel,
  mensagemIndisponivel,
  tempoAtual,
  duracao,
  compassoAtivoNumero = null,
  acordeAtivoCifra = null,
  acordeAtivoNome = null,
  rolagemAutomatica,
  onAlternarRolagemAutomatica,
  onAlternarReproducao,
  onBuscarTempo
}) => {
  const duracaoSegura = duracao > 0 ? duracao : 0
  const progressoPercentual =
    duracaoSegura > 0 ? Math.min(100, Math.max(0, (tempoAtual / duracaoSegura) * 100)) : 0

  const handleSeek = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const novoTempo = Number(event.target.value)
    if (Number.isFinite(novoTempo)) {
      onBuscarTempo(novoTempo)
    }
  }

  return (
    <aside
      className={`player-audio-dock ${isTocando ? 'player-audio-dock--tocando' : ''} ${isIndisponivel ? 'player-audio-dock--indisponivel' : ''}`}
      aria-label="Reprodutor de áudio da faixa"
    >
      <div className="player-audio-dock-inner">
        <div className="player-audio-principal">
          <button
            type="button"
            className={`player-audio-btn ${isTocando ? 'player-audio-btn--pausar' : ''}`}
            onClick={onAlternarReproducao}
            disabled={isIndisponivel}
            aria-label={isTocando ? 'Pausar áudio' : 'Tocar áudio'}
          >
            {isIndisponivel ? (
              <VolumeX size={16} aria-hidden="true" />
            ) : isTocando ? (
              <Pause size={16} aria-hidden="true" />
            ) : (
              <Play size={16} aria-hidden="true" />
            )}
            <span>{isTocando ? 'Pausar' : 'Tocar'}</span>
          </button>

          {isIndisponivel ? (
            <p className="player-audio-aviso" role="status">
              {mensagemIndisponivel || 'Áudio indisponível para reprodução no momento.'}
            </p>
          ) : (
            <div className="player-audio-progresso-grupo">
              <span className="player-audio-tempo" aria-label="Tempo atual">
                {formatarTempoCompasso(tempoAtual)}
              </span>

              <input
                type="range"
                className="player-audio-range"
                min={0}
                max={duracaoSegura || 1}
                step={0.05}
                value={Math.min(tempoAtual, duracaoSegura || 1)}
                disabled={duracaoSegura <= 0}
                onChange={handleSeek}
                aria-label="Linha do tempo do áudio"
                style={{ '--progresso': `${progressoPercentual}%` } as React.CSSProperties}
              />

              <span
                className="player-audio-tempo player-audio-tempo--total"
                aria-label="Duração total"
              >
                {formatarTempoCompasso(duracaoSegura)}
              </span>
            </div>
          )}

          <button
            type="button"
            className={`player-audio-scroll-btn ${rolagemAutomatica ? 'player-audio-scroll-btn--ativo' : ''}`}
            onClick={onAlternarRolagemAutomatica}
            disabled={isIndisponivel}
            aria-pressed={rolagemAutomatica}
            title={
              rolagemAutomatica
                ? 'Desativar rolagem automática'
                : 'Ativar rolagem automática'
            }
          >
            <LocateFixed size={15} aria-hidden="true" />
            <span>Rolagem automática</span>
          </button>
        </div>

        {!isIndisponivel && (acordeAtivoCifra || compassoAtivoNumero != null) && (
          <div className="player-audio-agora" aria-live="polite">
            <span className="player-audio-agora-dot" aria-hidden="true" />
            {compassoAtivoNumero != null && (
              <span className="player-audio-agora-compasso">
                Compasso {compassoAtivoNumero}
              </span>
            )}
            {acordeAtivoCifra && (
              <strong className="player-audio-agora-cifra font-display">
                {acordeAtivoCifra}
              </strong>
            )}
            {acordeAtivoNome && (
              <span className="player-audio-agora-nome">{acordeAtivoNome}</span>
            )}
            {status === 'pausado' && (
              <span className="player-audio-agora-status">Pausado</span>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}

export default PlayerAudioResultado
