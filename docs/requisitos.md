# Especificação Técnica de Requisitos (PRD) - Bluesman

Este documento descreve os requisitos funcionais, não funcionais, regras de negócio e a arquitetura técnica para a implementação do sistema **Bluesman**, uma aplicação desktop focada na transcrição automática de áudios musicais para cifras.

## 1. Visão Geral do Sistema (Bluesman)

> O Bluesman é um sistema voltado para músicos que visa automatizar e economizar o tempo gasto na transcrição de músicas. O foco da aplicação é receber arquivos de áudio e gerar automaticamente uma transcrição em formato de cifra estruturada por compassos. O projeto destina-se exclusivamente ao ambiente Desktop e oferecerá suporte a instrumentos como piano e violão. Além disso, a aplicação contará com ferramentas auxiliares como um afinador integrado em tempo real.

---

## 2. Stack Técnica

A arquitetura foi definida para rodar exclusivamente em ambiente Desktop, utilizando um monorepo para organizar o frontend e o processamento local.

| Camada | Tecnologia |
| :--- | :--- |
| **Ambiente / Desktop** | Electron |
| **Frontend (Interface)** | React + TypeScript |
| **Backend (Processamento)** | Python (FastAPI) + biblioteca `music21` |
| **Workspace / Monorepo** | pnpm + Turborepo |
| **Armazenamento Local** | SQLite (Recomendado para persistência offline no Desktop) |

---

## 3. Requisitos Funcionais

### 3.1 Autenticação e Perfil do Usuário
- **RF01 - Login:** O sistema deve permitir que o usuário faça login utilizando e-mail e senha cadastrados.
- **RF02 - Cadastro de usuário:** O sistema deve permitir o registro informando nome, e-mail, senha, instrumento principal e o nível de maestria no instrumento.
- **RF03 - Perfil:** O usuário deve possuir um perfil de identificação com seu instrumento principal e nível de proficiência.
- **RF04 - Gerenciamento:** Deve haver uma janela de perfil para alterar e-mail, senha e realizar o logout.

### 3.2 Envio e Configuração da Transcrição
- **RF05 - Upload de áudio:** O sistema deve permitir o carregamento de arquivos de áudio nos formatos WAV e MP3.
- **RF06 - Upload em lote:** O sistema deve permitir o envio simultâneo de até 5 arquivos de áudio.
- **RF07 - Seleção de instrumento:** O usuário deve escolher entre piano e violão para a geração da transcrição.
- **RF08 - Formato de saída:** A transcrição gerada deve ser sempre em formato de cifra (não haverá suporte a partituras nesta etapa).
- **RF20 - Cancelamento:** O usuário deve poder cancelar uma transcrição antes ou durante o seu processamento.

### 3.3 Processamento e Resultado da Transcrição
- **RF09 - Transcrição automática:** O sistema deve gerar a cifra escrita a partir do áudio enviado.
- **RF10 - Metadados:** O sistema deve extrair e exibir o tom da música, o BPM e a duração da faixa.
- **RF11 - Grau de confiabilidade:** O sistema deve exibir um indicador de confiabilidade da transcrição gerada para alertar que o resultado não é perfeito.
- **RF12 - Reprodução:** A cifra deve poder ser reproduzida em áudio (MIDI) utilizando o timbre do instrumento escolhido (piano ou violão).
- **RF13 - Organização visual:** A cifra exibida na tela deve ser separada visualmente por compassos.

### 3.4 Gerenciamento e Acervo
- **RF14 - Histórico:** O sistema deve listar as transcrições realizadas anteriormente pelo usuário.
- **RF15 - Contador:** Exibir a quantidade total de transcrições já feitas.
- **RF16 / RF17 - Exclusão:** Permitir deletar transcrições do acervo, exigindo uma confirmação prévia.
- **RF18 - Exportação e Compartilhamento:** Permitir exportar a cifra para PDF, PNG, JPG ou MusicXML, e compartilhá-la com outros usuários.
- **RF19 - Limites:** Informar a quantidade de transcrições mensais restantes permitidas para o usuário.

