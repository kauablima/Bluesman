export interface Pestana {
  fret: number
  fromString: number // 6 (Mi grave - esquerda) a 1 (Mi aguda - direita)
  toString: number
}

export interface FormatoAcorde {
  frets: [number, number, number, number, number, number] // -1 = X, 0 = O, 1..5 = casa
  fingers: [number, number, number, number, number, number] // 0 = sem dedo, 1..4 = dedos
  barres?: Pestana[]
}

export const BANCO_ACORDES: Record<string, FormatoAcorde> = {
  // Maiores (7)
  C: { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  D: { frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  E: { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  F: {
    frets: [1, 3, 3, 2, 1, 1],
    fingers: [1, 3, 4, 2, 1, 1],
    barres: [{ fret: 1, fromString: 6, toString: 1 }]
  },
  G: { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  A: { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  B: {
    frets: [-1, 2, 4, 4, 4, 2],
    fingers: [0, 1, 2, 3, 4, 1],
    barres: [{ fret: 2, fromString: 5, toString: 1 }]
  },

  // Menores (7)
  Cm: {
    frets: [-1, 3, 5, 5, 4, 3],
    fingers: [0, 1, 3, 4, 2, 1],
    barres: [{ fret: 3, fromString: 5, toString: 1 }]
  },
  Dm: { frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
  Em: { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  Fm: {
    frets: [1, 3, 3, 1, 1, 1],
    fingers: [1, 3, 4, 1, 1, 1],
    barres: [{ fret: 1, fromString: 6, toString: 1 }]
  },
  Gm: {
    frets: [3, 5, 5, 3, 3, 3],
    fingers: [1, 3, 4, 1, 1, 1],
    barres: [{ fret: 3, fromString: 6, toString: 1 }]
  },
  Am: { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  Bm: {
    frets: [-1, 2, 4, 4, 3, 2],
    fingers: [0, 1, 3, 4, 2, 1],
    barres: [{ fret: 2, fromString: 5, toString: 1 }]
  },

  // Com Sétima Dominante (7)
  C7: { frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0] },
  D7: { frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] },
  E7: { frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
  F7: {
    frets: [1, 3, 1, 2, 1, 1],
    fingers: [1, 3, 1, 2, 1, 1],
    barres: [{ fret: 1, fromString: 6, toString: 1 }]
  },
  G7: { frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] },
  A7: { frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0] },
  B7: { frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4] },

  // Acordes do Protótipo / Comuns Extras (3) -> Total: 24 acordes
  FM7: { frets: [1, -1, 3, 3, 2, -1], fingers: [1, 0, 3, 4, 2, 0] },
  Dm7: {
    frets: [0, -1, 3, 1, 2, 1],
    fingers: [0, 0, 4, 0, 3, 0],
    barres: [{ fret: 1, fromString: 5, toString: 1 }]
  },
  Em7: { frets: [0, 2, 2, 0, 3, -1], fingers: [0, 1, 2, 0, 3, 0] }
}

export function normalizarNomeAcorde(acorde: string): string {
  if (!acorde) return '';

  return acorde
    .trim()
    .replace('maj7', 'M7')
    .replace('min7', 'm7')
    .replace('maj', '')
    .replace('min', 'm')
    .replace(':', '');
}

export function obterDadosAcorde(nomeAcorde: string): FormatoAcorde | null {
  const chave = normalizarNomeAcorde(nomeAcorde)
  return BANCO_ACORDES[chave] ?? null
}

