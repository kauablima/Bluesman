// Utiliza o padrão GoF Facade (`ApiFacade` de `service/api.ts`) para centralizar chamadas à API.
import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ApiFacade } from '../service/api';
import logo from '../assets/logo.png';
import '../assets/dashboard.css';
import { ProfileModal } from '../modal/ProfileModal';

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
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const recarregarPerfil = async () => {
    try {
      const [user, faixas] = await Promise.all([
        ApiFacade.obterPerfil<UserProfile>(),
        ApiFacade.listarFaixas<unknown[]>()
      ]);
      setProfile(user);
      setFaixasCount(faixas.length);
    } catch (error) {
      console.error('Erro ao buscar dados do perfil:', error);
    }
  };

  useEffect(() => {
    recarregarPerfil();
  }, []);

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
            <span className="profile-setting-value">{profile?.email || '...'}</span>
          </div>
          <div className="profile-setting-row" style={{ width: '100%' }}>
            <span>Senha</span>
            {/* Botão "Alterar" abre o ProfileModal (RF04) */}
            <button
              id="profile-alterar-btn"
              className="profile-action-btn"
              onClick={() => setIsProfileModalOpen(true)}
            >
              Alterar
            </button>
          </div>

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

        {/* ProfileModal — alterar e-mail e senha (RF04) */}
        <ProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => {
            setIsProfileModalOpen(false);
            recarregarPerfil(); // atualiza o e-mail exibido após fechar
          }}
        />
      </main>
    </div>
  );
};

export default ProfileScreen;


interface UserProfile {
  id_usuario: number;
  nome: string;
  email: string;
  instrumento_principal: string;
  nivel_maestria: string;
}


