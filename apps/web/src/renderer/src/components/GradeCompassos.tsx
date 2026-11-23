import React from 'react'
import { Lightbulb, Music2 } from 'lucide-react'
import {
  AcordeCompasso,
  CompassoItem,
  OrigemCompassos,
  formatarTempoCompasso,
  isAcordeAtivoNoTempo,
  isCompassoAtivoNoTempo,
  traduzirCifraParaPortugues
} from '../utils/cifraCompasso'
import '../assets/cifraCompasso.css'

export interface AcordeCompassoItemProps {
  acorde: AcordeCompasso
  isPrincipal?: boolean
  isAtivo?: boolean
  isInativo?: boolean
  onClick?: () => void
}

/**
 * Componente individual de acorde dentro de um compasso.
 * Preparado com propriedades de estado ativo/inativo para sincronização de áudio (Card #45).
 */
export const AcordeCompassoItem: React.FC<AcordeCompassoItemProps> = ({
  acorde,
  isPrincipal = true,
  isAtivo = false,
  isInativo = false,
  onClick
}) => {
  const { cifra, nomeExtenso } = traduzirCifraParaPortugues(acorde.cifra)

  const classes = [
    'compasso-acorde',
    isPrincipal ? 'compasso-acorde--principal' : 'compasso-acorde--secundario',
    isAtivo ? 'compasso-acorde--ativo' : '',
    isInativo ? 'compasso-acorde--inativo' : '',
    onClick ? 'compasso-acorde--interativo' : ''
  ]
    .filter(Boolean)
    .join(' ')

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        aria-pressed={isAtivo}
        title={`${cifra} — ${nomeExtenso}`}
      >
        <span className="compasso-acorde-cifra font-display">{cifra}</span>
        <span className="compasso-acorde-nome">{nomeExtenso}</span>
      </button>
    )
  }

  return (
    <div className={classes} data-ativo={isAtivo ? 'true' : 'false'}>
      <span className="compasso-acorde-cifra font-display">{cifra}</span>
      <span className="compasso-acorde-nome">{nomeExtenso}</span>
    </div>
  )
}

export interface CompassoCardProps {
  compasso: CompassoItem
  isAtivo?: boolean
  acordeAtivoIndex?: number | null
  tempoAtualSegundos?: number | null
  onCompassoClick?: (compasso: CompassoItem) => void
  onAcordeClick?: (acorde: AcordeCompasso, compasso: CompassoItem) => void
}

/**
 * Componente visual de um único compasso com divisórias laterais,
 * numeração discreta e suporte a estado ativo (Card #45).
 */
export const CompassoCard: React.FC<CompassoCardProps> = ({
  compasso,
  isAtivo = false,
  acordeAtivoIndex = null,
  tempoAtualSegundos = null,
  onCompassoClick,
  onAcordeClick
}) => {
  const ativoPorTempo = isCompassoAtivoNoTempo(compasso, tempoAtualSegundos)
  const compassoAtivo = isAtivo || ativoPorTempo
  const possuiMultiplosAcordes = compasso.acordes.length > 1

  const classes = [
    'compasso-cell',
    compassoAtivo ? 'compasso-cell--ativo' : '',
    possuiMultiplosAcordes ? 'compasso-cell--multiplo' : '',
    onCompassoClick ? 'compasso-cell--clicavel' : ''
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <article
      className={classes}
      data-compasso={compasso.numero}
      data-ativo={compassoAtivo ? 'true' : 'false'}
      onClick={onCompassoClick ? () => onCompassoClick(compasso) : undefined}
      aria-label={`Compasso ${compasso.numero}`}
    >
      <div className="compasso-header">
        <span className="compasso-numero">{compasso.numero}</span>
        <span className="compasso-tempo">
          {formatarTempoCompasso(compasso.inicio)}
          {' – '}
          {formatarTempoCompasso(compasso.fim)}
        </span>
      </div>

      <div className="compasso-acordes-lista">
        {compasso.acordes.length === 0 ? (
          <div className="compasso-vazio">
            <span className="compasso-acorde-cifra font-display">—</span>
            <span className="compasso-acorde-nome">Pausa / sem acorde</span>
          </div>
        ) : (
          compasso.acordes.map((acorde, idx) => {
            const acordeAtivo =
              acordeAtivoIndex === idx || isAcordeAtivoNoTempo(acorde, tempoAtualSegundos)
            const acordeInativo = compassoAtivo && possuiMultiplosAcordes && !acordeAtivo

            return (
              <AcordeCompassoItem
                key={`${compasso.numero}-${idx}-${acorde.cifra}`}
                acorde={acorde}
                isPrincipal={!possuiMultiplosAcordes || idx === 0}
                isAtivo={acordeAtivo}
                isInativo={acordeInativo}
                onClick={
                  onAcordeClick
                    ? () => {
                        onAcordeClick(acorde, compasso)
                      }
                    : undefined
                }
              />
            )
          })
        )}
      </div>
    </article>
  )
}

