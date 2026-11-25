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

interface EstadoInternoAudio {
  url: string | null
  status: StatusReproducaoAudio
  mensagemIndisponivel: string
  tempoAtual: number
  tempoAtivo: number | null
  duracaoAudio: number
}

function criarEstadoInicial(url: string | null): EstadoInternoAudio {
  if (!url) {
    return {
      url: null,
      status: 'indisponivel',
      mensagemIndisponivel: 'Áudio indisponível para esta faixa.',
      tempoAtual: 0,
      tempoAtivo: null,
      duracaoAudio: 0
    }
  }

  return {
    url,
    status: 'carregando',
    mensagemIndisponivel: '',
    tempoAtual: 0,
    tempoAtivo: null,
    duracaoAudio: 0
  }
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

  const urlAudio = useMemo(() => construirUrlAudioFaixa(idFaixa), [idFaixa])
  const [estadoInterno, setEstadoInterno] = useState<EstadoInternoAudio>(() =>
    criarEstadoInicial(urlAudio)
  )

  // Deriva estado limpo automaticamente se a faixa (urlAudio) mudar, evitando setState síncrono no effect
  const estado =
    estadoInterno.url === urlAudio ? estadoInterno : criarEstadoInicial(urlAudio)

  const duracaoDosCompassos = useMemo(() => {
    if (compassos.length === 0) return 0
    return compassos[compassos.length - 1].fim
  }, [compassos])

  const duracao = useMemo(() => {
    if (Number.isFinite(estado.duracaoAudio) && estado.duracaoAudio > 0) {
      return estado.duracaoAudio
    }
    if (duracaoFallback != null && duracaoFallback > 0) return duracaoFallback
    return duracaoDosCompassos
  }, [estado.duracaoAudio, duracaoFallback, duracaoDosCompassos])

  const cancelarLoopRaf = useCallback((): void => {
    if (rafRef.current != null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const iniciarLoopRaf = useCallback(
    (urlAlvo: string): void => {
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
          setEstadoInterno((prev) => {
            const base = prev.url === urlAlvo ? prev : criarEstadoInicial(urlAlvo)
            return {
              ...base,
              status: 'tocando',
              tempoAtual: atual,
              tempoAtivo: atual
            }
          })
        }

        rafRef.current = window.requestAnimationFrame(atualizarFrame)
      }

      rafRef.current = window.requestAnimationFrame(atualizarFrame)
    },
    [cancelarLoopRaf]
  )

  useEffect(() => {
    cancelarLoopRaf()
    ultimoTempoRenderRef.current = -1

    if (!urlAudio) {
      audioRef.current = null
      return
    }

    const audio = new Audio()
    audio.preload = 'metadata'
    audio.src = urlAudio
    audioRef.current = audio

    const atualizarEstado = (
      updater: (base: EstadoInternoAudio) => EstadoInternoAudio
    ): void => {
      setEstadoInterno((prev) => {
        const base = prev.url === urlAudio ? prev : criarEstadoInicial(urlAudio)
        return updater(base)
      })
    }

    const onLoadedMetadata = (): void => {
      const novaDuracao =
        Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
      atualizarEstado((base) => ({
        ...base,
        duracaoAudio: novaDuracao || base.duracaoAudio,
        status: base.status === 'carregando' ? 'pronto' : base.status
      }))
    }

    const onCanPlay = (): void => {
      atualizarEstado((base) => ({
        ...base,
        status: base.status === 'carregando' ? 'pronto' : base.status
      }))
    }

    const onPlay = (): void => {
      const atual = audio.currentTime
      ultimoTempoRenderRef.current = atual
      atualizarEstado((base) => ({
        ...base,
        status: 'tocando',
        tempoAtual: atual,
        tempoAtivo: atual
      }))
      iniciarLoopRaf(urlAudio)
    }

    const onPause = (): void => {
      cancelarLoopRaf()
      if (audio.ended) return
      const atual = audio.currentTime
      ultimoTempoRenderRef.current = atual
      atualizarEstado((base) => ({
        ...base,
        status: 'pausado',
        tempoAtual: atual,
        tempoAtivo: atual
      }))
    }

    const onEnded = (): void => {
      cancelarLoopRaf()
      audio.currentTime = 0
      ultimoTempoRenderRef.current = -1
      atualizarEstado((base) => ({
        ...base,
        status: 'pronto',
        tempoAtual: 0,
        tempoAtivo: null
      }))
    }

    const onError = (): void => {
      cancelarLoopRaf()
      ultimoTempoRenderRef.current = -1
      atualizarEstado((base) => ({
        ...base,
        status: 'indisponivel',
        mensagemIndisponivel: 'Áudio original indisponível no servidor para esta faixa.',
        tempoAtual: 0,
        tempoAtivo: null
      }))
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
    if (!audio || !urlAudio || estado.status === 'indisponivel') return

    if (!audio.paused) {
      audio.pause()
      return
    }

    try {
      await audio.play()
    } catch {
      cancelarLoopRaf()
      setEstadoInterno((prev) => {
        const base = prev.url === urlAudio ? prev : criarEstadoInicial(urlAudio)
        return {
          ...base,
          status: 'indisponivel',
          mensagemIndisponivel: 'Não foi possível reproduzir o áudio desta faixa.',
          tempoAtivo: null
        }
      })
    }
  }, [urlAudio, estado.status, cancelarLoopRaf])

  const irParaTempo = useCallback(
    (segundos: number): void => {
      const audio = audioRef.current
      if (!audio || !urlAudio || estado.status === 'indisponivel') return

      const limiteMaximo =
        Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duracao
      const tempoNormalizado = Math.max(
        0,
        limiteMaximo > 0 ? Math.min(segundos, limiteMaximo) : segundos
      )

      audio.currentTime = tempoNormalizado
      ultimoTempoRenderRef.current = tempoNormalizado
      setEstadoInterno((prev) => {
        const base = prev.url === urlAudio ? prev : criarEstadoInicial(urlAudio)
        return {
          ...base,
          tempoAtual: tempoNormalizado,
          tempoAtivo: tempoNormalizado
        }
      })
    },
    [urlAudio, estado.status, duracao]
  )

  const destaque = useMemo(
    () => encontrarDestaqueNoTempo(compassos, estado.tempoAtivo),
    [compassos, estado.tempoAtivo]
  )

  return {
    status: estado.status,
    isTocando: estado.status === 'tocando',
    isPausado: estado.status === 'pausado',
    isIndisponivel: estado.status === 'indisponivel',
    mensagemIndisponivel: estado.mensagemIndisponivel,
    tempoAtual: estado.tempoAtual,
    tempoAtivo: estado.tempoAtivo,
    duracao,
    compassoAtivoNumero: destaque.compassoAtivoNumero,
    acordeAtivo: destaque.acordeAtivo,
    acordeAtivoCifra: destaque.acordeAtivoCifra,
    acordeAtivoNome: destaque.acordeAtivoNome,
    alternarReproducao,
    irParaTempo
  }
}
