# Comandos de Instalação — Bluesman

> Sequência completa para configurar o ambiente de desenvolvimento do monorepo Bluesman.
> Stack: **Electron + React + TypeScript** (frontend), **Python + FastAPI + music21** (backend), **pnpm + Turborepo** (monorepo), **SQLite** (persistência local).


## ✅ Pré-requisitos

Certifique-se de ter instalado na sua máquina antes de começar:

- [Node.js](https://nodejs.org/) >= 18.x
- [Python](https://www.python.org/) >= 3.10
- [pnpm](https://pnpm.io/) >= 8.x
- [Git](https://git-scm.com/)


## 1. Instalar o pnpm (caso não tenha)

```powershell
npm install -g pnpm
```


## 2. Inicializar o Monorepo (raiz do projeto)

```powershell
# Na raiz do projeto (Bluesman/)
pnpm init
```

### Instalar o Turborepo como dev dependency na raiz

```powershell
pnpm add -D turbo -w
```


## 3. Configurar o App Web — React + TypeScript + Electron (apps/web)

# 3.1. Cria a base já unindo Electron, Vite, React e TypeScript perfeitamente

    cd apps/web

    pnpm create @quick-start/electron . --template react-ts

    pnpm install

# 3.2. Roteamento (As outras libs do React já vieram no comando acima)
    pnpm add react-router-dom

# 3.3. Audio e MIDI (RF12)
    pnpm add tone @tonejs/midi

# 3.4. Exportação de Arquivos (RF18)
    pnpm add jspdf html2canvas
    pnpm add -D @types/jspdf

# 3.5. Comunicação com a API (Python)
    pnpm add axios

# 3.6. Componentes Visuais
    pnpm add lucide-react framer-motion

## 3.7. Após a instalação, rode: 

    pnpm approve-builds
    
    (aparecerá varias opções de scripts comece precionando a tecla "a" e depois aperte enter/submit)
 





# Está em andamento a configuração do backend

## 4. Configurar o Backend Python — FastAPI + music21 (apps/api)

### 4.1 Entrar na pasta da API

```powershell
cd ../../apps/api
```

### 4.2 Criar o ambiente virtual Python

```powershell
python -m venv .venv
```

### 4.3 Ativar o ambiente virtual

**Windows (PowerShell):**
```powershell
.\.venv\Scripts\Activate.ps1
```

**Windows (CMD):**
```cmd
.venv\Scripts\activate.bat
```

### 4.4 Instalar as dependências Python

```powershell
pip install fastapi
pip install "uvicorn[standard]"
pip install music21
pip install librosa
pip install soundfile
pip install numpy
pip install scipy
pip install python-multipart
pip install pydantic
pip install pydantic-settings
pip install python-dotenv
pip install aiofiles
pip install sqlalchemy
pip install aiosqlite
pip install httpx
```

### 4.5 Gerar o arquivo requirements.txt

```powershell
pip freeze > requirements.txt
```


## 5. Instalar dependências do afinador em tempo real (RF22)

> O afinador usa captura de microfone via `sounddevice` e análise de pitch com `librosa`.

```powershell
pip install sounddevice
pip install crepe
```

> ⚠️ O `crepe` requer TensorFlow. Caso prefira uma alternativa mais leve:

```powershell
pip install aubio
```


## 6. Voltar à raiz e instalar todas as dependências do monorepo

```powershell
cd ../..
pnpm install
```


## 7. Verificar a instalação

### Verificar Node e pnpm

```powershell
node --version
pnpm --version
```

### Verificar Python e pip

```powershell
python --version
pip --version
```

### Verificar se o Turbo está funcionando

```powershell
pnpm turbo --version
```

### Verificar dependências Python instaladas

```powershell
cd apps/api && .\.venv\Scripts\Activate.ps1
pip list
```


## 8. Scripts de execução (desenvolvimento)

### Rodar o backend FastAPI (apps/api)

```powershell
cd apps/api
.\.venv\Scripts\Activate.ps1
uvicorn main:app --reload --port 8000
```

### Rodar o frontend React (apps/web)

```powershell
cd apps/web
pnpm dev
```

### Rodar o Electron com o React em conjunto

```powershell
cd apps/web
pnpm electron:dev
```

### Rodar tudo pelo Turborepo (raiz do projeto)

```powershell
pnpm turbo dev
```


## 📦 Resumo das Dependências

### Frontend (apps/web) — Node/pnpm

| Pacote | Finalidade |
| :--- | :--- |
| `react`, `react-dom` | Interface UI |
| `react-router-dom` | Navegação entre telas |
| `electron` | Container Desktop |
| `electron-builder` | Build do app Desktop |
| `better-sqlite3` | Banco de dados local SQLite |
| `tone`, `@tonejs/midi` | Reprodução MIDI das cifras |
| `jspdf`, `html2canvas` | Exportação PDF/PNG/JPG |
| `axios` | Comunicação com FastAPI |
| `lucide-react` | Ícones da interface |
| `framer-motion` | Animações da UI |
| `turbo` | Orquestração do monorepo |

### Backend (apps/api) — Python/pip

| Pacote | Finalidade |
| :--- | :--- |
| `fastapi` | Framework da API REST |
| `uvicorn` | Servidor ASGI |
| `music21` | Processamento e transcrição musical |
| `librosa` | Análise de áudio e extração de BPM/Tom |
| `soundfile` | Leitura de arquivos WAV/MP3 |
| `numpy`, `scipy` | Cálculos matemáticos de áudio |
| `python-multipart` | Upload de arquivos de áudio |
| `pydantic`, `pydantic-settings` | Validação de dados e configurações |
| `python-dotenv` | Variáveis de ambiente |
| `sqlalchemy`, `aiosqlite` | ORM e persistência SQLite assíncrona |
| `sounddevice` | Captura de microfone (afinador) |
| `aubio` / `crepe` | Detecção de pitch em tempo real |
