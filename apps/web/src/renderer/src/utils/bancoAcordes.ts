export interface Pestana {
  fret: number
  fromString: number
  toString: number
}

export interface FormatoAcorde {
  frets: [number, number, number, number, number, number]
  fingers: [number, number, number, number, number, number]
  barres?: Pestana[]
  baseFret?: number
}

export const BANCO_ACORDES: Record<string, FormatoAcorde> = {
  C: { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  'C#': {
    baseFret: 4,
    frets: [-1, 4, 6, 6, 6, 4],
    fingers: [0, 1, 2, 3, 4, 1],
    barres: [{ fret: 4, fromString: 5, toString: 1 }]
  },
  D: { frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  'D#': {
    baseFret: 6,
    frets: [-1, 6, 8, 8, 8, 6],
    fingers: [0, 1, 2, 3, 4, 1],
    barres: [{ fret: 6, fromString: 5, toString: 1 }]
  },
  E: { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  F: {
    frets: [1, 3, 3, 2, 1, 1],
    fingers: [1, 3, 4, 2, 1, 1],
    barres: [{ fret: 1, fromString: 6, toString: 1 }]
  },
  'F#': {
    frets: [2, 4, 4, 3, 2, 2],
    fingers: [1, 3, 4, 2, 1, 1],
    barres: [{ fret: 2, fromString: 6, toString: 1 }]
  },
  G: { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  'G#': {
    baseFret: 4,
    frets: [4, 6, 6, 5, 4, 4],
    fingers: [1, 3, 4, 2, 1, 1],
    barres: [{ fret: 4, fromString: 6, toString: 1 }]
  },
  A: { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  'A#': {
    frets: [-1, 1, 3, 3, 3, 1],
    fingers: [0, 1, 2, 3, 4, 1],
    barres: [{ fret: 1, fromString: 5, toString: 1 }]
  },
  B: {
    frets: [-1, 2, 4, 4, 4, 2],
    fingers: [0, 1, 2, 3, 4, 1],
    barres: [{ fret: 2, fromString: 5, toString: 1 }]
  },

  Cm: {
    frets: [-1, 3, 5, 5, 4, 3],
    fingers: [0, 1, 3, 4, 2, 1],
    barres: [{ fret: 3, fromString: 5, toString: 1 }]
  },
  'C#m': {
    baseFret: 4,
    frets: [-1, 4, 6, 6, 5, 4],
    fingers: [0, 1, 3, 4, 2, 1],
    barres: [{ fret: 4, fromString: 5, toString: 1 }]
  },
  Dm: { frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
  'D#m': {
    baseFret: 6,
    frets: [-1, 6, 8, 8, 7, 6],
    fingers: [0, 1, 3, 4, 2, 1],
    barres: [{ fret: 6, fromString: 5, toString: 1 }]
  },
  Em: { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  Fm: {
    frets: [1, 3, 3, 1, 1, 1],
    fingers: [1, 3, 4, 1, 1, 1],
    barres: [{ fret: 1, fromString: 6, toString: 1 }]
  },
  'F#m': {
    frets: [2, 4, 4, 2, 2, 2],
    fingers: [1, 3, 4, 1, 1, 1],
    barres: [{ fret: 2, fromString: 6, toString: 1 }]
  },
  Gm: {
    frets: [3, 5, 5, 3, 3, 3],
    fingers: [1, 3, 4, 1, 1, 1],
    barres: [{ fret: 3, fromString: 6, toString: 1 }]
  },
  'G#m': {
    baseFret: 4,
    frets: [4, 6, 6, 4, 4, 4],
    fingers: [1, 3, 4, 1, 1, 1],
    barres: [{ fret: 4, fromString: 6, toString: 1 }]
  },
  Am: { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  'A#m': {
    frets: [-1, 1, 3, 3, 2, 1],
    fingers: [0, 1, 3, 4, 2, 1],
    barres: [{ fret: 1, fromString: 5, toString: 1 }]
  },
  Bm: {
    frets: [-1, 2, 4, 4, 3, 2],
    fingers: [0, 1, 3, 4, 2, 1],
    barres: [{ fret: 2, fromString: 5, toString: 1 }]
  },

  C7: { frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0] },
  'C#7': {
    baseFret: 4,
    frets: [-1, 4, 6, 4, 6, 4],
    fingers: [0, 1, 3, 1, 4, 1],
    barres: [{ fret: 4, fromString: 5, toString: 1 }]
  },
  D7: { frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] },
  'D#7': {
    baseFret: 6,
    frets: [-1, 6, 8, 6, 8, 6],
    fingers: [0, 1, 3, 1, 4, 1],
    barres: [{ fret: 6, fromString: 5, toString: 1 }]
  },
  E7: { frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
  F7: {
    frets: [1, 3, 1, 2, 1, 1],
    fingers: [1, 3, 1, 2, 1, 1],
    barres: [{ fret: 1, fromString: 6, toString: 1 }]
  },
  'F#7': {
    frets: [2, 4, 2, 3, 2, 2],
    fingers: [1, 3, 1, 2, 1, 1],
    barres: [{ fret: 2, fromString: 6, toString: 1 }]
  },
  G7: { frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] },
  'G#7': {
    baseFret: 4,
    frets: [4, 6, 4, 5, 4, 4],
    fingers: [1, 3, 1, 2, 1, 1],
    barres: [{ fret: 4, fromString: 6, toString: 1 }]
  },
  A7: { frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0] },
  'A#7': {
    frets: [-1, 1, 3, 1, 3, 1],
    fingers: [0, 1, 3, 1, 4, 1],
    barres: [{ fret: 1, fromString: 5, toString: 1 }]
  },
  B7: { frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4] },

  CM7: { frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0] },
  'C#M7': {
    baseFret: 4,
    frets: [-1, 4, 6, 5, 6, 4],
    fingers: [0, 1, 3, 2, 4, 1],
    barres: [{ fret: 4, fromString: 5, toString: 1 }]
  },
  DM7: {
    frets: [-1, -1, 0, 2, 2, 2],
    fingers: [0, 0, 0, 1, 1, 1],
    barres: [{ fret: 2, fromString: 3, toString: 1 }]
  },
  'D#M7': {
    baseFret: 6,
    frets: [-1, 6, 8, 7, 8, 6],
    fingers: [0, 1, 3, 2, 4, 1],
    barres: [{ fret: 6, fromString: 5, toString: 1 }]
  },
  EM7: { frets: [0, 2, 1, 1, 0, 0], fingers: [0, 3, 1, 2, 0, 0] },
  FM7: { frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0] },
  'F#M7': { frets: [2, -1, 3, 3, 2, -1], fingers: [1, 0, 3, 4, 2, 0] },
  GM7: { frets: [3, 2, 0, 0, 0, 2], fingers: [3, 2, 0, 0, 0, 1] },
  'G#M7': { baseFret: 4, frets: [4, -1, 5, 5, 4, -1], fingers: [1, 0, 3, 4, 2, 0] },
  AM7: { frets: [-1, 0, 2, 1, 2, 0], fingers: [0, 0, 2, 1, 3, 0] },
  'A#M7': {
    frets: [-1, 1, 3, 2, 3, 1],
    fingers: [0, 1, 3, 2, 4, 1],
    barres: [{ fret: 1, fromString: 5, toString: 1 }]
  },
  BM7: {
    frets: [-1, 2, 4, 3, 4, 2],
    fingers: [0, 1, 3, 2, 4, 1],
    barres: [{ fret: 2, fromString: 5, toString: 1 }]
  },

  Cm7: {
    frets: [-1, 3, 5, 3, 4, 3],
    fingers: [0, 1, 3, 1, 2, 1],
    barres: [{ fret: 3, fromString: 5, toString: 1 }]
  },
  'C#m7': {
    baseFret: 4,
    frets: [-1, 4, 6, 4, 5, 4],
    fingers: [0, 1, 3, 1, 2, 1],
    barres: [{ fret: 4, fromString: 5, toString: 1 }]
  },
  Dm7: {
    frets: [-1, -1, 0, 2, 1, 1],
    fingers: [0, 0, 0, 2, 1, 1],
    barres: [{ fret: 1, fromString: 2, toString: 1 }]
  },
  'D#m7': {
    baseFret: 6,
    frets: [-1, 6, 8, 6, 7, 6],
    fingers: [0, 1, 3, 1, 2, 1],
    barres: [{ fret: 6, fromString: 5, toString: 1 }]
  },
  Em7: { frets: [0, 2, 2, 0, 3, 0], fingers: [0, 1, 2, 0, 3, 0] },
  Fm7: {
    frets: [1, 3, 1, 1, 1, 1],
    fingers: [1, 3, 1, 1, 1, 1],
    barres: [{ fret: 1, fromString: 6, toString: 1 }]
  },
  'F#m7': {
    frets: [2, 4, 2, 2, 2, 2],
    fingers: [1, 3, 1, 1, 1, 1],
    barres: [{ fret: 2, fromString: 6, toString: 1 }]
  },
  Gm7: {
    frets: [3, 5, 3, 3, 3, 3],
    fingers: [1, 3, 1, 1, 1, 1],
    barres: [{ fret: 3, fromString: 6, toString: 1 }]
  },
  'G#m7': {
    baseFret: 4,
    frets: [4, 6, 4, 4, 4, 4],
    fingers: [1, 3, 1, 1, 1, 1],
    barres: [{ fret: 4, fromString: 6, toString: 1 }]
  },
  Am7: { frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0] },
  'A#m7': {
    frets: [-1, 1, 3, 1, 2, 1],
    fingers: [0, 1, 3, 1, 2, 1],
    barres: [{ fret: 1, fromString: 5, toString: 1 }]
  },
  Bm7: {
    frets: [-1, 2, 4, 2, 3, 2],
    fingers: [0, 1, 3, 1, 2, 1],
    barres: [{ fret: 2, fromString: 5, toString: 1 }]
  }
}

const ENARMONIA: Record<string, string> = {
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

const QUALIDADES: Record<string, string> = {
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

export function normalizarNomeAcorde(acorde: string): string {
  const limpo = acorde?.trim()
  if (!limpo) return ''

  const match = limpo.match(/^([A-Ga-g])([#b]?)\s*:?\s*(.*)$/)
  if (!match) return limpo

  const raizBruta = `${match[1].toUpperCase()}${match[2]}`
  const tonica = ENARMONIA[raizBruta] ?? raizBruta
  const sufixoBruto = match[3].trim()
  const qualidade = sufixoBruto in QUALIDADES ? QUALIDADES[sufixoBruto] : sufixoBruto

  return `${tonica}${qualidade}`
}

export function obterDadosAcorde(nomeAcorde: string): FormatoAcorde | null {
  const chave = normalizarNomeAcorde(nomeAcorde)
  return BANCO_ACORDES[chave] ?? null
}

