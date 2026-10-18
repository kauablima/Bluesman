def analisar_audio(caminho: str, instrumento: str) -> dict:
    """
    Contrato combinado com o Kauã (cards 24 e 28).
    Entrada: caminho do arquivo de áudio e o instrumento.
    Saída: tom (em letra, ex: "Am"), bpm, duracao_segundos e acordes
    [{"inicio": s, "fim": s, "acorde": "Am"}].
    Por enquanto devolvendo dados fixos, só para destravar o endpoint e a tela.
    """
    return {
        "tom": "Am",
        "bpm": 90.0,
        "duracao_segundos": 12.0,
        "acordes": [
            {"inicio": 0.0, "fim": 3.0, "acorde": "Am"},
            {"inicio": 3.0, "fim": 6.0, "acorde": "F"},
            {"inicio": 6.0, "fim": 9.0, "acorde": "C"},
            {"inicio": 9.0, "fim": 12.0, "acorde": "G"},
        ],
    }
