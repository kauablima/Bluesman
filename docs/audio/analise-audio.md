## 1. Visão Geral da Arquitetura

O módulo de análise de áudio utiliza a biblioteca **Librosa** em conjunto com **NumPy** para transformar formas de onda puras em dados musicais estruturados. 

O pipeline adota uma separação de sinais especializada: **percussão para ritmo** e **harmonia para tonalidade/acordes**.

```mermaid
flowchart TD
    AudioIn["Arquivo de Áudio (MP3/WAV)"] --> Load["librosa.load (Mono, sr=22050 Hz)"]
    Load --> Tuning["Estimativa de Afinação (estimate_tuning)"]
    Load --> HPSS["Separação Harmônico-Percussiva (HPSS)"]
    
    HPSS -->|"Sinal Percussivo (y_perc)"| Onset["Envelope de Força de Onset (Mediana)"]
    Onset --> BPM["Estimativa de Tempo / BPM (Autocorrelação)"]
    
    HPSS -->|"Sinal Harmônico (y_harm)"| Chroma["Chroma CQT (com compensação de Tuning)"]
    
    Chroma --> KK["Método 1: Krumhansl-Kessler (Perfil Tonal)"]
    Chroma --> ChordDetect["Detecção de Acordes (Template Matching)"]
    ChordDetect --> DiatonicVote["Método 2: Votação Harmônica Diatônica"]
    
    KK --> Decision{"Decisão Híbrida"}
    DiatonicVote --> Decision
    
    BPM --> Output["Resultado Estruturado (JSON)"]
    Decision --> Output
```

## 2. Etapas Preliminares de Pré-Processamento

Antes de computar o BPM ou a tonalidade, o áudio passa por três etapas cruciais de higienização do sinal:

### 2.1. Normalização e Reamostragem (`sr=22050 Hz`)
```python
y, sr = librosa.load(str(caminho), sr=22050, mono=True)
```
- **Taxa de amostragem padrão de 22.050 Hz**: Cobre frequências sonoras de até ~11 kHz (teorema de Nyquist), mais do que suficiente para harmonia e ritmo musical humano, reduzindo o custo computacional e o consumo de memória pela metade em relação a 44,1 kHz.
- **Canal Mono**: Consolida canais estéreo para eliminar variações de fase entre canais esquerdo e direito.

### 2.2. Compensação de Afinação Dinâmica (`estimate_tuning`)
```python
tuning = float(librosa.estimate_tuning(y=y, sr=sr))
```
- **Problema**: Músicas gravadas em afinações alternativas (ex: A4 = 432 Hz), instrumentos ligeiramente desafinados ou fitas analógicas causam desvio de frequência.
- **Solução**: Calcula a fração de semitom necessária para alinhar os bins dos espectrogramas com as frequências reais dos instrumentos gravados. Esse desvio (`tuning`) é repassado diretamente para a transformada Constant-Q (CQT).

### 2.3. Separação Harmônico-Percussiva (HPSS)
```python
y_harm, y_perc = librosa.effects.hpss(y)
```
O algoritmo HPSS (*Harmonic-Percussive Source Separation*) divide o espectrograma em:
1. `y_perc` (**Percussivo**): Elementos com transientes verticais rápidos no tempo (bateria, percussão, ataques de palhetada).
2. `y_harm` (**Harmônico**): Elementos contínuos e horizontais em frequência (cordas, voz, piano, pads).

> **Por que isso é crítico?**
> - Se a bateria for mantida na análise de tom, pratos e caixas geram ruído de alta frequência que distorce o cromagrama.
> - Se a ressonância de acordes for mantida na análise de BPM, a detecção de batidas perde precisão temporal.


## 3. Como Funciona a Análise de BPM (Andamento)

A detecção de BPM no Bluesman é realizada em [`analisar_audio`] com foco total em ataques rítmicos limpos.

