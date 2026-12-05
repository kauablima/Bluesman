import type { AcordeItem, AnaliseMetadata } from './audioMetadata'

/**
 * Representa um acorde posicionado dentro de um compasso.
 */
export interface AcordeCompasso {
  cifra: string
  inicio: number
  fim: number
  confiabilidade?: number | null
}

/**
 * Representa um compasso musical com intervalo em segundos e lista de acordes.
 * Estrutura compatível com o contrato previsto para o endpoint de compassos (Card #39)
 * e preparada para sincronização com player de áudio (Card #45).
 */
export interface CompassoItem {
  numero: number
  inicio: number
  fim: number
  acordes: AcordeCompasso[]
}

/**
 * Contrato flexível para itens de compasso vindos da API (Card #39),
 * aceitando variações comuns de nomenclatura no campo de acorde.
 */
export interface AcordeCompassoApi {
  cifra?: string
  acorde?: string
  inicio: number
  fim: number
  confiabilidade?: number | null
}

export interface CompassoApiItem {
  numero: number
  inicio: number
  fim: number
  acordes: AcordeCompassoApi[]
}

/**
 * Extensão não invasiva de AnaliseMetadata para suportar o campo opcional `compassos`
 * sem alterar o arquivo compartilhado `audioMetadata.ts`.
 */
export interface AnaliseComCompassos extends AnaliseMetadata {
  compassos?: CompassoApiItem[] | null
}

export type OrigemCompassos = 'api' | 'calculado' | 'mock'

export interface ResultadoAdaptacaoCompassos {
  compassos: CompassoItem[]
  origem: OrigemCompassos
}

export interface CifraTraduzida {
  cifra: string
  nomeExtenso: string
  reconhecido: boolean
}

const NOTAS_PARA_PORTUGUES: Record<string, string> = {
  C: 'Dó',
  D: 'Ré',
  E: 'Mi',
  F: 'Fá',
  G: 'Sol',
  A: 'Lá',
  B: 'Si'
}

const NOTAS_PORTUGUES_PARA_CIFRA: Record<string, string> = {
  DÓ: 'C',
  DO: 'C',
  RÉ: 'D',
  RE: 'D',
  MI: 'E',
  FÁ: 'F',
  FA: 'F',
  SOL: 'G',
  LÁ: 'A',
  LA: 'A',
  SI: 'B'
}

const QUALIDADES_ACORDE: Record<string, string> = {
  '': '',
  maj: '',
  M: '',
  m: 'menor',
  min: 'menor',
  '7': 'com sétima',
  m7: 'menor com sétima',
  min7: 'menor com sétima',
  M7: 'com sétima maior',
  maj7: 'com sétima maior',
  '7M': 'com sétima maior',
  mM7: 'menor com sétima maior',
  'm(maj7)': 'menor com sétima maior',
  '6': 'com sexta',
  m6: 'menor com sexta',
  '9': 'com nona',
  m9: 'menor com nona',
  maj9: 'com sétima maior e nona',
  M9: 'com sétima maior e nona',
  add9: 'com nona adicionada',
  madd9: 'menor com nona adicionada',
  sus2: 'suspenso (2ª)',
  sus4: 'suspenso (4ª)',
  sus: 'suspenso (4ª)',
  '7sus4': 'com sétima e quarta suspensa',
  dim: 'diminuto',
  '°': 'diminuto',
  dim7: 'diminuto com sétima',
  '°7': 'diminuto com sétima',
  m7b5: 'meio-diminuto',
  ø: 'meio-diminuto',
  aug: 'aumentado',
  '+': 'aumentado',
  '5': 'com quinta (power chord)'
}

/**
 * Dicionário direto para as cifras mais recorrentes no repertório do Bluesman.
 * Acordes maiores simples exibem apenas o nome da nota (ex.: D -> Ré).
 */
