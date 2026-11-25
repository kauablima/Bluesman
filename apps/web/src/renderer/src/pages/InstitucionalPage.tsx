import { useNavigate } from 'react-router-dom'

function InstitucionalPage({ embedded = false }: { embedded?: boolean }): React.JSX.Element {
  const navigate = useNavigate()

  return (
    <main className="institucional-page">
      {!embedded && (
      <button
        type="button"
        onClick={() => navigate(-1)}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--color-cinza-claro)',
          cursor: 'pointer',
          fontSize: '14px',
          fontWeight: 700,
          padding: 0,
          marginBottom: '1.5rem'
        }}
      >
        ← Voltar
      </button>
      )}

      <section className="institucional-intro">
        <h1>Saiba Mais</h1>

        <p>
          O Bluesman transforma um áudio em MP3 ou WAV em material para você tocar,
          sem precisar de ouvido absoluto nem de teoria musical avançada. Feito em
          português, com preço acessível e plano gratuito, para músico brasileiro.
        </p>

        <p>
          Nossa IA não busca gerar nem substituir ninguém, só te economizar um tempo
          que é tomado quando escrevemos manualmente nossas músicas.
        </p>

        <div className="institucional-highlight">
          <p>
            <strong>Por que isso importa:</strong> o Bluesman está em desenvolvimento
            ativo. Essa página existe para ser transparente sobre o que já está pronto
            para usar, o que está sendo construído agora e o que ainda é ideia.
          </p>
        </div>
      </section>

      <section className="institucional-status">
        <span className="status-badge status-badge-filled">
          Disponível agora
        </span>

        <h2>O que já funciona</h2>

        <p className="section-description">
          Testado e disponível para qualquer pessoa usar hoje.
        </p>

        <div className="feature-grid">
          <article className="feature-card">
            <h3>Upload de Áudio</h3>
            <p>Envie um arquivo MP3 ou WAV e o Bluesman cuida do resto.</p>
          </article>

          <article className="feature-card">
            <h3>Transcrição automática por IA</h3>
            <p>O áudio é analisado e convertido em cifra para facilitar o estudo.</p>
          </article>

          <article className="feature-card">
            <h3>Exportação</h3>
            <p>Baixe o resultado em formatos compatíveis com o fluxo do músico.</p>
          </article>

          <article className="feature-card">
            <h3>Perfil por instrumento e nível</h3>
            <p>O cadastro leva em conta o instrumento principal e o nível do usuário.</p>
          </article>
        </div>
      </section>

      <section className="institucional-status">
        <span className="status-badge status-badge-outline">
          Em construção
        </span>

        <h2>O que está sendo construído</h2>

        <p className="section-description">
          Já começou, ainda não está pronto para todo mundo.
        </p>

        <div className="feature-grid">
          <article className="feature-card">
            <h3>Edição da partitura gerada</h3>
            <p>Corrigir manualmente notas ou compassos que precisem de ajuste.</p>
          </article>

          <article className="feature-card">
            <h3>Mais instrumentos suportados</h3>
            <p>Expandir gradualmente os instrumentos disponíveis na plataforma.</p>
          </article>

          <article className="feature-card">
            <h3>Mais formas de escrita</h3>
            <p>Ampliar os formatos disponíveis para representar as transcrições.</p>
          </article>

          <article className="feature-card">
            <h3>Geração de arranjos</h3>
            <p>Criar materiais que possam reunir diferentes instrumentos.</p>
          </article>
        </div>
      </section>

      <section className="institucional-plans">
        <h2>Planos</h2>

        <p className="section-description">
          Para quem está experimentando, para quem está começando, para quem está
          trabalhando.
        </p>

        <div className="plans-grid">
          <article className="plan-card">
            <h3>Free</h3>
            <strong>R$ 0,00</strong>
            <span>/mês</span>

            <ul>
              <li>6 transcrições por mês</li>
              <li>Até 2 minutos por áudio</li>
              <li>Exportação básica</li>
            </ul>
          </article>

          <article className="plan-card">
            <h3>Pro</h3>
            <strong>R$ 19,90</strong>
            <span>/mês</span>

            <ul>
              <li>20 transcrições por mês</li>
              <li>Até 10 minutos por áudio</li>
              <li>Mais opções de exportação</li>
            </ul>
          </article>

          <article className="plan-card">
            <h3>Studio</h3>
            <strong>R$ 69,90</strong>
            <span>/mês</span>

            <ul>
              <li>Mais transcrições disponíveis</li>
              <li>Até 30 minutos por áudio</li>
              <li>Recursos avançados</li>
            </ul>
          </article>
        </div>
      </section>
    </main>
  )
}

export default InstitucionalPage
