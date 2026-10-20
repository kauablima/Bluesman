"""
Entrada: caminho do arquivo de áudio e o instrumento.
Saída: tom (cifra, ex: "Am"), bpm, duracao_segundos e
       acordes [{inicio, fim, acorde, confiabilidade}].

Delega para service/audio_analysis.py.
"""
from service.audio_analysis import analisar_audio as _analisar


def analisar_audio(caminho: str, instrumento: str) -> dict:
    """
    Wrapper público que mantém a assinatura esperada pelo endpoint e
    pela background task (models/faixa.py).

    O parâmetro `instrumento` é preservado na assinatura por compatibilidade,
    mas não altera o processamento de áudio — a análise harmônica é agnóstica
    ao instrumento na implementação atual.
    """
    return _analisar(caminho)
