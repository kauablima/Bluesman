import axios from 'axios';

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

// (Opcional) Podemos já exportar métodos prontos baseados na rota que criamos
export const authService = {
  login: async (email: string, senha: string) => {
    const response = await api.post('/auth/login', { email, senha });
    return response.data;
  },
  register: async (dadosUsuario: any) => {
    const response = await api.post('/auth/register', dadosUsuario);
    return response.data;
  }
};
