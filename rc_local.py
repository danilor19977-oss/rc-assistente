"""RC local: voz e microfone no seu PC, usando o MESMO cérebro da versão web.

Rodar:  python rc_local.py        (para sair: diga ou digite "sair")
Voz e microfone (opcional):  pip install -r requirements-voz.txt
Sem as bibliotecas de voz, ele funciona por texto.

Seus atalhos pessoais ficam em atalhos_pessoais.json (só no seu PC, o arquivo
não vai para o GitHub). Crie dizendo: criar atalho banco https://meubanco.com.br
"""

import json
import webbrowser
from pathlib import Path

import cerebro

ARQUIVO_ATALHOS = Path(__file__).parent / "atalhos_pessoais.json"
COMANDOS_SAIR = {"sair", "tchau", "encerrar", "desligar"}


# ------------------------------------------------------------ atalhos pessoais
def carregar_atalhos():
    try:
        dados = json.loads(ARQUIVO_ATALHOS.read_text(encoding="utf-8"))
        return dados if isinstance(dados, dict) else {}
    except (OSError, ValueError):
        return {}


def salvar_atalhos(atalhos):
    ARQUIVO_ATALHOS.write_text(
        json.dumps(atalhos, ensure_ascii=False, indent=2), encoding="utf-8")


# ----------------------------------------------------------------------- BOCA
def _escolher_voz_pt(motor):
    try:
        for voz in motor.getProperty("voices"):
            nome = (voz.name or "").lower()
            idioma = str(voz.languages[0]).lower() if voz.languages else ""
            if "portugu" in nome or "pt-br" in idioma or "pt_br" in idioma:
                motor.setProperty("voice", voz.id)
                break
    except Exception:
        pass


def falar(texto):
    """Mostra na tela e fala em voz alta (se o pyttsx3 estiver instalado).
    O motor é criado a cada fala porque no Windows ele trava se reutilizado."""
    print(f"\nRC: {texto}")
    try:
        import pyttsx3

        motor = pyttsx3.init()
        motor.setProperty("rate", 175)
        _escolher_voz_pt(motor)
        motor.say(texto.replace("•", ""))
        motor.runAndWait()
        motor.stop()
    except Exception:
        pass


# --------------------------------------------------------------------- OUVIDO
try:
    import speech_recognition as sr

    _reconhecedor = sr.Recognizer()
    _microfone_ok = True
except Exception:
    _reconhecedor = None
    _microfone_ok = False


def ouvir_por_voz():
    if not _microfone_ok:
        return None
    try:
        with sr.Microphone() as fonte:
            print("\n(Ouvindo... pode falar)")
            _reconhecedor.adjust_for_ambient_noise(fonte, duration=1)
            audio = _reconhecedor.listen(fonte, timeout=12, phrase_time_limit=12)
        return _reconhecedor.recognize_google(audio, language="pt-BR").strip()
    except Exception:
        return None


def ouvir():
    if _microfone_ok:
        texto = ouvir_por_voz()
        if texto:
            print(f"\nVocê (voz): {texto}")
            return texto
        print("\nNão consegui te ouvir. Pode digitar o comando.")
    return input("\nVocê (digite): ").strip()


# ---------------------------------------------------------------------- MÃOS
def executar(acao, atalhos):
    """Faz o que o cérebro pediu. Devolve True se os atalhos mudaram."""
    if not acao:
        return False
    tipo = acao.get("tipo")
    if tipo == "abrir":
        try:
            webbrowser.open(acao["url"])
        except Exception:
            print(f"(Não consegui abrir o navegador. O link é: {acao['url']})")
    elif tipo == "salvar_atalho":
        atalhos[acao["nome"]] = acao["url"]
        return True
    elif tipo == "apagar_atalho":
        atalhos.pop(acao["nome"], None)
        return True
    elif tipo == "limpar":
        print("\n" * 40)
    return False


def main():
    atalhos = carregar_atalhos()
    print("=" * 50)
    print("  RC local - voz e texto")
    print("  Digite 'ajuda' para ver os comandos.")
    print("  Diga ou digite 'sair' para desligar.")
    print("=" * 50)
    falar("RC online, senhor. Como posso ajudar?")

    while True:
        comando = ouvir()
        if not comando:
            continue
        if cerebro.normalizar(comando) in COMANDOS_SAIR:
            falar("Até mais, senhor. Desligando o RC.")
            break
        from datetime import datetime
        resposta = cerebro.processar(comando, datetime.now().isoformat(), atalhos)
        falar(resposta["resposta"])
        if executar(resposta["acao"], atalhos):
            salvar_atalhos(atalhos)


if __name__ == "__main__":
    main()