### 3.1. Envelope de Força de Início (`onset_strength`)
```python
onset_env = librosa.onset.onset_strength(y=y_perc, sr=sr, aggregate=np.median)
```
- Aplica a análise exclusivamente ao sinal percussivo `y_perc`.
- Mede o aumento abrupto de energia espectral em cada instante de tempo.
- O uso de `aggregate=np.median` atua como um filtro passa-baixa estatístico que reduz ruídos randômicos e ressalta apenas batidas e ataques rítmicos consistentes.

### 3.2. Estimativa de Periodicidade e Prevenção de Oitava de Tempo (`librosa.feature.tempo`)
```python
tempo = librosa.feature.tempo(
    onset_envelope=onset_env, 
    sr=sr,
    start_bpm=120.0, 
    ac_size=8.0,
)
bpm = float(np.atleast_1d(tempo)[0])
```

- **Autocorrelação Espectral (`ac_size=8.0`)**: Analisa a repetição rítmica em janelas temporais de 8 segundos para extrair os intervalos de pulsação mais consistentes.
- **Prevenção de Erros de Oitava (`start_bpm=120.0`)**: Um dos erros mais comuns de algoritmos de BPM é o "octave error" (detectar a metade ou o dobro do andamento real, como marcar 60 BPM ou 240 BPM para uma faixa de 120 BPM). O parâmetro `start_bpm=120.0` estabelece uma curva de probabilidade gaussiana preliminar centrada em andamentos usuais da música ocidental (60–180 BPM).


## 4. Como Funciona a Análise de Tom (Tonalidade)

A identificação de tonalidade no Bluesman adota uma **estratégia híbrida de dupla validação**, garantindo precisão mesmo em arranjos densos ou músicas reais complexas.

