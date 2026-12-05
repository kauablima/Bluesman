// Utiliza o padrão GoF Adapter via `ProvedorAcorde` / `AcordeAdapter` (`utils/acordeAdapter.ts`).
import React from 'react'
import { AcordeAdapter, ProvedorAcorde } from '../utils/acordeAdapter'

interface AcordeDiagramaProps {
  chordName?: string
  nomeAcorde?: string
  isDimmed?: boolean
  inativo?: boolean
  provedor?: ProvedorAcorde
}

const provedorAcordePadrao: ProvedorAcorde = new AcordeAdapter()

const STRING_X = [20, 36, 52, 68, 84, 100]
const FRET_Y = [30, 52, 74, 96, 118, 140]
const FRET_HEIGHT = 22

export const AcordeDiagrama: React.FC<AcordeDiagramaProps> = ({
  chordName,
  nomeAcorde,
  isDimmed,
  inativo,
  provedor = provedorAcordePadrao
}) => {
  const nome = chordName ?? nomeAcorde ?? ''
  const dimmed = isDimmed ?? inativo ?? false
  const chord = provedor.obterDados(nome)
  const stateClass = dimmed ? 'chord-diagram--dimmed' : 'chord-diagram--active'

  if (!chord) {
    return (
      <div className={`chord-diagram chord-diagram--fallback ${stateClass}`}>
        <span className="chord-fallback-name">{nome}</span>
      </div>
    )
  }

  const baseFret = chord.baseFret ?? 1

  return (
    <div className={`chord-diagram ${stateClass}`}>
      <svg viewBox="0 0 120 190" className="chord-svg">
        {chord.frets.map((fret, i) => {
          const x = STRING_X[i]
          if (fret === 0) {
            return (
              <circle
                key={`open-${i}`}
                cx={x}
                cy={15}
                r={4.5}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
              />
            )
          }
          if (fret === -1) {
            return (
              <g key={`mute-${i}`} stroke="currentColor" strokeWidth={1.5}>
                <line x1={x - 4} y1={11} x2={x + 4} y2={19} />
                <line x1={x + 4} y1={11} x2={x - 4} y2={19} />
              </g>
            )
          }
          return null
        })}

        {baseFret > 1 && (
          <text
            x={12}
            y={FRET_Y[0] + FRET_HEIGHT * 0.5 + 4}
            textAnchor="end"
            fill="currentColor"
            fontSize="10"
            fontWeight="600"
          >
            {baseFret}ª
          </text>
        )}

        <line
          x1={STRING_X[0] - 0.5}
          y1={FRET_Y[0]}
          x2={STRING_X[5] + 0.5}
          y2={FRET_Y[0]}
          stroke="currentColor"
          strokeWidth={baseFret === 1 ? 4 : 1.5}
        />

        {FRET_Y.slice(1).map((y, idx) => (
          <line
            key={`fret-${idx}`}
            x1={STRING_X[0]}
            y1={y}
            x2={STRING_X[5]}
            y2={y}
            stroke="currentColor"
            strokeWidth={1}
          />
        ))}

        {STRING_X.map((x, idx) => (
          <line
            key={`string-${idx}`}
            x1={x}
            y1={FRET_Y[0]}
            x2={x}
            y2={FRET_Y[5]}
            stroke="currentColor"
            strokeWidth={1}
          />
        ))}

        {chord.barres?.map((barre, idx) => {
          const startIdx = 6 - barre.fromString
          const endIdx = 6 - barre.toString
          const x1 = Math.min(STRING_X[startIdx], STRING_X[endIdx]) - 5
          const x2 = Math.max(STRING_X[startIdx], STRING_X[endIdx]) + 5
          const relativeFret = barre.fret - baseFret + 1
          const cy = FRET_Y[0] + (relativeFret - 0.5) * FRET_HEIGHT

          return (
            <rect
              key={`barre-${idx}`}
              x={x1}
              y={cy - 5.5}
              width={x2 - x1}
              height={11}
              rx={5.5}
              fill="currentColor"
            />
          )
        })}

        {chord.frets.map((fret, i) => {
          if (fret <= 0) return null

          const coveredByBarre = chord.barres?.some((b) => {
            const stringNum = 6 - i
            return b.fret === fret && stringNum <= b.fromString && stringNum >= b.toString
          })
          if (coveredByBarre) return null

          const cx = STRING_X[i]
          const relativeFret = fret - baseFret + 1
          const cy = FRET_Y[0] + (relativeFret - 0.5) * FRET_HEIGHT

          return <circle key={`dot-${i}`} cx={cx} cy={cy} r={5.5} fill="currentColor" />
        })}

        {chord.fingers.map((finger, i) =>
          finger > 0 ? (
            <text
              key={`finger-${i}`}
              x={STRING_X[i]}
              y={154}
              textAnchor="middle"
              fill="currentColor"
              fontSize="12"
            >
              {finger}
            </text>
          ) : null
        )}

        <text
          x={60}
          y={182}
          textAnchor="middle"
          fill="currentColor"
          fontSize="16"
          fontWeight="500"
        >
          {nome}
        </text>
      </svg>
    </div>
  )
}
