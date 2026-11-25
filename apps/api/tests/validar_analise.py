"""
Script de validação manual da análise de áudio.

Uso:
    python tests/validar_analise.py <caminho_do_audio> [--tom TOM_ESPERADO] [--bpm BPM_ESPERADO]

Exemplos:
    python tests/validar_analise.py uploads/my_sweet_lord.mp3 --tom "Dó#m" --bpm 118
    python tests/validar_analise.py uploads/teste.wav
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import argparse
from service.audio_analysis import analisar_audio


def main():
    parser = argparse.ArgumentParser(description="Valida análise de áudio")
    parser.add_argument("arquivo", help="Caminho do arquivo de áudio (MP3/WAV)")
    parser.add_argument("--tom", help="Tom esperado (ex: Dó#m, Lám, Sol)")
    parser.add_argument("--bpm", type=float, help="BPM esperado (ex: 118)")
    args = parser.parse_args()

    caminho = Path(args.arquivo)
    if not caminho.exists():
        print(f"❌ Arquivo não encontrado: {caminho}")
        sys.exit(1)

    print(f"🎵 Analisando: {caminho.name}")
    print("   Aguarde...\n")

    resultado = analisar_audio(str(caminho))

    # --- Tom ---
    tom = resultado["tom"]
    if args.tom:
        ok = "✅" if tom == args.tom else "❌"
        print(f"   Tom detectado:  {tom}  (esperado: {args.tom}) {ok}")
    else:
        print(f"   Tom detectado:  {tom}")

    # --- BPM ---
    bpm = resultado["bpm"]
    if args.bpm:
        diff = abs(bpm - args.bpm)
        ok = "✅" if diff <= 5 else ("⚠️  (±{:.1f})".format(diff) if diff <= 15 else "❌ (±{:.1f})".format(diff))
        print(f"   BPM detectado:  {bpm:.1f}  (esperado: {args.bpm:.1f}) {ok}")
    else:
        print(f"   BPM detectado:  {bpm:.1f}")

    # --- Duração ---
    print(f"   Duração:        {resultado['duracao_segundos']:.1f}s")

    # --- Acordes ---
    acordes = resultado["acordes"]
    print(f"\n   Acordes detectados: {len(acordes)} segmentos")
    print(f"   {'Início':>8}  {'Fim':>8}  {'Acorde':<10}  {'Confiança':>10}")
    print(f"   {'─'*8}  {'─'*8}  {'─'*10}  {'─'*10}")

    for seg in acordes[:20]:  # Mostra os primeiros 20
        conf_bar = "█" * int(seg["confiabilidade"] * 10)
        print(
            f"   {seg['inicio']:>7.1f}s  {seg['fim']:>7.1f}s  {seg['acorde']:<10}  "
            f"{seg['confiabilidade']:.2f} {conf_bar}"
        )

    if len(acordes) > 20:
        print(f"   ... e mais {len(acordes) - 20} segmentos")

    # --- Resumo de acordes únicos ---
    from collections import Counter
    contagem = Counter(seg["acorde"] for seg in acordes)
    print(f"\n   Acordes mais frequentes:")
    for acorde, qtd in contagem.most_common(8):
        print(f"      {acorde:<10} → {qtd}x")


if __name__ == "__main__":
    main()
