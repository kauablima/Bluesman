import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../service/api'
import {
  AcordeCompasso,
  CompassoItem,
  isAcordeAtivoNoTempo,
  isCompassoAtivoNoTempo,
  traduzirCifraParaPortugues
} from '../utils/cifraCompasso'

export type StatusReproducaoAudio = 'carregando' | 'pronto' | 'tocando' | 'pausado' | 'indisponivel'

export interface UseAudioSyncOptions {
  idFaixa?: string | number | null
  compassos: CompassoItem[]
  duracaoFallback?: number | null
}

export interface EstadoSincronizacaoAudio {
  status: StatusReproducaoAudio
  isTocando: boolean
  isPausado: boolean
  isIndisponivel: boolean
  mensagemIndisponivel: string
  tempoAtual: number
  /**
   * Tempo usado para destacar compasso/acorde na interface:
   * - `null` no estado inicial ou após terminar o áudio (limpa destaques)
   * - número >= 0 enquanto tocando ou pausado (mantém destaque ao pausar)
   */
  tempoAtivo: number | null
  duracao: number
  compassoAtivoNumero: number | null
  acordeAtivo: AcordeCompasso | null
  acordeAtivoCifra: string | null
  acordeAtivoNome: string | null
  alternarReproducao: () => Promise<void>
  irParaTempo: (segundos: number) => void
}

/**
 * Monta a URL de streaming autenticado via query parameter `?token=...`,
 * conforme contrato do backend: GET /faixas/{id_faixa}/audio?token={token}.
 */
export function construirUrlAudioFaixa(idFaixa?: string | number | null): string | null {
  if (idFaixa == null || String(idFaixa).trim() === '') return null

  const baseUrl = (api.defaults.baseURL || 'http://localhost:8000').replace(/\/+$/, '')
  const token = localStorage.getItem('@Bluesman:token')
  const urlBase = `${baseUrl}/faixas/${encodeURIComponent(String(idFaixa))}/audio`

  if (!token) return urlBase
  return `${urlBase}?token=${encodeURIComponent(token)}`
}

/**
 * Encontra o compasso e acorde ativos para um instante específico em segundos.
 */
export function encontrarDestaqueNoTempo(
  compassos: CompassoItem[],
  tempoSegundos: number | null
): {
  compassoAtivoNumero: number | null
  acordeAtivo: AcordeCompasso | null
  acordeAtivoCifra: string | null
  acordeAtivoNome: string | null
} {
  if (tempoSegundos == null || !Number.isFinite(tempoSegundos) || tempoSegundos < 0) {
    return {
      compassoAtivoNumero: null,
      acordeAtivo: null,
      acordeAtivoCifra: null,
      acordeAtivoNome: null
    }
  }

  const compassoAtivo = compassos.find((compasso) =>
    isCompassoAtivoNoTempo(compasso, tempoSegundos)
  )

  if (!compassoAtivo) {
    return {
      compassoAtivoNumero: null,
      acordeAtivo: null,
      acordeAtivoCifra: null,
      acordeAtivoNome: null
    }
  }

  const acordeEncontrado =
    compassoAtivo.acordes.find((acorde) => isAcordeAtivoNoTempo(acorde, tempoSegundos)) ??
    compassoAtivo.acordes[0] ??
    null

  if (!acordeEncontrado) {
    return {
      compassoAtivoNumero: compassoAtivo.numero,
      acordeAtivo: null,
      acordeAtivoCifra: null,
      acordeAtivoNome: null
    }
  }

  const { cifra, nomeExtenso } = traduzirCifraParaPortugues(acordeEncontrado.cifra)

  return {
    compassoAtivoNumero: compassoAtivo.numero,
    acordeAtivo: acordeEncontrado,
    acordeAtivoCifra: cifra,
    acordeAtivoNome: nomeExtenso
  }
}

/**
 * Hook de reprodução de áudio nativo com sincronização de alta precisão (requestAnimationFrame)
 * para destacar compasso e acorde em tempo real sem atraso perceptível (RF12 / Task #45).
 */
