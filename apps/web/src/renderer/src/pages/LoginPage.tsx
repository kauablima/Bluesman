import { authService } from '@renderer/service/api'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import logo from '../assets/logo.png'

function LoginPage(): React.JSX.Element {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    setLoading(true)

    try {
      const data = await authService.login(email, senha)

      // Axios já lança exceção em erros HTTP, então se chegou aqui o login foi bem-sucedido
      localStorage.setItem('@Bluesman:token', data.access_token)
      navigate('/dashboard')
    } catch (err: any) {
      const detail = err?.response?.data?.detail

      if (Array.isArray(detail)) {
        const mensagem = detail
          .map((item: any) => {
            if (item.type === 'value_error') {
              return 'Informe um e-mail válido.'
            }

            return item.msg
          })
          .join(' ')

        setErro(mensagem)
      } else if (typeof detail === 'string') {
        setErro(detail)
      } else {
        setErro('Não foi possível conectar à API. Certifique-se que ela está rodando.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page">
      <div className="card">
        {/* Logo pequena */}
        <div className="bluesman-logo" style={{ marginBottom: 8 }}>
          <img src={logo} alt="Bluesman" className="logo-img" style={{ width: 140 }} />
        </div>

        <h1 className="page-title">Bem-vindo de volta</h1>
        <p className="page-subtitle">Entre na sua conta para continuar</p>

        <form className="form" onSubmit={handleSubmit} id="login-form">
          {erro && <div className="alert alert-error">{erro}</div>}

          <div className="form-group">
            <label className="form-label" htmlFor="login-email">E-mail</label>
            <input
              id="login-email"
              className="form-input"
              type="email"
              placeholder="seu@email.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-senha">Senha</label>
            <input
              id="login-senha"
              className="form-input"
              type="password"
              placeholder="••••••••"
              value={senha}
              onChange={e => setSenha(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          <button
            id="btn-login-submit"
            className="btn btn-primary btn-full"
            type="submit"
            disabled={loading}
            style={{ marginTop: 8 }}
          >
            {loading ? <span className="spinner" /> : 'Entrar'}
          </button>
        </form>

        <div className="switch-link">
          Não tem conta?{' '}
          <Link to="/register" id="link-criar-conta">Criar conta grátis</Link>
        </div>

        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <Link to="/" className="back-link" id="link-voltar-welcome">← Voltar</Link>
        </div>
      </div>
    </div>
  )
}

export default LoginPage