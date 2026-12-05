/**
 * Padrão GoF Facade (`ApiFacade`) aplicado neste arquivo para centralizar e simplificar
 * o acesso à API REST sobre a instância Axios `api`.
 *
 * Utilizado em:
 * - apps/web/src/renderer/src/pages/UploadPage.tsx
 * - apps/web/src/renderer/src/pages/DashboardPage.tsx
 * - apps/web/src/renderer/src/pages/ResultadoPage.tsx
 * - apps/web/src/renderer/src/pages/ProfileScreen.tsx
 * - apps/web/src/renderer/src/modal/ProfileModal.tsx
 * - apps/web/src/renderer/src/utils/cancelarTranscricao.ts
 * - apps/web/src/renderer/src/pages/LoginPage.tsx (via alias `authService`)
 * - apps/web/src/renderer/src/pages/RegisterPage.tsx (via alias `authService`)
 */
import axios, { AxiosRequestConfig } from 'axios';

// Cria a instância do Axios com a URL base da nossa API em Python
export const api = axios.create({
  baseURL: 'http://localhost:8000', // URL padrão onde o FastAPI roda localmente
  // timeout: 10000,
  // Sem timeout global: uploads de áudio podem ser grandes e demorar mais que 10s
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor para adicionar o Token JWT em todas as requisições, caso o usuário esteja logado
api.interceptors.request.use(
  (config) => {
    // Você pode pegar o token do localStorage, sessionStorage ou do estado global
    const token = localStorage.getItem('@Bluesman:token');
    
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export const ApiFacade = {
  login: async (email: string, senha: string) => {
    const response = await api.post('/auth/login', { email, senha });
    return response.data;
  },
  register: async (dados: any) => {
    const response = await api.post('/auth/register', dados);
    return response.data;
  },
  obterPerfil: async <T = any>(): Promise<T> => {
    const response = await api.get<T>('/auth/me');
    return response.data;
  },
  atualizarPerfil: async <T = any>(dados: any): Promise<T> => {
    const response = await api.put<T>('/auth/me', dados);
    return response.data;
  },
  listarFaixas: async <T = any>(config?: AxiosRequestConfig): Promise<T> => {
    const response = await api.get<T>('/faixas', config);
    return response.data;
  },
  detalharFaixa: async <T = any>(id: number | string, config?: AxiosRequestConfig): Promise<T> => {
    const response = await api.get<T>(`/faixas/${id}`, config);
    return response.data;
  },
  obterAnalise: async <T = any>(id: number | string): Promise<T> => {
    const response = await api.get<T>(`/faixas/${id}/analise`);
    return response.data;
  },
  enviarAudio: async <T = any>(formData: FormData, config?: AxiosRequestConfig): Promise<T> => {
    const response = await api.post<T>('/faixas/upload', formData, {
      ...config,
      headers: {
        'Content-Type': 'multipart/form-data',
        ...config?.headers,
      },
    });
    return response.data;
  },
  excluirFaixa: async (id: number | string, config?: AxiosRequestConfig): Promise<void> => {
    await api.delete(`/faixas/${id}`, config);
  },
  cancelarFaixa: async (id: number | string, config?: AxiosRequestConfig): Promise<void> => {
    await api.post(`/faixas/${id}/cancelar`, undefined, config);
  },
};

export const authService = ApiFacade;