export function useAudioSync({
  idFaixa,
  compassos,
  duracaoFallback = null
}: UseAudioSyncOptions): EstadoSincronizacaoAudio {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const rafRef = useRef<number | null>(null)
  const ultimoTempoRenderRef = useRef<number>(-1)

  const [status, setStatus] = useState<StatusReproducaoAudio>('carregando')
  const [mensagemIndisponivel, setMensagemIndisponivel] = useState('')
  const [tempoAtual, setTempoAtual] = useState(0)
  const [tempoAtivo, setTempoAtivo] = useState<number | null>(null)
  const [duracaoAudio, setDuracaoAudio] = useState<number>(0)

  const urlAudio = useMemo(() => construirUrlAudioFaixa(idFaixa), [idFaixa])

  const duracaoDosCompassos = useMemo(() => {
    if (compassos.length === 0) return 0
    return compassos[compassos.length - 1].fim
  }, [compassos])

  const duracao = useMemo(() => {
    if (Number.isFinite(duracaoAudio) && duracaoAudio > 0) return duracaoAudio
    if (duracaoFallback != null && duracaoFallback > 0) return duracaoFallback
    return duracaoDosCompassos
  }, [duracaoAudio, duracaoFallback, duracaoDosCompassos])

  const cancelarLoopRaf = useCallback((): void => {
    if (rafRef.current != null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const iniciarLoopRaf = useCallback((): void => {
    cancelarLoopRaf()

    const atualizarFrame = (): void => {
      const audio = audioRef.current
      if (!audio || audio.paused || audio.ended) {
        rafRef.current = null
        return
      }

      const atual = audio.currentTime
      if (Math.abs(atual - ultimoTempoRenderRef.current) >= 0.016) {
        ultimoTempoRenderRef.current = atual
        setTempoAtual(atual)
        setTempoAtivo(atual)
      }

      rafRef.current = window.requestAnimationFrame(atualizarFrame)
    }

    rafRef.current = window.requestAnimationFrame(atualizarFrame)
  }, [cancelarLoopRaf])

  useEffect(() => {
    cancelarLoopRaf()
    ultimoTempoRenderRef.current = -1

    if (!urlAudio) {
      audioRef.current = null
      setStatus('indisponivel')
      setMensagemIndisponivel('Áudio indisponível para esta faixa.')
      setTempoAtual(0)
      setTempoAtivo(null)
      setDuracaoAudio(0)
      return
    }

    const audio = new Audio()
    audio.preload = 'metadata'
    audio.src = urlAudio
    audioRef.current = audio

    setStatus('carregando')
    setMensagemIndisponivel('')
    setTempoAtual(0)
    setTempoAtivo(null)
    setDuracaoAudio(0)

    const onLoadedMetadata = (): void => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuracaoAudio(audio.duration)
      }
      setStatus((atual) => (atual === 'carregando' ? 'pronto' : atual))
    }

    const onCanPlay = (): void => {
      setStatus((atual) => (atual === 'carregando' ? 'pronto' : atual))
    }

    const onPlay = (): void => {
      const atual = audio.currentTime
      ultimoTempoRenderRef.current = atual
      setTempoAtual(atual)
      setTempoAtivo(atual)
      setStatus('tocando')
      iniciarLoopRaf()
    }

    const onPause = (): void => {
      cancelarLoopRaf()
      if (audio.ended) return
      const atual = audio.currentTime
      ultimoTempoRenderRef.current = atual
      setTempoAtual(atual)
      setTempoAtivo(atual)
      setStatus('pausado')
    }

    const onEnded = (): void => {
      cancelarLoopRaf()
      audio.currentTime = 0
      ultimoTempoRenderRef.current = -1
      setTempoAtual(0)
      setTempoAtivo(null)
      setStatus('pronto')
    }

    const onError = (): void => {
      cancelarLoopRaf()
      ultimoTempoRenderRef.current = -1
      setTempoAtual(0)
      setTempoAtivo(null)
      setStatus('indisponivel')
      setMensagemIndisponivel('Áudio original indisponível no servidor para esta faixa.')
    }

    audio.addEventListener('loadedmetadata', onLoadedMetadata)
    audio.addEventListener('canplay', onCanPlay)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)

    return () => {
      cancelarLoopRaf()
      audio.pause()
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('canplay', onCanPlay)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
      audio.src = ''
      audioRef.current = null
    }
  }, [urlAudio, cancelarLoopRaf, iniciarLoopRaf])

  const alternarReproducao = useCallback(async (): Promise<void> => {
    const audio = audioRef.current
    if (!audio || status === 'indisponivel') return

    if (!audio.paused) {
      audio.pause()
      return
    }

    try {
      await audio.play()
    } catch {
      cancelarLoopRaf()
      setStatus('indisponivel')
      setMensagemIndisponivel('Não foi possível reproduzir o áudio desta faixa.')
      setTempoAtivo(null)
    }
  }, [status, cancelarLoopRaf])

  const irParaTempo = useCallback(
    (segundos: number): void => {
      const audio = audioRef.current
      if (!audio || status === 'indisponivel') return

      const limiteMaximo =
        Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duracao
      const tempoNormalizado = Math.max(
        0,
        limiteMaximo > 0 ? Math.min(segundos, limiteMaximo) : segundos
      )

      audio.currentTime = tempoNormalizado
      ultimoTempoRenderRef.current = tempoNormalizado
      setTempoAtual(tempoNormalizado)
      setTempoAtivo(tempoNormalizado)
    },
    [status, duracao]
  )

  const destaque = useMemo(
    () => encontrarDestaqueNoTempo(compassos, tempoAtivo),
    [compassos, tempoAtivo]
  )

  return {
    status,
    isTocando: status === 'tocando',
    isPausado: status === 'pausado',
    isIndisponivel: status === 'indisponivel',
    mensagemIndisponivel,
    tempoAtual,
    tempoAtivo,
    duracao,
    compassoAtivoNumero: destaque.compassoAtivoNumero,
    acordeAtivo: destaque.acordeAtivo,
    acordeAtivoCifra: destaque.acordeAtivoCifra,
    acordeAtivoNome: destaque.acordeAtivoNome,
    alternarReproducao,
    irParaTempo
  }
}
