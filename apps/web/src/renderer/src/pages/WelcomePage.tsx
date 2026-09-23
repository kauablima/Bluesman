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

        {/* Botões */}
        <div className="btn-row">
          <Link to="/register" className="btn btn-primary" id="btn-criar-conta">
            Criar Conta
          </Link>
          <Link to="/login" className="btn btn-ghost" id="btn-fazer-login">
            Fazer Login
          </Link>
        </div>
      </div>
    </div>
  )
}

export default WelcomePage
