// Utiliza o padrão GoF Facade (`ApiFacade` de `service/api.ts`) para centralizar chamadas à API.
import { ApiFacade } from '../service/api'

export interface ResultadoCancelamento {
  ok: boolean
  canceladoNoServidor: boolean
  mensagem: string
}

const CHAVE_CANCELADAS = '@Bluesman:faixasCanceladas'

function obterIdsCanceladosLocais(): Set<number> {
  try {
    const bruto = localStorage.getItem(CHAVE_CANCELADAS)
    if (!bruto) return new Set()
    const parsed = JSON.parse(bruto)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((id): id is number => typeof id === 'number'))
  } catch {
    return new Set()
  }
}

export function registrarFaixaCanceladaLocal(idFaixa: number): void {
  try {
    const ids = obterIdsCanceladosLocais()
    ids.add(idFaixa)
    localStorage.setItem(CHAVE_CANCELADAS, JSON.stringify(Array.from(ids)))
  } catch {
    // Ignora falhas de storage
  }
}

/**
 * Filtra faixas canceladas (por status ou registro local) para que não poluam
 * a listagem nem a contagem de músicas na tela inicial.
 */
export function filtrarFaixasAtivas<T extends { id_faixa: number; status?: string | null }>(
  faixas: T[]
): T[] {
  const idsCancelados = obterIdsCanceladosLocais()
  return faixas.filter(
    (faixa) => faixa.status !== 'cancelado' && !idsCancelados.has(faixa.id_faixa)
  )
}

/**
 * Solicita o cancelamento da transcrição e remove a faixa no backend (`DELETE /faixas/{id}`).
 * Trata 404, 405, 409 e falhas de rede de forma segura para não quebrar a interface.
 */
export async function cancelarFaixaTranscricao(
  idFaixa: number,
  signal?: AbortSignal
): Promise<ResultadoCancelamento> {
  registrarFaixaCanceladaLocal(idFaixa)

  let canceladoNoServidor = false

  try {
    await ApiFacade.cancelarFaixa(idFaixa, { signal })
    canceladoNoServidor = true
  } catch {
    // Endpoint opcional de cancelamento pode não existir; segue para remoção segura
  }

  try {
    await ApiFacade.excluirFaixa(idFaixa, { signal })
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
        canceladoNoServidor,
        mensagem: 'Transcrição cancelada.'
      }
    }

    const status = axiosErr.response?.status
    if (status === 404 || status === 405 || status === 409) {
      return {
        ok: true,
        canceladoNoServidor,
        mensagem: 'Transcrição cancelada.'
      }
    }

    return {
      ok: false,
      canceladoNoServidor,
      mensagem: 'Transcrição cancelada localmente.'
    }
  }
}

/**
 * Cancela e remove múltiplas faixas em lote de forma segura.
 */
export async function cancelarMultiplasTranscricoes(idsFaixas: number[]): Promise<void> {
  if (idsFaixas.length === 0) return
  await Promise.allSettled(idsFaixas.map((id) => cancelarFaixaTranscricao(id)))
}