### 4.1. Extração do Cromagrama via Constant-Q (`chroma_cqt`)
Em vez de usar STFT simples (FFT), o sistema utiliza a **Transformada Constant-Q (CQT)**:
- A CQT possui resolução de frequência logarítmica compatível com a escala musical temperada humana.
- Agrupa todas as frequências da música nos 12 semitons diatônicos da oitava:
  $$\text{Dó, Dó\#, Ré, Ré\#, Mi, Fá, Fá\#, Sol, Sol\#, Lá, Lá\#, Si}$$
- Corrige o alinhamento de frequência injetando o parâmetro `tuning` calculado previamente.


### 4.2. Método 1: Correlação de Perfis Krumhansl-Kessler (`_detectar_tom`)

Implementado em [`_kk_score`] e [`_detectar_tom`]:

1. **Perfis Psicoacústicos Padrão**:
   Utilizam-se as distribuições empíricas de Krumhansl-Kessler, que refletem a estabilidade perceptual de cada grau da escala (ex.: Tônica e Quinta possuem maior peso):
   ```python
   _KK_MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
   _KK_MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
   ```

2. **Vetor de Energia Média Global**:
   Calcula-se o vetor de 12 dimensões com a média de intensidade de cada nota ao longo de toda a música:
   ```python
   energia = chroma.mean(axis=1)
   ```

3. **Correlação de Pearson com Rotação Circular**:
   O vetor de energia é rotacionado ciclicamente 12 vezes (`np.roll(energia, -shift)`). Para cada deslocamento, calcula-se a correlação linear de Pearson contra os perfis Maior e Menor:
   ```python
   corr_major = float(np.corrcoef(perfil_rotado, _KK_MAJOR)[0, 1])
   corr_minor = float(np.corrcoef(perfil_rotado, _KK_MINOR)[0, 1])
   ```
   A combinação (nota + modo maior/menor) que apresentar a maior correlação estatística é o candidato `tom_kk`.


### 4.3. Método 2: Votação Harmônica Diatônica por Acordes (`_tom_por_votacao`)

Embora o algoritmo Krumhansl-Kessler seja eficiente, ele pode confundir tons vizinhos no ciclo de quintas ou relativos (ex.: confundir *Lá menor* com *Dó Maior* por compartilharem as mesmas notas). Para sanar isso, o Bluesman analisa a **progressão harmônica real**.

Implementado em [`_tom_por_votacao`]:

1. **Reconhecimento de Acordes por Frame (`_detectar_acordes`)**:
   - Compara cada fatia de tempo (hop de ~0,5s) contra **24 vetores-template** (12 tríades maiores e 12 tríades menores) via produto escalar normalizado (similaridade de cosseno):
     - Acordes maiores: fundamental, 3ª maior (+4 semitons) e 5ª justa (+7 semitons).
     - Acordes menores: fundamental, 3ª menor (+3 semitons) e 5ª justa (+7 semitons).
2. **Identificação das Raízes Principais**:
   - Conta a frequência de ocorrência de cada acorde e ranqueia as 3 fundamentais mais recorrentes da música.
3. **Avaliação do Suporte Harmônico Diatônico**:
   Para cada raiz candidata, testa-se o encaixe de todos os acordes observados na música dentro do campo harmônico correspondente:

| Modo | Acordes Diatônicos Avaliados |
| :--- | :--- |
| **Maior** | I (Maior), ii (menor), iii (menor), IV (Maior), V (Maior), vi (menor) |
| **Menor** | i (menor), III (Maior), iv (menor), v (menor), V (Maior - dominante harmônica), VI (Maior), VII (Maior) |

4. **Pontuação Agregada**:
   O modo que contiver a maior somatória de ocorrências de seus acordes diatônicos característicos vence a disputa.


### 4.4. Decisão Híbrida

No método principal [`analisar_audio`]:
```python
tom_kk    = _detectar_tom(y_harm, sr, tuning)
acordes   = _detectar_acordes(y_harm, sr, tuning)
tom_votos = _tom_por_votacao(acordes)

if tom_votos is not None:
    tom = tom_votos
else:
    tom = tom_kk
```

- **Preferência pela Votação Funcional**: Se houver acordes suficientes identificados na música, a tonalidade resultante do campo harmônico tem prioridade máxima.
- **Fallback Automático**: Caso a faixa contenha trechos silenciosos, solos monofônicos ou acordes ambíguos, o resultado do perfil Krumhansl-Kessler é assumido como valor seguro.


## 5. Nomenclatura e Convenção Musical

Em conformidade com os requisitos de interface (**RNF07** - Idioma em português):
- As notas utilizam a nomenclatura do solfejo em português com acentuação estrita:
  `["Dó", "Dó#", "Ré", "Ré#", "Mi", "Fá", "Fá#", "Sol", "Sol#", "Lá", "Lá#", "Si"]`
- Tonalidades e acordes maiores são expressos pela nota pura (ex: `"Sol"`, `"Dó#"`).
- Tonalidades e acordes menores recebem o sufixo `"m"` (ex: `"Lám"`, `"Mi m"` $\rightarrow$ `"Mim"`).

## 6. Formato de Resposta da API

A função pública [`analisar_audio(caminho)`]retorna um dicionário estruturado:

```json
{
  "tom": "Dó#m",
  "bpm": 118.0,
  "duracao_segundos": 215.45,
  "acordes": [
    {
      "inicio": 0.0,
      "fim": 2.32,
      "acorde": "Dó#m",
      "confiabilidade": 0.8845
    },
    {
      "inicio": 2.32,
      "fim": 4.64,
      "acorde": "Lá",
      "confiabilidade": 0.9120
    }
  ]
}
```

## 7. Scripts de Validação e Testes

Para auditar e verificar o funcionamento da análise em novos áudios:

1. **Validação Manual via Linha de Comando**:
   O script [`validar_analise.py`] permite testar uma faixa e comparar com os valores esperados:
   ```bash
   python apps/api/tests/validar_analise.py caminho/do/audio.mp3 --tom "Dó#m" --bpm 118
   ```

2. **Testes Unitários Automatizados**:
   O arquivo [`test_chord_detection.py`] valida:
   - Construção e normalização dos 24 templates de acordes;
   - Detecção de tons teóricos sem distorção;
   - Agrupamento temporal de frames contínuos.
