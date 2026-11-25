import { api } from '../service/api'

export interface ResultadoCancelamento {
  ok: boolean
  canceladoNoServidor: boolean
  mensagem: string
}

/**
 * Solicita o cancelamento da transcrição/processamento de uma faixa no backend.
 * Trata 404, 405, 409 e falhas de rede de forma segura para não travar a interface
 * caso o endpoint ainda não esteja disponível ou a faixa já tenha finalizado.
 */
export async function cancelarFaixaTranscricao(
  idFaixa: number,
  signal?: AbortSignal
): Promise<ResultadoCancelamento> {
  try {
    await api.post(`/faixas/${idFaixa}/cancelar`, undefined, { signal })
    return {
      ok: true,
      canceladoNoServidor: true,
      mensagem: 'Transcrição cancelada.'
    }
  } catch (error) {
    const axiosErr = error as {
      name?: string
      code?: string
      response?: { status?: number }
    }

    if (axiosErr.name === 'CanceledError' || axiosErr.code === 'ERR_CANCELED') {
      return {
        ok: true,
        canceladoNoServidor: false,
        mensagem: 'Transcrição cancelada.'
      }
    }

    const status = axiosErr.response?.status

    // 404/405: endpoint ainda não exposto ou faixa já removida
    // 409: faixa já concluída/cancelada anteriormente
    if (status === 404 || status === 405 || status === 409) {
      return {
        ok: true,
        canceladoNoServidor: false,
        mensagem:
          status === 409
            ? 'O processamento desta faixa já havia sido encerrado.'
            : 'Processamento interrompido.'
      }
    }

    return {
      ok: false,
      canceladoNoServidor: false,
      mensagem: 'Processamento interrompido localmente.'
    }
  }
}

/**
 * Cancela múltiplas faixas em lote de forma segura, sem interromper em caso de erro individual.
 */
export async function cancelarMultiplasTranscricoes(idsFaixas: number[]): Promise<void> {
  if (idsFaixas.length === 0) return
  await Promise.allSettled(idsFaixas.map((id) => cancelarFaixaTranscricao(id)))
}
