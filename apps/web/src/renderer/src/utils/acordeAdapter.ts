/**
 * Padrão GoF Adapter (`ProvedorAcorde` + `AcordeAdapter`).
 *
 * Adapta o banco bruto `BANCO_ACORDES` (`utils/bancoAcordes.ts`) para a interface
 * esperada pelo componente cliente `AcordeDiagrama` (`components/acordeDiagrama.tsx`).
 */
import { BANCO_ACORDES, FormatoAcorde } from './bancoAcordes'

export type { FormatoAcorde }

export interface ProvedorAcorde {
  obterDados(nomeAcorde: string): FormatoAcorde | null
}

export class AcordeAdapter implements ProvedorAcorde {
  private readonly ENARMONIA: Record<string, string> = {
    Db: 'C#',
    Eb: 'D#',
    Fb: 'E',
    Gb: 'F#',
    Ab: 'G#',
    Bb: 'A#',
    Cb: 'B',
    'E#': 'F',
    'B#': 'C'
  }

  private readonly QUALIDADES: Record<string, string> = {
    '': '',
    M: '',
    maj: '',
    MAJ: '',
    major: '',
    maior: '',
    m: 'm',
    min: 'm',
    MIN: 'm',
    minor: 'm',
    menor: 'm',
    '7': '7',
    dom7: '7',
    '7M': 'M7',
    M7: 'M7',
    maj7: 'M7',
    MAJ7: 'M7',
    Maj7: 'M7',
    m7: 'm7',
    min7: 'm7',
    MIN7: 'm7',
    minor7: 'm7'
  }

  private readonly banco: Record<string, FormatoAcorde>

  constructor(banco: Record<string, FormatoAcorde> = BANCO_ACORDES) {
    this.banco = banco
  }

  private normalizar(acorde: string): string {
    const limpo = acorde?.trim()
    if (!limpo) return ''

    const match = limpo.match(/^([A-Ga-g])([#b]?)\s*:?\s*(.*)$/)
    if (!match) return limpo

    const raizBruta = `${match[1].toUpperCase()}${match[2]}`
    const tonica = this.ENARMONIA[raizBruta] ?? raizBruta
    const sufixoBruto = match[3].trim()
    const qualidade = sufixoBruto in this.QUALIDADES ? this.QUALIDADES[sufixoBruto] : sufixoBruto

    return `${tonica}${qualidade}`
  }

  public obterDados(nomeAcorde: string): FormatoAcorde | null {
    const chave = this.normalizar(nomeAcorde)
    return this.banco[chave] ?? null
  }
}
