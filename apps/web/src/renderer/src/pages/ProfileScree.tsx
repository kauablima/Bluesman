import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../service/api';
import logo from '../assets/logo.png';
import '../assets/dashboard.css';

interface UserProfile {
  id_usuario: number;
  nome: string;
  email: string;
  instrumento_principal: string;
  nivel_maestria: string;
}

export const ProfileScreen: React.FC = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [faixasCount, setFaixasCount] = useState<number>(0);
  const [isEditing, setIsEditing] = useState(false);
  const [editEmail, setEditEmail] = useState('');
  const [editSenha, setEditSenha] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [erro, setErro] = useState('');
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [userRes, faixasRes] = await Promise.all([
          api.get('/auth/me'),
          api.get('/faixas')
        ]);
        setProfile(userRes.data);
        setEditEmail(userRes.data.email);
        setFaixasCount(faixasRes.data.length);
      } catch (error) {
        console.error('Erro ao buscar dados do perfil:', error);
      }
    };
    fetchData();
  }, []);

  const handleSaveProfile = async () => {
    setIsSaving(true);
    setErro('');
    try {
      const payload: any = {};
      if (editEmail !== profile?.email) payload.email = editEmail;
      if (editSenha.trim() !== '') payload.senha = editSenha;
      if (Object.keys(payload).length > 0) {
        const res = await api.put('/auth/me', payload);
        setProfile(res.data);
      }
      setIsEditing(false);
      setEditSenha('');
    } catch (e: any) {
      const detail = e.response?.data?.detail;
      setErro(typeof detail === 'string' ? detail : 'Erro ao atualizar perfil.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('@Bluesman:token');
    navigate('/');
  };

  return (
    <div className="dashboard-container">
      {/* BARRA LATERAL (SIDEBAR) */}
      <aside className="sidebar">
        <img src={logo} alt="Bluesman Logo" className="sidebar-logo" />

        <nav className="sidebar-menu">
          <Link to="/dashboard" style={{ textDecoration: 'none' }}>
            <div className="menu-item" style={{ color: 'var(--color-cinza-claro)' }}>
              <svg className="menu-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M9 18V5l12-2v13"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <circle cx="6" cy="18" r="3" fill="currentColor" />
                <circle cx="18" cy="16" r="3" fill="currentColor" />
              </svg>
              Partituras
            </div>
          </Link>

          <Link to="/saiba-mais" style={{ textDecoration: 'none' }}>
            <div className="menu-item" style={{ color: 'var(--color-cinza-claro)' }}>
              <svg className="menu-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" fill="none" />
                <path d="M12 11v6M12 7.5v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Saiba mais
            </div>
          </Link>
        </nav>

        {/* Perfil no rodapé da sidebar */}
        <div className="user-profile" style={{ marginTop: 'auto' }}>
          <div className="avatar"></div>
          <span className="user-name">{profile?.nome || 'Usuário'}</span>
        </div>
      </aside>

      {/* CONTEÚDO PRINCIPAL DE CONFIGURAÇÕES DE CONTA */}
      <main className="dashboard-main" style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', paddingTop: '40px' }}>
        
        {/* Título Principal */}
        <h1 className="profile-title-main" style={{ position: 'relative', left: '0', top: '0', marginBottom: '24px', width: '100%', textAlign: 'left' }}>Configurações de Conta</h1>

        {/* Avatar Grande Vazio */}
        <div className="profile-avatar-large" style={{ position: 'relative', left: '0', transform: 'none', marginBottom: '16px', width: '90px', height: '90px', backgroundColor: '#2C2C2C', borderRadius: '50%' }}>
        </div>

        {/* Nome e Instrumento */}
        <div className="profile-info-group" style={{ position: 'relative', left: '0', transform: 'none', marginBottom: '20px' }}>
          <h2 className="profile-username">{profile?.nome || 'Carregando...'}</h2>
          <p className="profile-instrument" style={{ textTransform: 'capitalize' }}>
            {profile?.instrumento_principal || 'Instrumento'} • {profile?.nivel_maestria || 'Nível'}
          </p>
        </div>

        {/* Badge de Transcrições */}
        <div className="profile-badge" style={{ position: 'relative', left: '0', transform: 'none', marginBottom: '32px' }}>
          <span className="profile-badge-number">{faixasCount}</span>
          <span className="profile-badge-label">Transcrições feitas</span>
        </div>

        {/* Lista de Configurações */}
        <div className="profile-settings-list" style={{ position: 'relative', left: '0', transform: 'none', width: '100%', maxWidth: '600px' }}>
          <div className="profile-setting-row" style={{ width: '100%' }}>
            <span>Plano Atual</span>
            <span className="profile-setting-value">Gratuito <button className="profile-action-btn">Gerenciar</button></span>
          </div>
          <div className="profile-setting-row" style={{ width: '100%' }}>
            <span>Número de créditos</span>
            <span className="profile-setting-value">5 créditos <button className="profile-action-btn">Adicionar</button></span>
          </div>
          <div className="profile-setting-row" style={{ width: '100%' }}>
            <span>E-mail</span>
            {isEditing ? (
              <input 
                type="email" 
                className="profile-edit-input" 
                value={editEmail} 
                onChange={(e) => setEditEmail(e.target.value)} 
              />
            ) : (
              <span className="profile-setting-value">{profile?.email || '...'}</span>
            )}
          </div>
          <div className="profile-setting-row" style={{ width: '100%' }}>
            <span>Senha</span>
            {isEditing ? (
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <input 
                  type="password" 
                  className="profile-edit-input" 
                  placeholder="Nova senha (opcional)" 
                  value={editSenha} 
                  onChange={(e) => setEditSenha(e.target.value)} 
                />
                <button className="profile-action-btn" onClick={() => { setIsEditing(false); setErro(''); }} disabled={isSaving}>Cancelar</button>
                <button className="profile-action-btn" style={{ fontWeight: 'bold' }} onClick={handleSaveProfile} disabled={isSaving}>
                  {isSaving ? 'A salvar...' : 'Salvar'}
                </button>
              </div>
            ) : (
              <button className="profile-action-btn" onClick={() => setIsEditing(true)}>Alterar</button>
            )}
          </div>
          
          {erro && <div className="profile-setting-row" style={{ color: '#FF3B30', fontSize: '14px', justifyContent: 'flex-end', width: '100%' }}>{erro}</div>}

          <div style={{ marginTop: '12px' }}>
            <button type="button" className="profile-logout-btn" onClick={() => setIsLogoutModalOpen(true)}>
              Sair
            </button>
          </div>
        </div>

        {/* Modal de Logout */}
        {isLogoutModalOpen && (
          <div className="profile-modal-backdrop" onClick={() => setIsLogoutModalOpen(false)}>
            <div className="profile-modal-window" onClick={(e) => e.stopPropagation()}>
              <h3 className="profile-modal-title">Tem certeza de que deseja sair?</h3>
              <div className="profile-modal-actions">
                <button type="button" className="profile-modal-btn profile-modal-btn-cancel" onClick={() => setIsLogoutModalOpen(false)}>
                  Não
                </button>
                <button type="button" className="profile-modal-btn profile-modal-btn-confirm" onClick={handleLogout}>
                  Sim, fazer logout
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default ProfileScreen;