export const DICIONARIO_CIFRAS_PT: Record<string, string> = {
  C: 'Dó',
  D: 'Ré',
  E: 'Mi',
  F: 'Fá',
  G: 'Sol',
  A: 'Lá',
  B: 'Si',
  Cm: 'Dó menor',
  Dm: 'Ré menor',
  Em: 'Mi menor',
  Fm: 'Fá menor',
  Gm: 'Sol menor',
  Am: 'Lá menor',
  Bm: 'Si menor',
  C7: 'Dó com sétima',
  D7: 'Ré com sétima',
  E7: 'Mi com sétima',
  F7: 'Fá com sétima',
  G7: 'Sol com sétima',
  A7: 'Lá com sétima',
  B7: 'Si com sétima',
  CM7: 'Dó com sétima maior',
  DM7: 'Ré com sétima maior',
  EM7: 'Mi com sétima maior',
  FM7: 'Fá com sétima maior',
  GM7: 'Sol com sétima maior',
  AM7: 'Lá com sétima maior',
  BM7: 'Si com sétima maior',
  Cm7: 'Dó menor com sétima',
  Dm7: 'Ré menor com sétima',
  Em7: 'Mi menor com sétima',
  Fm7: 'Fá menor com sétima',
  Gm7: 'Sol menor com sétima',
  Am7: 'Lá menor com sétima',
  Bm7: 'Si menor com sétima'
}

function normalizarCifraBruta(valor: string): string {
  return valor
    .trim()
    .replace(/:/g, '')
    .replace(/\s+(minor|menor)$/i, 'm')
    .replace(/\s+(major|maior)$/i, '')
    .replace(/maj7/g, 'M7')
    .replace(/min7/g, 'm7')
    .replace(/min(?![a-z])/g, 'm')
    .replace(/maj(?![0-9a-z])/g, '')
}

function traduzirNotaComAcidente(nota: string, acidente: string): string {
  const notaBase = NOTAS_PARA_PORTUGUES[nota.toUpperCase()] ?? nota
  if (acidente === '#') return `${notaBase} sustenido`
  if (acidente === 'b') return `${notaBase} bemol`
  return notaBase
}

/**
 * Traduz uma cifra musical para o nome por extenso em português,
 * com suporte a acordes com baixo invertido (ex.: C/G) e fallback seguro.
 */
