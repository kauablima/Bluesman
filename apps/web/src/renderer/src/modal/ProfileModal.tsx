// Utiliza o padrão GoF Facade (`ApiFacade` de `service/api.ts`) para centralizar chamadas à API.
import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiFacade } from '../service/api'
import './ProfileModal.css'

interface UserProfile {
  id_usuario: number
  nome: string
  email: string
  instrumento_principal: string
  nivel_maestria: string
}

interface ProfileModalProps {
  isOpen: boolean
  onClose: () => void
}

type Tab = 'conta' | 'senha'

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate()
  const backdropRef = useRef<HTMLDivElement>(null)

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [tab, setTab] = useState<Tab>('conta')

  // Campos do formulário
  const [email, setEmail] = useState('')
  const [senhaAtual, setSenhaAtual] = useState('')
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')

  // Estado de UI
  const [isSaving, setIsSaving] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [isLogoutConfirm, setIsLogoutConfirm] = useState(false)

  // Visibilidade das senhas
  const [showSenhaAtual, setShowSenhaAtual] = useState(false)
  const [showNovaSenha, setShowNovaSenha] = useState(false)
  const [showConfirmar, setShowConfirmar] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setErro('')
    setSucesso('')
    setTab('conta')
    setIsLogoutConfirm(false)
    setSenhaAtual('')
    setNovaSenha('')
    setConfirmarSenha('')

    ApiFacade.obterPerfil<UserProfile>().then((dados) => {
      setProfile(dados)
      setEmail(dados.email)
    }).catch(() => {})
  }, [isOpen])

  // Fecha ao clicar fora
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === backdropRef.current) onClose()
  }

  // Salva alteração de e-mail
  const handleSaveEmail = async () => {
    setErro('')
    setSucesso('')
    if (!email.trim() || email === profile?.email) {
      setErro('Informe um e-mail diferente do atual.')
      return
    }
    setIsSaving(true)
    try {
      const perfilAtualizado = await ApiFacade.atualizarPerfil<UserProfile>({ email })
      setProfile(perfilAtualizado)
      setSucesso('E-mail atualizado com sucesso!')
    } catch (e: any) {
      const detail = e.response?.data?.detail
      setErro(typeof detail === 'string' ? detail : 'Erro ao atualizar e-mail.')
    } finally {
      setIsSaving(false)
    }
  }

  // Salva alteração de senha
  const handleSaveSenha = async () => {
    setErro('')
    setSucesso('')
    if (!senhaAtual.trim()) { setErro('Informe a senha atual.'); return }
    if (novaSenha.length < 6) { setErro('A nova senha deve ter ao menos 6 caracteres.'); return }
    if (novaSenha !== confirmarSenha) { setErro('As senhas não coincidem.'); return }
    setIsSaving(true)
    try {
      await ApiFacade.atualizarPerfil({ senha_atual: senhaAtual, senha: novaSenha })
      setSucesso('Senha alterada com sucesso!')
      setSenhaAtual('')
      setNovaSenha('')
      setConfirmarSenha('')
    } catch (e: any) {
      const detail = e.response?.data?.detail
      setErro(typeof detail === 'string' ? detail : 'Erro ao alterar senha.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('@Bluesman:token')
    navigate('/')
  }

  if (!isOpen) return null

  return (
    <div
      id="profile-modal-backdrop"
      className="pm-backdrop"
      ref={backdropRef}
      onClick={handleBackdropClick}
    >
      <div
        id="profile-modal-window"
        className="pm-window"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pm-title"
      >
        {/* ── Cabeçalho ── */}
        <div className="pm-header">
          <div className="pm-avatar">
            <span className="pm-avatar-initials">
              {profile?.nome?.charAt(0).toUpperCase() ?? '?'}
            </span>
          </div>
          <div className="pm-header-info">
            <h2 id="pm-title" className="pm-name">{profile?.nome ?? 'Carregando...'}</h2>
            <p className="pm-sub">
              {profile?.instrumento_principal ?? '—'} &bull; {profile?.nivel_maestria ?? '—'}
            </p>
          </div>
          <button
            id="profile-modal-close"
            className="pm-close"
            onClick={onClose}
            aria-label="Fechar modal de perfil"
          >
            ✕
          </button>
        </div>

        {/* ── Abas ── */}
        <div className="pm-tabs" role="tablist">
          <button
            id="pm-tab-conta"
            role="tab"
            aria-selected={tab === 'conta'}
            className={`pm-tab ${tab === 'conta' ? 'pm-tab--active' : ''}`}
            onClick={() => { setTab('conta'); setErro(''); setSucesso('') }}
          >
            E-mail
          </button>
          <button
            id="pm-tab-senha"
            role="tab"
            aria-selected={tab === 'senha'}
            className={`pm-tab ${tab === 'senha' ? 'pm-tab--active' : ''}`}
            onClick={() => { setTab('senha'); setErro(''); setSucesso('') }}
          >
            Senha
          </button>
        </div>

        {/* ── Conteúdo ── */}
        <div className="pm-body">

          {/* ─ Aba: E-mail ─ */}
          {tab === 'conta' && (
            <div className="pm-form" id="pm-panel-conta" role="tabpanel">
              <label className="pm-label" htmlFor="pm-email-input">Novo e-mail</label>
              <input
                id="pm-email-input"
                type="email"
                className="pm-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                disabled={isSaving}
              />

              {erro && <p className="pm-msg pm-msg--erro">{erro}</p>}
              {sucesso && <p className="pm-msg pm-msg--sucesso">{sucesso}</p>}

              <button
                id="pm-save-email-btn"
                className="pm-btn pm-btn--primary"
                onClick={handleSaveEmail}
                disabled={isSaving}
              >
                {isSaving ? 'Salvando...' : 'Salvar e-mail'}
              </button>
            </div>
          )}

          {/* ─ Aba: Senha ─ */}
          {tab === 'senha' && (
            <div className="pm-form" id="pm-panel-senha" role="tabpanel">
              {/* Senha atual */}
              <label className="pm-label" htmlFor="pm-senha-atual">Senha atual</label>
              <div className="pm-input-wrap">
                <input
                  id="pm-senha-atual"
                  type={showSenhaAtual ? 'text' : 'password'}
                  className="pm-input"
                  value={senhaAtual}
                  onChange={(e) => setSenhaAtual(e.target.value)}
                  placeholder="••••••••"
                  disabled={isSaving}
                />
                <button
                  type="button"
                  className="pm-eye"
                  onClick={() => setShowSenhaAtual((v) => !v)}
                  aria-label={showSenhaAtual ? 'Ocultar senha atual' : 'Mostrar senha atual'}
                >
                  {showSenhaAtual ? '🙈' : '👁️'}
                </button>
              </div>

              {/* Nova senha */}
              <label className="pm-label" htmlFor="pm-nova-senha">Nova senha</label>
              <div className="pm-input-wrap">
                <input
                  id="pm-nova-senha"
                  type={showNovaSenha ? 'text' : 'password'}
                  className="pm-input"
                  value={novaSenha}
                  onChange={(e) => setNovaSenha(e.target.value)}
                  placeholder="Mín. 6 caracteres"
                  disabled={isSaving}
                />
                <button
                  type="button"
                  className="pm-eye"
                  onClick={() => setShowNovaSenha((v) => !v)}
                  aria-label={showNovaSenha ? 'Ocultar nova senha' : 'Mostrar nova senha'}
                >
                  {showNovaSenha ? '🙈' : '👁️'}
                </button>
              </div>

              {/* Confirmar senha */}
              <label className="pm-label" htmlFor="pm-confirmar-senha">Confirmar nova senha</label>
              <div className="pm-input-wrap">
                <input
                  id="pm-confirmar-senha"
                  type={showConfirmar ? 'text' : 'password'}
                  className="pm-input"
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  placeholder="Repita a nova senha"
                  disabled={isSaving}
                />
                <button
                  type="button"
                  className="pm-eye"
                  onClick={() => setShowConfirmar((v) => !v)}
                  aria-label={showConfirmar ? 'Ocultar confirmação' : 'Mostrar confirmação'}
                >
                  {showConfirmar ? '🙈' : '👁️'}
                </button>
              </div>

              {/* Indicador de força */}
              {novaSenha.length > 0 && (
                <div className="pm-strength">
                  <div
                    className={`pm-strength-bar ${
                      novaSenha.length < 6 ? 'pm-strength--fraca' :
                      novaSenha.length < 10 ? 'pm-strength--media' : 'pm-strength--forte'
                    }`}
                  />
                  <span className="pm-strength-label">
                    {novaSenha.length < 6 ? 'Fraca' : novaSenha.length < 10 ? 'Média' : 'Forte'}
                  </span>
                </div>
              )}

              {erro && <p className="pm-msg pm-msg--erro">{erro}</p>}
              {sucesso && <p className="pm-msg pm-msg--sucesso">{sucesso}</p>}

              <button
                id="pm-save-senha-btn"
                className="pm-btn pm-btn--primary"
                onClick={handleSaveSenha}
                disabled={isSaving}
              >
                {isSaving ? 'Salvando...' : 'Alterar senha'}
              </button>
            </div>
          )}
        </div>

        {/* ── Rodapé: Logout ── */}
        <div className="pm-footer">
          {!isLogoutConfirm ? (
            <button
              id="pm-logout-btn"
              className="pm-btn pm-btn--logout"
              onClick={() => setIsLogoutConfirm(true)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              Sair da conta
            </button>
          ) : (
            <div className="pm-logout-confirm" id="pm-logout-confirm-area">
              <p className="pm-logout-confirm-text">Tem certeza que deseja sair?</p>
              <div className="pm-logout-confirm-btns">
                <button
                  id="pm-logout-cancel-btn"
                  className="pm-btn pm-btn--ghost"
                  onClick={() => setIsLogoutConfirm(false)}
                >
                  Cancelar
                </button>
                <button
                  id="pm-logout-confirm-btn"
                  className="pm-btn pm-btn--danger"
                  onClick={handleLogout}
                >
                  Sim, sair
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ProfileModal
