import { Link } from 'react-router-dom'
import logo from '../assets/logo.png'

function WelcomePage(): React.JSX.Element {
  return (
    <div className="page">
      <div className="card">
        {/* Logo */}
        <div className="bluesman-logo">
           <img src={logo} alt="Bluesman" className="logo-img" />
        </div>

        {/* Tagline */}
        <p className="tagline">
          Sua música em cifra,<br />
          Grátis com Bluesman.
        </p>

        {/* Descrição */}
        <p className="description">
          O Bluesman transforma um áudio em MP3 ou WAV em material para você tocar,
          sem precisar de ouvido absoluto nem de teoria musical avançada. Feito em
          português, com preço acessível e plano gratuito para o músico brasileiro.
        </p>
        <p className="description">
          O objetivo da nossa IA é auxiliar músicos e os poupar tempo de tarefas maçantes
          como a transcrição de ideias ou de aprendizados de músicas.
        </p>

        {/* Divider */}
        <div className="divider" />

        {/* Botão de Login */}
        <div className="btn-row">
          <Link to="/login" className="btn btn-primary btn-lg" id="btn-fazer-login">
            Fazer Login
          </Link>
          <Link
            to="/institucional"
            className="btn btn-lg"
            id="btn-saiba-mais"
            style={{
              background: 'transparent',
              border: '2px solid var(--color-amarelo-principal)',
              color: 'var(--color-amarelo-principal)'
            }}
          >
            Saiba Mais
          </Link>
        </div>

        {/* Link de cadastro */}
        <p className="signup-hint">
          Não tem conta? <Link to="/register" id="link-criar-conta">Crie já</Link>
        </p>
      </div>
    </div>
  )
}

export default WelcomePage
