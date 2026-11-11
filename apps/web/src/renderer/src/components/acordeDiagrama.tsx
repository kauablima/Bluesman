import React from 'react'
import { obterDadosAcorde } from '../utils/bancoAcordes'

interface AcordeDiagramaProps {
  chordName: string
  isDimmed?: boolean // true para acordes seguintes/inativos durante a reprodução
}

const STRING_X = [20, 36, 52, 68, 84, 100] // Posição X das 6 cordas (6ª a 1ª)
const FRET_Y = [30, 52, 74, 96, 118, 140]  // Posição Y da pestana + 5 trastes
const FRET_HEIGHT = 22

export const AcordeDiagrama: React.FC<AcordeDiagramaProps> = ({ chordName, isDimmed = false }) => {
  const chord = obterDadosAcorde(chordName)
  const stateClass = isDimmed ? 'chord-diagram--dimmed' : 'chord-diagram--active'

  // Fallback: Acordes fora da tabela mostram apenas o nome
  if (!chord) {
    return (
      <div className={`chord-diagram chord-diagram--fallback ${stateClass}`}>
        <span className="chord-fallback-name">{chordName}</span>
      </div>
    )
  }

  return (
    <div className={`chord-diagram ${stateClass}`}>
      <svg viewBox="0 0 120 190" className="chord-svg">
        {/* Indicadores de corda solta (O) ou abafada (X) no topo */}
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

        {/* Pestana superior (Nut) mais espessa */}
        <line
          x1={STRING_X[0] - 0.5}
          y1={FRET_Y[0]}
          x2={STRING_X[5] + 0.5}
          y2={FRET_Y[0]}
          stroke="currentColor"
          strokeWidth={4}
        />

        {/* Linhas horizontais (Trastes 1 a 5) */}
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

        {/* Linhas verticais (6 Cordas) */}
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

        {/* Pestanas de dedo (Barres) */}
        {chord.barres?.map((barre, idx) => {
          const startIdx = 6 - barre.fromString
          const endIdx = 6 - barre.toString
          const x1 = Math.min(STRING_X[startIdx], STRING_X[endIdx]) - 5
          const x2 = Math.max(STRING_X[startIdx], STRING_X[endIdx]) + 5
          const cy = FRET_Y[0] + (barre.fret - 0.5) * FRET_HEIGHT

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

        {/* Bolinhas das casas pressionadas */}
        {chord.frets.map((fret, i) => {
          if (fret <= 0) return null

          // Evita desenhar bolinha duplicada se já estiver coberta por uma pestana na mesma casa
          const coveredByBarre = chord.barres?.some((b) => {
            const stringNum = 6 - i
            return b.fret === fret && stringNum <= b.fromString && stringNum >= b.toString
          })
          if (coveredByBarre) return null

          const cx = STRING_X[i]
          const cy = FRET_Y[0] + (fret - 0.5) * FRET_HEIGHT

          return <circle key={`dot-${i}`} cx={cx} cy={cy} r={5.5} fill="currentColor" />
        })}

        {/* Números dos dedos abaixo do braço */}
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

        {/* Nome do acorde */}
        <text
          x={60}
          y={182}
          textAnchor="middle"
          fill="currentColor"
          fontSize="16"
          fontWeight="500"
        >
          {chordName}
        </text>
      </svg>
    </div>
  )
}