export interface GradeCompassosProps {
  compassos: CompassoItem[]
  origemDados?: OrigemCompassos
  exibirDicas?: boolean
  compassoAtivoNumero?: number | null
  tempoAtualSegundos?: number | null
  onCompassoClick?: (compasso: CompassoItem) => void
  onAcordeClick?: (acorde: AcordeCompasso, compasso: CompassoItem) => void
}

/**
 * Grade responsiva de cifra organizada por compassos em linhas (RF13).
 * Pronta para receber o tempo atual do player de áudio no Card #45.
 */
export const GradeCompassos: React.FC<GradeCompassosProps> = ({
  compassos,
  origemDados = 'api',
  exibirDicas = true,
  compassoAtivoNumero = null,
  tempoAtualSegundos = null,
  onCompassoClick,
  onAcordeClick
}) => {
  return (
    <section className="grade-compassos-section" aria-label="Cifra por compasso">
      <div className="grade-compassos-topo">
        <div className="grade-compassos-titulo-grupo">
          <h2 className="font-display grade-compassos-titulo">
            <Music2 size={20} className="grade-compassos-icone" aria-hidden="true" />
            Cifra por compasso
          </h2>
          <span className="grade-compassos-contador">
            {compassos.length} {compassos.length === 1 ? 'compasso' : 'compassos'}
          </span>
          {origemDados === 'mock' && (
            <span
              className="grade-compassos-badge-mock"
              title="Exibindo estrutura de demonstração enquanto a API não retorna a grade de compassos"
            >
              Modo demonstração
            </span>
          )}
        </div>
      </div>

      {exibirDicas && (
        <aside className="grade-compassos-dica" role="note" aria-label="Dica de leitura da cifra">
          <Lightbulb size={18} className="grade-compassos-dica-icone" aria-hidden="true" />
          <p>
            <strong>Dica de leitura:</strong> cada bloco separado pelas barras verticais representa
            um compasso da música. Leia da esquerda para a direita — a cifra em destaque indica o
            acorde principal e, logo abaixo, o nome por extenso em português.
          </p>
        </aside>
      )}

      {compassos.length === 0 ? (
        <p className="grade-compassos-vazia">Nenhum compasso disponível para esta faixa.</p>
      ) : (
        <div className="grade-compassos-grid" role="list">
          {compassos.map((compasso) => {
            const isAtivo =
              compassoAtivoNumero != null && compassoAtivoNumero === compasso.numero

            return (
              <div key={compasso.numero} role="listitem" className="grade-compassos-item">
                <CompassoCard
                  compasso={compasso}
                  isAtivo={isAtivo}
                  tempoAtualSegundos={tempoAtualSegundos}
                  onCompassoClick={onCompassoClick}
                  onAcordeClick={onAcordeClick}
                />
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default GradeCompassos