### 3.5 Ferramentas Auxiliares e Navegação
- **RF22 - Afinador Integrado:** Disponibilizar um afinador em tempo real via microfone que identifique as notas automaticamente e informe a afinação.
- **RF21 / RF26 - Informações:** Fornecer tutoriais de uso da plataforma e uma página institucional sobre os recursos presentes e futuros.
- **RF23 - Templates:** Disponibilizar diagramas de cifra em branco para download e preenchimento manual.
- **RF24 - Softwares externos:** Indicar plataformas externas de edição e orientar sobre a exportação do Bluesman para elas.
- **RF25 - Navegação:** Permitir retorno fácil às telas anteriores durante o uso do aplicativo.

---

## 4. Requisitos Não Funcionais

- **RNF01 - Usabilidade:** A interface deve ser moderna e intuitiva, rompendo com os padrões datados de softwares antigos de notação musical.
- **RNF02 - Resiliência a ruídos:** O processamento em Python deve manter uma precisão aceitável mesmo ao lidar com gravações imperfeitas (ruídos, gravações de celular).
- **RNF03 - Escalabilidade local:** O aplicativo deve suportar a expansão contínua da biblioteca sem limites rígidos de armazenamento para os arquivos do usuário.
- **RNF04 - Desempenho:** O tempo de processamento não deve exceder 1 minuto para transcrever um áudio de 2 minutos.
- **RNF05 - Feedback visual:** Ações demoradas (como o processamento em Python) devem sempre exibir uma tela de carregamento clara.
- **RNF06 - Fluxo enxuto:** O usuário deve conseguir obter sua transcrição em, no máximo, 10 cliques, utilizando uma interface com pouco texto e comunicação direta.
- **RNF07 - Idioma:** Toda a interface deve estar em português do Brasil.

---

## 5. Regras de Negócio

- **RN01 - Limitação de Instrumentos:** A geração de cifras abrangerá apenas piano e violão. Instrumentos como o baixo não estão no escopo atual por não se adequarem bem ao padrão planejado.
- **RN02 - Alerta de Qualidade:** Se o sistema detectar muito ruído de fundo antes do processamento, deve alertar o usuário sobre o risco de baixa precisão na transcrição final.
- **RN03 - Formato Único:** Como o escopo restringe-se a cifras, o usuário não precisará escolher o formato de saída; o sistema gerará cifras automaticamente ao selecionar piano ou violão.
- **RN04 - Compartilhamento Simples:** O destinatário de uma cifra compartilhada poderá visualizá-la sem precisar reprocessar o áudio original.
- **RN05 - Comunidade:** Dúvidas de usuários com nível de maestria menor devem ser direcionadas especificamente a usuários de nível mais alto, evitando alocações aleatórias.
- **RN06 - Funcionamento Offline (Desktop):** Mesmo sem conexão com a internet, o aplicativo Electron deve garantir o acesso ao acervo de transcrições já processadas e salvas localmente.

---

## 6. Fluxos de Interação (Desktop App)

### 6.1 Fluxo de Transcrição e Processamento

```mermaid
flowchart TD
    A([Usuário acessa a Home]) --> B[Clica em Nova Transcrição]
    B --> C[Seleciona arquivos WAV/MP3 - máx 5]
    C --> D[Seleciona instrumento: Piano ou Violão]
    D --> E{Qualidade do\náudio boa?}
    E -- Ruído detectado --> F[Exibe aviso de possível baixa precisão]
    F --> G
    E -- Áudio limpo --> G[Usuário confirma início]
    G --> H[Tela de Loading - Processando Python/Music21]
    H --> I[Gera Cifra dividida por compassos]
    I --> J([Exibe Resultado: Cifra, BPM, Tom e Confiabilidade])
    J --> K[Usuário pode reproduzir MIDI ou Exportar]
```

### 6.2 Fluxo Offline e Gerenciamento de Acervo (Electron)

```mermaid
flowchart TD
    A([Abre o Aplicativo]) --> B{Conexão com\nInternet?}
    B -- Online --> C[Sincroniza limites de transcrição e dados da comunidade]
    B -- Offline --> D[Inicia em Modo Offline]
    C --> E[Acessa Acervo / Minhas Transcrições]
    D --> E
    E --> F[Seleciona Transcrição Salva]
    F --> G[Visualiza cifra instantaneamente]
    E --> H[Clica em Excluir]
    H --> I{Confirma\nexclusão?}
    I -- Sim --> J[Remove localmente do BD SQLite]
    I -- Não --> E
```
