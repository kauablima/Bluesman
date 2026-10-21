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
// Representa um acorde identificado durante a análise musical
export interface AcordeItem {
  inicio: number
  fim: number
  acorde: string
  confiabilidade?: number | null
}

// Representa o retorno de GET /faixas/{id_faixa}/analise
export interface AnaliseMetadata {
  id_faixa: number
  instrumento: string
  tom: string | null
  bpm: number | null
  duracao_segundos: number | null
  acordes: AcordeItem[]
  status: string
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
 * Converte acordes em cifra e nome por extenso.
 * Aceita notações internacionais e portuguesas.
 */
export function formatarAcorde(valor: string): {
  cifra: string
  nome: string
} {
  const notasPt: Record<string, string> = {
    'DÓ': 'C', 'DO': 'C',
    'RÉ': 'D', 'RE': 'D',
    'MI': 'E',
    'FÁ': 'F', 'FA': 'F',
    'SOL': 'G',
    'LÁ': 'A', 'LA': 'A',
    'SI': 'B'
  }

  const texto = valor.trim()
    .replace(/\s+(minor|menor)$/i, 'm')
    .replace(/\s+(major|maior)$/i, '')

  const match = texto.match(
    /^(Dó|Do|Ré|Re|Mi|Fá|Fa|Sol|Lá|La|Si|[A-G])([#b]?)(m7|m|7)?$/i
  )

  if (!match) {
    return { cifra: texto, nome: 'Acorde não reconhecido' }
  }

  const raiz = match[1]
  const acidente = match[2] || ''
  const tipo = match[3]?.toLowerCase() || ''

  const nota = notasPt[raiz.toUpperCase()] || raiz.toUpperCase()
  const cifra = `${nota}${acidente}${tipo}`

  const solfejo =
    NOTAS_SOLFEJO[`${nota}${acidente}`.toUpperCase()] ||
    `${NOTAS_SOLFEJO[nota]}${acidente}`

  const nomeNota = solfejo
    .replace('#', ' sustenido')
    .replace(/b$/, ' bemol')

  const qualidade =
    tipo === 'm' ? 'menor' :
    tipo === '7' ? 'maior com sétima' :
    tipo === 'm7' ? 'menor com sétima' :
    'maior'

  return {
    cifra,
    nome: `${nomeNota} ${qualidade}`
  }
}

/**
 * Formata o tom musical para a tela de resultados.
 * Exemplos: "Am" → "Lá menor (Am)"
 *           "C major" → "Dó maior (C)"
 */
export function formatarTomResultado(tom?: string | null): string {
  if (!tom) return 'Não identificado'

  const { cifra, nome } = formatarAcorde(tom)

  if (nome === 'Acorde não reconhecido') {
    return formatarTom(tom)
  }

  return `${nome} (${cifra})`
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

/**
 * Formata o tempo dos acordes com precisão de centésimos.
 * Exemplo: 1.25 segundos -> 00:01,25
 */
export function formatarTempoAcorde(segundos: number): string {
  if (!Number.isFinite(segundos) || segundos < 0) return '--:--'

  const centesimosTotais = Math.round(segundos * 100)
  const minutos = Math.floor(centesimosTotais / 6000)
  const segundosRestantes = Math.floor((centesimosTotais % 6000) / 100)
  const centesimos = centesimosTotais % 100

  return `${String(minutos).padStart(2, '0')}:${String(segundosRestantes).padStart(2, '0')},${String(centesimos).padStart(2, '0')}`
}
