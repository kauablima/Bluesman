/**
 * Utilitários para formatação e exibição dos metadados musicais (RF10).
 */

export interface FaixaMetadata {
  id_faixa: number
  nome_arquivo: string
  instrumento: string
  formato: string
  status: string
  tom?: string | null
  bpm?: number | null
  duracao_segundos?: number | null
  acordes?: string | null
  criado_em: string
}

/**
 * Mapeamento das notas anglo-saxônicas (cifras) e variações
 * para notação musical em português (Dó, Ré, Mi...).
 */
const NOTAS_SOLFEJO: Record<string, string> = {
  // Sustenidos e Bemóis
  'C#': 'Dó#',
  'DB': 'Réb',
  'D#': 'Ré#',
  'EB': 'Mib',
  'F#': 'Fá#',
  'GB': 'Solb',
  'G#': 'Sol#',
  'AB': 'Láb',
  'A#': 'Lá#',
  'BB': 'Sib',
  // Notas naturais
  'C': 'Dó',
  'D': 'Ré',
  'E': 'Mi',
  'F': 'Fá',
  'G': 'Sol',
  'A': 'Lá',
  'B': 'Si',
  // Variações caso já venha em português
  'DO#': 'Dó#',
  'DÓ#': 'Dó#',
  'RE#': 'Ré#',
  'RÉ#': 'Ré#',
  'FA#': 'Fá#',
  'FÁ#': 'Fá#',
  'SOL#': 'Sol#',
  'LA#': 'Lá#',
  'LÁ#': 'Lá#',
  'DO': 'Dó',
  'DÓ': 'Dó',
  'RE': 'Ré',
  'RÉ': 'Ré',
  'MI': 'Mi',
  'FA': 'Fá',
  'FÁ': 'Fá',
  'SOL': 'Sol',
  'LA': 'Lá',
  'LÁ': 'Lá',
  'SI': 'Si'
}

/**
 * Converte a notação de tom (ex: "C major", "A minor", "F# minor")
 * para a notação com Dó, Ré, Mi (ex: "Dó Maior", "Lá Menor", "Fá# Menor").
 */
export function formatarTom(tom?: string | null): string {
  if (!tom) return 'Não identificado'

  const partes = tom.trim().split(/\s+/)
  const notaOriginal = partes[0] ? partes[0].toUpperCase() : ''
  const modoOriginal = partes[1] ? partes[1].toLowerCase() : ''

  // Traduz a nota (C -> Dó, A -> Lá, F# -> Fá#, etc.)
  const notaTraduzida = NOTAS_SOLFEJO[notaOriginal] || partes[0]

  // Traduz o modo (major/maior -> Maior, minor/menor -> Menor)
  let modoTraduzido = ''
  if (modoOriginal === 'major' || modoOriginal === 'maior') {
    modoTraduzido = 'Maior'
  } else if (modoOriginal === 'minor' || modoOriginal === 'menor') {
    modoTraduzido = 'Menor'
  } else if (modoOriginal) {
    modoTraduzido = modoOriginal.charAt(0).toUpperCase() + modoOriginal.slice(1)
  }

  return modoTraduzido ? `${notaTraduzida} ${modoTraduzido}` : notaTraduzida
}

/**
 * Formata o BPM arredondando para inteiro com unidade.
 */
export function formatarBpm(bpm?: number | null): string {
  if (bpm == null || bpm <= 0) return '--'
  return `${Math.round(bpm)} BPM`
}

/**
 * Converte segundos para o formato mm:ss.
 */
export function formatarDuracao(segundos?: number | null): string {
  if (segundos == null || segundos <= 0) return '--:--'
  const minutos = Math.floor(segundos / 60)
  const segRestantes = Math.floor(segundos % 60)
  return `${minutos.toString().padStart(2, '0')}:${segRestantes.toString().padStart(2, '0')}`
}
