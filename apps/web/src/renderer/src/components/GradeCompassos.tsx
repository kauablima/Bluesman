import React, { useEffect, useRef, useState } from 'react'
import { Music2 } from 'lucide-react'
import { AcordeDiagrama } from './acordeDiagrama'
import {
  AcordeCompasso,
  AcordeUnicoItem,
  CompassoItem,
  OrigemCompassos,
  formatarTempoCompasso,
  isAcordeAtivoNoTempo,
  isCompassoAtivoNoTempo,
  traduzirCifraParaPortugues
} from '../utils/cifraCompasso'
import '../assets/cifraCompasso.css'

export interface BarraAcordesUnicosProps {
  acordes: AcordeUnicoItem[]
  acordeAtivoCifra?: string | null
}

/**
 * Barra superior fixa estilo Cifra Club exibindo apenas uma instância
 * compacta de cada acorde único, na ordem em que aparece na música.
 */
export const BarraAcordesUnicos: React.FC<BarraAcordesUnicosProps> = ({
  acordes,
  acordeAtivoCifra = null
}) => {
  if (acordes.length === 0) return null

  return (
    <section className="barra-acordes-section" aria-label="Diagramas dos acordes da música">
      <div className="barra-acordes-topo">
        <h2 className="font-display barra-acordes-titulo">Acordes da música</h2>
        <span className="grade-compassos-contador">
          {acordes.length} {acordes.length === 1 ? 'acorde único' : 'acordes únicos'}
        </span>
      </div>

      <div className="barra-acordes-lista" role="list">
        {acordes.map((item) => {
          const isAtivo = acordeAtivoCifra != null && acordeAtivoCifra === item.cifra
          return (
            <article
              key={item.cifra}
              className={`barra-acorde-card ${isAtivo ? 'barra-acorde-card--ativo' : ''}`}
              role="listitem"
              data-ativo={isAtivo ? 'true' : 'false'}
              title={`${item.cifra} — ${item.nomeExtenso}`}
            >
              <div className="barra-acorde-diagrama">
                <AcordeDiagrama chordName={item.cifra} isDimmed={false} />
              </div>
              <span className="barra-acorde-legenda">{item.nomeExtenso}</span>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export interface AcordeCompassoItemProps {
  acorde: AcordeCompasso
  isPrincipal?: boolean
  isAtivo?: boolean
  isInativo?: boolean
  exibirDiagramaInline?: boolean
  exibirLegenda?: boolean
  isPopoverFixado?: boolean
  onAlternarPopover?: () => void
  onClick?: () => void
}

/**
 * Componente individual de acorde dentro de um compasso.
 * - Modo padrão: mostra cifra + legenda (se ativa) e exibe diagrama em popover no hover/clique.
 * - Modo "Exibir dicas": exibe diagrama compacto diretamente acima da cifra.
 * - Preparado com estados ativo/inativo para sincronização de áudio (Card #45).
 */
export const AcordeCompassoItem: React.FC<AcordeCompassoItemProps> = ({
  acorde,
  isPrincipal = true,
  isAtivo = false,
  isInativo = false,
  exibirDiagramaInline = false,
  exibirLegenda = true,
  isPopoverFixado = false,
  onAlternarPopover,
  onClick
}) => {
  const [emHover, setEmHover] = useState(false)
  const { cifra, nomeExtenso } = traduzirCifraParaPortugues(acorde.cifra)

  const mostrarPopover = !exibirDiagramaInline && (emHover || isPopoverFixado)

  const classes = [
    'compasso-acorde',
    isPrincipal ? 'compasso-acorde--principal' : 'compasso-acorde--secundario',
    isAtivo ? 'compasso-acorde--ativo' : '',
    isInativo ? 'compasso-acorde--inativo' : '',
    mostrarPopover ? 'compasso-acorde--popover-aberto' : '',
    'compasso-acorde--interativo'
  ]
    .filter(Boolean)
    .join(' ')

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation()
    if (!exibirDiagramaInline && onAlternarPopover) {
      onAlternarPopover()
    }
    if (onClick) {
      onClick()
    }
  }

  return (
    <div
      className="compasso-acorde-wrapper"
      onMouseEnter={() => setEmHover(true)}
      onMouseLeave={() => setEmHover(false)}
    >
      {mostrarPopover && (
        <div
          className="compasso-diagrama-popover"
          role="tooltip"
          aria-label={`Diagrama do acorde ${cifra}`}
        >
          <AcordeDiagrama chordName={cifra} isDimmed={false} />
          <span className="compasso-popover-legenda">{nomeExtenso}</span>
        </div>
      )}

      <button
        type="button"
        className={classes}
        onClick={handleClick}
        aria-pressed={isAtivo || isPopoverFixado}
        data-ativo={isAtivo ? 'true' : 'false'}
        title={`${cifra} — ${nomeExtenso}`}
      >
        {exibirDiagramaInline && (
          <div className="compasso-diagrama-inline" aria-hidden="true">
            <AcordeDiagrama chordName={cifra} isDimmed={false} />
          </div>
        )}
        <span className="compasso-acorde-cifra font-display">{cifra}</span>
        {exibirLegenda && <span className="compasso-acorde-nome">{nomeExtenso}</span>}
      </button>
    </div>
  )
}

export interface CompassoCardProps {
  compasso: CompassoItem
  isAtivo?: boolean
  acordeAtivoIndex?: number | null
  tempoAtualSegundos?: number | null
  exibirDiagramasInline?: boolean
  exibirLegenda?: boolean
  acordePopoverAbertoId?: string | null
  onAlternarPopoverAcorde?: (acordeId: string) => void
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
  exibirDiagramasInline = false,
  exibirLegenda = true,
  acordePopoverAbertoId = null,
  onAlternarPopoverAcorde,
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
    exibirDiagramasInline ? 'compasso-cell--com-diagrama' : '',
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
            {exibirLegenda && <span className="compasso-acorde-nome">Pausa</span>}
          </div>
        ) : (
          compasso.acordes.map((acorde, idx) => {
            const acordeId = `${compasso.numero}-${idx}-${acorde.cifra}`
            const acordeAtivo =
              acordeAtivoIndex === idx || isAcordeAtivoNoTempo(acorde, tempoAtualSegundos)
            const acordeInativo = compassoAtivo && possuiMultiplosAcordes && !acordeAtivo

            return (
              <AcordeCompassoItem
                key={acordeId}
                acorde={acorde}
                isPrincipal={!possuiMultiplosAcordes || idx === 0}
                isAtivo={acordeAtivo}
                isInativo={acordeInativo}
                exibirDiagramaInline={exibirDiagramasInline}
                exibirLegenda={exibirLegenda}
                isPopoverFixado={acordePopoverAbertoId === acordeId}
                onAlternarPopover={
                  onAlternarPopoverAcorde ? () => onAlternarPopoverAcorde(acordeId) : undefined
                }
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
  exibirDiagramasInline?: boolean
  exibirLegenda?: boolean
  compassoAtivoNumero?: number | null
  tempoAtualSegundos?: number | null
  rolagemAutomatica?: boolean
  isReproduzindo?: boolean
  onCompassoClick?: (compasso: CompassoItem) => void
  onAcordeClick?: (acorde: AcordeCompasso, compasso: CompassoItem) => void
}

/**
 * Grade responsiva de cifra organizada por compassos em linhas (RF13).
 * Integrada à sincronização em tempo real e rolagem automática centralizada (RF12 / Card #45).
 */
export const GradeCompassos: React.FC<GradeCompassosProps> = ({
  compassos,
  origemDados = 'api',
  exibirDiagramasInline = false,
  exibirLegenda = true,
  compassoAtivoNumero = null,
  tempoAtualSegundos = null,
  rolagemAutomatica = false,
  isReproduzindo = false,
  onCompassoClick,
  onAcordeClick
}) => {
  const [acordePopoverAbertoId, setAcordePopoverAbertoId] = useState<string | null>(null)
  const containerRef = useRef<HTMLElement | null>(null)
  const ultimoCompassoRoladoRef = useRef<number | null>(null)

  useEffect(() => {
    if (!rolagemAutomatica || !isReproduzindo || compassoAtivoNumero == null) {
      ultimoCompassoRoladoRef.current = null
      return
    }

    if (ultimoCompassoRoladoRef.current === compassoAtivoNumero) return

    const container = containerRef.current
    if (!container) return

    const elementoCompasso = container.querySelector<HTMLElement>(
      `[data-compasso="${compassoAtivoNumero}"]`
    )
    if (!elementoCompasso) return

    ultimoCompassoRoladoRef.current = compassoAtivoNumero
    elementoCompasso.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
      inline: 'nearest'
    })
  }, [rolagemAutomatica, isReproduzindo, compassoAtivoNumero])

  useEffect(() => {
    if (!acordePopoverAbertoId) return

    const fecharAoClicarFora = (event: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setAcordePopoverAbertoId(null)
      }
    }

    const fecharComEsc = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setAcordePopoverAbertoId(null)
      }
    }

    document.addEventListener('mousedown', fecharAoClicarFora)
    document.addEventListener('keydown', fecharComEsc)
    return () => {
      document.removeEventListener('mousedown', fecharAoClicarFora)
      document.removeEventListener('keydown', fecharComEsc)
    }
  }, [acordePopoverAbertoId])

  const popoverAtivoId = exibirDiagramasInline ? null : acordePopoverAbertoId

  const handleAlternarPopover = (acordeId: string): void => {
    setAcordePopoverAbertoId((atual) => (atual === acordeId ? null : acordeId))
  }

  return (
    <section
      ref={containerRef}
      className="grade-compassos-section"
      aria-label="Cifra por compasso"
    >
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
                  exibirDiagramasInline={exibirDiagramasInline}
                  exibirLegenda={exibirLegenda}
                  acordePopoverAbertoId={popoverAtivoId}
                  onAlternarPopoverAcorde={handleAlternarPopover}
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