export function traduzirCifraParaPortugues(valor: string): CifraTraduzida {
  const textoLimpo = valor.trim()
  if (!textoLimpo) {
    return {
      cifra: '—',
      nomeExtenso: 'Sem acorde',
      reconhecido: false
    }
  }

  const normalizada = normalizarCifraBruta(textoLimpo)

  if (DICIONARIO_CIFRAS_PT[normalizada]) {
    return {
      cifra: normalizada,
      nomeExtenso: DICIONARIO_CIFRAS_PT[normalizada],
      reconhecido: true
    }
  }

  // Separa eventual baixo invertido (ex.: C/E, Am/G)
  const [partePrincipal, parteBaixo] = normalizada.split('/')

  const matchPrincipal = partePrincipal.match(
    /^(Dó|Do|Ré|Re|Mi|Fá|Fa|Sol|Lá|La|Si|[A-G])([#b]?)(.*)$/i
  )

  if (!matchPrincipal) {
    return {
      cifra: normalizada,
      nomeExtenso: `Acorde ${normalizada}`,
      reconhecido: false
    }
  }

  const raizBruta = matchPrincipal[1]
  const acidente = matchPrincipal[2] || ''
  const sufixoBruto = (matchPrincipal[3] || '').trim()

  const raizCifra =
    NOTAS_PORTUGUES_PARA_CIFRA[raizBruta.toUpperCase()] ?? raizBruta.toUpperCase()
  const cifraFormatada = parteBaixo
    ? `${raizCifra}${acidente}${sufixoBruto}/${parteBaixo}`
    : `${raizCifra}${acidente}${sufixoBruto}`

  const nomeNota = traduzirNotaComAcidente(raizCifra, acidente)
  const qualidade =
    sufixoBruto in QUALIDADES_ACORDE
      ? QUALIDADES_ACORDE[sufixoBruto]
      : QUALIDADES_ACORDE[sufixoBruto.toLowerCase()]

  if (qualidade === undefined) {
    return {
      cifra: cifraFormatada,
      nomeExtenso: `${nomeNota} (${sufixoBruto})`,
      reconhecido: false
    }
  }

  let nomeExtenso = qualidade ? `${nomeNota} ${qualidade}` : nomeNota

  if (parteBaixo) {
    const matchBaixo = parteBaixo.match(
      /^(Dó|Do|Ré|Re|Mi|Fá|Fa|Sol|Lá|La|Si|[A-G])([#b]?)$/i
    )
    if (matchBaixo) {
      const notaBaixoCifra =
        NOTAS_PORTUGUES_PARA_CIFRA[matchBaixo[1].toUpperCase()] ?? matchBaixo[1].toUpperCase()
      const nomeBaixo = traduzirNotaComAcidente(notaBaixoCifra, matchBaixo[2] || '')
      nomeExtenso = `${nomeExtenso} com baixo em ${nomeBaixo}`
    }
  }

  return {
    cifra: cifraFormatada,
    nomeExtenso,
    reconhecido: true
  }
}

/**
 * Formata segundos em mm:ss para exibição compacta nos compassos.
 */
export function formatarTempoCompasso(segundos: number): string {
  if (!Number.isFinite(segundos) || segundos < 0) return '00:00'
  const totalSegundos = Math.floor(segundos)
  const minutos = Math.floor(totalSegundos / 60)
  const restoSegundos = totalSegundos % 60
  return `${String(minutos).padStart(2, '0')}:${String(restoSegundos).padStart(2, '0')}`
}

/**
 * Dados mockados realistas de compassos (4/4 a 120 BPM -> 2s por compasso),
 * usados como fallback enquanto o endpoint de grade de compassos (Card #39)
 * não retorna o array `compassos` ou quando não há acordes disponíveis.
 */
export const COMPASSOS_MOCK_PADRAO: CompassoItem[] = [
  { numero: 1, inicio: 0, fim: 2, acordes: [{ cifra: 'Am', inicio: 0, fim: 2 }] },
  { numero: 2, inicio: 2, fim: 4, acordes: [{ cifra: 'FM7', inicio: 2, fim: 4 }] },
  { numero: 3, inicio: 4, fim: 6, acordes: [{ cifra: 'C', inicio: 4, fim: 6 }] },
  { numero: 4, inicio: 6, fim: 8, acordes: [{ cifra: 'G7', inicio: 6, fim: 8 }] },
  { numero: 5, inicio: 8, fim: 10, acordes: [{ cifra: 'Am', inicio: 8, fim: 10 }] },
  { numero: 6, inicio: 10, fim: 12, acordes: [{ cifra: 'Dm7', inicio: 10, fim: 12 }] },
  {
    numero: 7,
    inicio: 12,
    fim: 14,
    acordes: [
      { cifra: 'Em7', inicio: 12, fim: 13 },
      { cifra: 'G', inicio: 13, fim: 14 }
    ]
  },
  { numero: 8, inicio: 14, fim: 16, acordes: [{ cifra: 'Am', inicio: 14, fim: 16 }] },
  { numero: 9, inicio: 16, fim: 18, acordes: [{ cifra: 'F', inicio: 16, fim: 18 }] },
  { numero: 10, inicio: 18, fim: 20, acordes: [{ cifra: 'C', inicio: 18, fim: 20 }] },
  { numero: 11, inicio: 20, fim: 22, acordes: [{ cifra: 'Dm7', inicio: 20, fim: 22 }] },
  { numero: 12, inicio: 22, fim: 24, acordes: [{ cifra: 'E7', inicio: 22, fim: 24 }] }
]

/**
 * Agrupa uma lista plana de acordes em compassos 4/4 com base no BPM da análise.
 */
function agruparAcordesEmCompassos(
  acordes: AcordeItem[],
  bpm?: number | null,
  duracaoSegundos?: number | null
): CompassoItem[] {
  const bpmEfetivo = bpm && bpm > 0 ? bpm : 120
  const duracaoCompasso = (60 / bpmEfetivo) * 4

  const ultimoFimAcorde = acordes.reduce((maior, item) => Math.max(maior, item.fim), 0)
  const duracaoTotal = Math.max(duracaoSegundos ?? 0, ultimoFimAcorde, duracaoCompasso)
  const totalCompassos = Math.max(1, Math.ceil(duracaoTotal / duracaoCompasso))

  const compassos: CompassoItem[] = []

  for (let i = 0; i < totalCompassos; i++) {
    const inicioCompasso = Number((i * duracaoCompasso).toFixed(2))
    const fimCompasso = Number(((i + 1) * duracaoCompasso).toFixed(2))

    const acordesNoCompasso: AcordeCompasso[] = []

    for (const item of acordes) {
      const sobrepoe = item.inicio < fimCompasso && item.fim > inicioCompasso
      if (!sobrepoe) continue

      const { cifra } = traduzirCifraParaPortugues(item.acorde)
      const ultimoAdicionado = acordesNoCompasso[acordesNoCompasso.length - 1]

      // Evita duplicar a mesma cifra consecutivamente dentro do mesmo compasso
      if (ultimoAdicionado && ultimoAdicionado.cifra === cifra) {
        ultimoAdicionado.fim = Math.max(ultimoAdicionado.fim, Math.min(item.fim, fimCompasso))
        continue
      }

      acordesNoCompasso.push({
        cifra,
        inicio: Number(Math.max(item.inicio, inicioCompasso).toFixed(2)),
        fim: Number(Math.min(item.fim, fimCompasso).toFixed(2)),
        confiabilidade: item.confiabilidade ?? null
      })
    }

    if (acordesNoCompasso.length > 0) {
      compassos.push({
        numero: i + 1,
        inicio: inicioCompasso,
        fim: fimCompasso,
        acordes: acordesNoCompasso
      })
    }
  }

  return compassos
}

/**
 * Adaptador principal da camada de dados de compassos (RF13).
 *
 * Prioridade:
 * 1. Usa `analise.compassos` quando já enviado pela API (Card #39).
 * 2. Caso a API ainda não envie `compassos`, agrupa `analise.acordes` em compassos usando o BPM.
 * 3. Caso não haja compassos nem acordes disponíveis, retorna `COMPASSOS_MOCK_PADRAO`
 *    para garantir visualização imediata da tela.
 */
export function obterCompassosAnalise(
  analise: AnaliseComCompassos
): ResultadoAdaptacaoCompassos {
  if (Array.isArray(analise.compassos) && analise.compassos.length > 0) {
    const normalizados: CompassoItem[] = analise.compassos.map((compasso, index) => ({
      numero: compasso.numero ?? index + 1,
      inicio: compasso.inicio,
      fim: compasso.fim,
      acordes: (compasso.acordes ?? []).map((acorde) => ({
        cifra: acorde.cifra ?? acorde.acorde ?? '—',
        inicio: acorde.inicio,
        fim: acorde.fim,
        confiabilidade: acorde.confiabilidade ?? null
      }))
    }))

    return {
      compassos: normalizados,
      origem: 'api'
    }
  }

  if (Array.isArray(analise.acordes) && analise.acordes.length > 0) {
    const calculados = agruparAcordesEmCompassos(
      analise.acordes,
      analise.bpm,
      analise.duracao_segundos
    )

    if (calculados.length > 0) {
      return {
        compassos: calculados,
        origem: 'calculado'
      }
    }
  }

  return {
    compassos: COMPASSOS_MOCK_PADRAO,
    origem: 'mock'
  }
}

/**
 * Verifica se um compasso está ativo para um determinado instante de reprodução (Card #45).
 */
export function isCompassoAtivoNoTempo(
  compasso: CompassoItem,
  tempoAtualSegundos?: number | null
): boolean {
  if (tempoAtualSegundos == null || !Number.isFinite(tempoAtualSegundos)) return false
  return tempoAtualSegundos >= compasso.inicio && tempoAtualSegundos < compasso.fim
}

/**
 * Verifica se um acorde está ativo para um determinado instante de reprodução (Card #45).
 */
export function isAcordeAtivoNoTempo(
  acorde: AcordeCompasso,
  tempoAtualSegundos?: number | null
): boolean {
  if (tempoAtualSegundos == null || !Number.isFinite(tempoAtualSegundos)) return false
  return tempoAtualSegundos >= acorde.inicio && tempoAtualSegundos < acorde.fim
}

export interface AcordeUnicoItem {
  cifra: string
  nomeExtenso: string
}

/**
 * Extrai a lista de acordes únicos na ordem exata de primeira aparição nos compassos,
 * eliminando repetições para exibição na barra superior fixa (estilo Cifra Club).
 */
export function extrairAcordesUnicos(compassos: CompassoItem[]): AcordeUnicoItem[] {
  const vistos = new Set<string>()
  const unicos: AcordeUnicoItem[] = []

  for (const compasso of compassos) {
    for (const acorde of compasso.acordes) {
      const { cifra, nomeExtenso } = traduzirCifraParaPortugues(acorde.cifra)
      if (!cifra || cifra === '—' || vistos.has(cifra)) continue
      vistos.add(cifra)
      unicos.push({ cifra, nomeExtenso })
    }
  }

  return unicos
}
