import { authService } from '@renderer/service/api'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import logo from '../assets/logo.png'

const INSTRUMENTOS = [
  'Guitarra', 'Violão', 'Baixo', 'Bateria', 'Teclado / Piano',
  'Ukulele', 'Cavaquinho', 'Saxofone', 'Trompete', 'Violino',
  'Flauta', 'Canto', 'Outro',
]

const NIVEIS = [
  'Iniciante', 'Intermediário', 'Avançado', 'Profissional',
]

function RegisterPage(): React.JSX.Element {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    nome: '',
    email: '',
    senha: '',
    instrumento_principal: '',
    nivel_maestria: '',
  })
  const [erro, setErro] = useState('')
  const [loading, setLoading] = useState(false)

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    setLoading(true)

    try {
      const data = await authService.register(form)

      // Axios já lança exceção em erros HTTP, então se chegou aqui o cadastro foi bem-sucedido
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

        <h1 className="page-title">Criar conta</h1>
        <p className="page-subtitle">Se inscreva!</p>

        <form className="form" onSubmit={handleSubmit} id="register-form">
          {erro && <div className="alert alert-error">{erro}</div>}

          <div className="form-group">
            <label className="form-label" htmlFor="reg-nome">Nome <span className="required-mark">*</span></label>
            <input
              id="reg-nome"
              name="nome"
              className="form-input"
              type="text"
              placeholder="Seu nome"
              value={form.nome}
              onChange={handleChange}
              required
              autoComplete="name"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="reg-email">E-mail <span className="required-mark">*</span></label>
            <input
              id="reg-email"
              name="email"
              className="form-input"
              type="email"
              placeholder="seu@email.com"
              value={form.email}
              onChange={handleChange}
              required
              autoComplete="email"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="reg-senha">Senha <span className="required-mark">*</span></label>
            <input
              id="reg-senha"
              name="senha"
              className="form-input"
              type="password"
              placeholder="Mínimo 6 caracteres"
              value={form.senha}
              onChange={handleChange}
              required
              minLength={6}
              autoComplete="new-password"
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="reg-instrumento">Instrumento <span className="required-mark">*</span></label>
              <select
                id="reg-instrumento"
                name="instrumento_principal"
                className="form-select"
                value={form.instrumento_principal}
                onChange={handleChange}
                required
              >
                <option value="" disabled>Selecione...</option>
                {INSTRUMENTOS.map(i => (
                  <option key={i} value={i}>{i}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-nivel">Nível <span className="required-mark">*</span></label>
              <select
                id="reg-nivel"
                name="nivel_maestria"
                className="form-select"
                value={form.nivel_maestria}
                onChange={handleChange}
                required
              >
                <option value="" disabled>Selecione...</option>
                {NIVEIS.map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>

          <button
            id="btn-register-submit"
            className="btn btn-primary btn-full"
            type="submit"
            disabled={loading}
            style={{ marginTop: 8 }}
          >
            {loading ? <span className="spinner" /> : 'Criar minha conta'}
          </button>
        </form>

        <div className="switch-link">
          Já tem conta?{' '}
          <Link to="/login" id="link-fazer-login">Fazer login</Link>
        </div>

        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <Link to="/" className="back-link" id="link-voltar-welcome-reg">← Voltar</Link>
        </div>
      </div>
    </div>
  )
}

export default RegisterPage