"""CÉREBRO do RC.

Recebe o texto de um comando e devolve um dicionário:
    {"resposta": "texto para mostrar/falar", "acao": None ou {...}}

A "ação" é o que as MÃOS devem fazer (abrir um site, salvar um atalho...).
Quem executa a ação é o frontend (no navegador) ou o rc_local.py (no PC).
O cérebro NÃO tem nenhum link pessoal: seus atalhos ficam só no seu
navegador (versão web) ou no arquivo atalhos_pessoais.json (versão local).
"""

import ast
import datetime
import operator
import re
import unicodedata
import urllib.parse

# Sites conhecidos (todos públicos). "abrir <nome>" procura aqui.
SITES = {
    "google": "https://www.google.com",
    "youtube": "https://www.youtube.com",
    "gmail": "https://mail.google.com",
    "github": "https://github.com",
    "wikipedia": "https://pt.wikipedia.org",
    "whatsapp": "https://web.whatsapp.com",
    "mapas": "https://www.google.com/maps",
    "google maps": "https://www.google.com/maps",
    "maps": "https://www.google.com/maps",
    "linkedin": "https://www.linkedin.com",
    "instagram": "https://www.instagram.com",
    "facebook": "https://www.facebook.com",
    "twitter": "https://x.com",
    "x": "https://x.com",
    "netflix": "https://www.netflix.com",
    "spotify": "https://open.spotify.com",
    "claude": "https://claude.ai",
    "drive": "https://drive.google.com",
    "google drive": "https://drive.google.com",
    "agenda": "https://calendar.google.com",
    "google agenda": "https://calendar.google.com",
    "tradutor": "https://translate.google.com",
    "noticias": "https://news.google.com",
    "g1": "https://g1.globo.com",
    "mercado livre": "https://www.mercadolivre.com.br",
    "amazon": "https://www.amazon.com.br",
    "estoque": "/estoque",  # página do próprio RC (controle de estoque)
    "fiado": "/fiado",  # página do próprio RC (controle de fiado)
    "preco certo": "/preco",  # página do próprio RC (precificação)
    "preco": "/preco",
}

DIAS = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira",
        "sexta-feira", "sábado", "domingo"]
MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
         "agosto", "setembro", "outubro", "novembro", "dezembro"]

AJUDA = (
    "Eu sei fazer isto por enquanto:\n"
    "• que horas são / que dia é hoje\n"
    "• abrir youtube, abrir github... ou qualquer site: abrir globo.com\n"
    "• pesquisar <assunto> (Google)\n"
    "• tocar <música ou vídeo> (YouTube)\n"
    "• mapa de <lugar> / como chegar em <lugar>\n"
    "• quanto é 15 vezes 8 (calculadora)\n"
    "• criar atalho <nome> <link> / meus atalhos / apagar atalho <nome>\n"
    "• estoque (controle de estoque, com alerta de item acabando e validade)\n"
    "• fiado (controle de fiado, com saldo por cliente e alerta de atraso)\n"
    "• preço certo (custo e preço de venda de bolo, marmita, artesanato...)\n"
    "• limpar (limpa a conversa)"
)

_DOMINIO = re.compile(
    r"^(?:https?://)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$", re.I)
_PALAVRAS_SOLTAS = {"o", "a", "os", "as", "no", "na", "site", "pagina",
                    "pro", "para"}

# Prefixos de comandos (já sem acento e minúsculos). Os maiores vêm primeiro.
_PREFIXOS_ABRIR = ["abrir", "abra", "ir para", "va para", "vai para",
                   "acessar", "acesse", "entrar no", "entrar na", "entrar em",
                   "navegar para"]
_PREFIXOS_YOUTUBE = ["pesquisar no youtube", "buscar no youtube",
                     "procurar no youtube", "tocar", "toque", "assistir",
                     "assista", "video de", "videos de", "videos sobre"]
_PREFIXOS_MAPA = ["como chegar em", "como chegar no", "como chegar na",
                  "como chegar a", "onde fica", "mapa de", "mapa do",
                  "mapa da", "rota para"]
_PREFIXOS_PESQUISA = ["pesquisar por", "procurar por", "buscar por",
                      "pesquisar", "pesquise", "pesquisa", "procurar",
                      "procure", "buscar", "busque"]


# ---------------------------------------------------------------- utilidades

def _sem_acento(texto):
    return "".join(c for c in unicodedata.normalize("NFD", texto)
                   if unicodedata.category(c) != "Mn")


def normalizar(texto):
    """minúsculo, sem acento, sem espaços repetidos e sem pontuação final."""
    t = _sem_acento(texto.lower())
    return re.sub(r"\s+", " ", t).strip(" .!?,;")


def url_valida(url):
    """Só aceita http/https (bloqueia javascript:, file: etc.)."""
    if not isinstance(url, str) or len(url) > 500:
        return False
    try:
        p = urllib.parse.urlparse(url)
    except ValueError:
        return False
    return p.scheme in ("http", "https") and bool(p.netloc) and "." in p.netloc


def _com_https(texto):
    return texto if re.match(r"^https?://", texto, re.I) else "https://" + texto


def _limpar_atalhos(brutos):
    saida = {}
    if isinstance(brutos, dict):
        for nome, url in list(brutos.items())[:50]:
            if isinstance(nome, str) and url_valida(url):
                saida[normalizar(nome)] = url
    return saida


def _resto_apos(prefixos, texto):
    """Se o texto começa com um dos prefixos, devolve o que vem depois
    (com a grafia original). Senão devolve None."""
    limpo = re.sub(r"\s+", " ", texto).strip()
    sem = _sem_acento(limpo.lower())
    for p in sorted(prefixos, key=len, reverse=True):
        if sem == p:
            return ""
        if sem.startswith(p + " "):
            return limpo[len(p):].strip()
    return None


def _resposta(texto, acao=None):
    return {"resposta": texto, "acao": acao}


def _abrir(nome, url):
    return {"tipo": "abrir", "nome": nome, "url": url}


def _data_hora(agora):
    if isinstance(agora, str):
        try:
            return datetime.datetime.fromisoformat(agora[:19])
        except ValueError:
            pass
    return datetime.datetime.now()


# --------------------------------------------------------- abrir qualquer site

def resolver_destino(alvo, atalhos):
    """Descobre o endereço de 'abrir <alvo>'. Devolve (nome, url) ou None."""
    palavras = alvo.strip().split()
    while palavras and normalizar(palavras[0]) in _PALAVRAS_SOLTAS:
        palavras.pop(0)
    limpo = " ".join(palavras)
    n = normalizar(limpo)
    if not n:
        return None

    if n in atalhos:                      # 1) seus atalhos pessoais
        return limpo, atalhos[n]
    if n in SITES:                        # 2) sites conhecidos
        return limpo, SITES[n]
    if " " not in limpo and _DOMINIO.match(limpo):   # 3) digitou o endereço
        return limpo, _com_https(limpo)
    # 4) por voz: "globo ponto com" vira globo.com
    falado = n.replace(" ponto ", ".")
    if " " not in falado and _DOMINIO.match(falado):
        return falado, _com_https(falado)
    return None


# ------------------------------------------------------------- calculadora

_OPERADORES = {
    ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
    ast.Div: operator.truediv, ast.Pow: operator.pow,
    ast.USub: operator.neg, ast.UAdd: operator.pos,
}


def _avaliar(no):
    """Avalia só números e contas básicas (nada de eval perigoso)."""
    if isinstance(no, ast.Expression):
        return _avaliar(no.body)
    if (isinstance(no, ast.Constant) and isinstance(no.value, (int, float))
            and not isinstance(no.value, bool)):
        return no.value
    if isinstance(no, ast.BinOp) and type(no.op) in _OPERADORES:
        a, b = _avaliar(no.left), _avaliar(no.right)
        if isinstance(no.op, ast.Pow) and (abs(b) > 100 or abs(a) > 1e6):
            raise ValueError("conta grande demais")
        return _OPERADORES[type(no.op)](a, b)
    if isinstance(no, ast.UnaryOp) and type(no.op) in _OPERADORES:
        return _OPERADORES[type(no.op)](_avaliar(no.operand))
    raise ValueError("expressão inválida")


def _formatar_numero(x):
    if isinstance(x, float) and x.is_integer():
        x = int(x)
    if isinstance(x, float):
        return f"{x:.6f}".rstrip("0").rstrip(".").replace(".", ",")
    return str(x)


def _calcular(n):
    """n já normalizado. Devolve texto do resultado, ou None se não for conta."""
    prefixo = re.match(
        r"^(?:quanto (?:e|da|fica|vale|sera)|calcul(?:ar|e)|resolva|"
        r"qual e o (?:resultado|valor) de|resultado de)\s+(.*)$", n)
    expr = prefixo.group(1) if prefixo else n
    if not re.search(r"\d", expr) or len(expr) > 80:
        return None
    t = expr.replace(",", ".")
    t = re.sub(r"(\d)\s*x\s*(\d)", r"\1*\2", t)
    for palavra, simbolo in (("multiplicado por", "*"), ("dividido por", "/"),
                             ("elevado a", "**"), ("ao quadrado", "**2"),
                             ("ao cubo", "**3"), ("mais", "+"),
                             ("menos", "-"), ("vezes", "*"), ("sobre", "/")):
        t = re.sub(rf"\b{re.escape(palavra)}\b", f" {simbolo} ", t)
    if not re.fullmatch(r"[0-9+\-*/().\s]+", t) or not re.search(r"[+\-*/]", t):
        return None
    try:
        valor = _avaliar(ast.parse(t.strip(), mode="eval"))
    except ZeroDivisionError:
        return "Não dá para dividir por zero, senhor."
    except (ValueError, SyntaxError, OverflowError, RecursionError):
        return None
    return f"O resultado é {_formatar_numero(valor)}."


# --------------------------------------------------------------- o cérebro

def processar(texto, agora=None, atalhos=None):
    """Entende o comando e devolve {"resposta": ..., "acao": ...}."""
    if not isinstance(texto, str) or not texto.strip():
        return _resposta("Não ouvi nada, senhor. Pode repetir?")
    texto = texto.strip()[:300]
    atalhos = _limpar_atalhos(atalhos)
    n = normalizar(texto)

    if n in ("limpar", "limpar conversa", "limpar tela"):
        return _resposta("Conversa limpa.", {"tipo": "limpar"})

    if n in ("oi", "ola", "bom dia", "boa tarde", "boa noite", "e ai",
             "jarvis", "rc", "r c", "erre ce"):
        return _resposta("Olá, senhor. Em que posso ajudar? "
                         "Diga 'ajuda' para ver o que eu sei fazer.")

    if n in ("ajuda", "help", "o que voce sabe fazer", "comandos"):
        return _resposta(AJUDA)

    if n in ("obrigado", "obrigada", "valeu"):
        return _resposta("Por nada, senhor.")

    # --- controle de estoque (página do próprio RC)
    if n in ("estoque", "controle de estoque", "meu estoque",
             "abrir estoque", "abrir o estoque", "abrir meu estoque",
             "ver estoque", "ver o estoque", "ver meu estoque",
             "mostrar estoque", "mostrar o estoque",
             "estoque de produtos"):
        return _resposta("Abrindo o controle de estoque, senhor.",
                         _abrir("o estoque", "/estoque"))

    # --- controle de fiado (página do próprio RC)
    if n in ("fiado", "fiado certo", "controle de fiado", "meu fiado",
             "abrir fiado", "abrir o fiado", "abrir meu fiado",
             "ver fiado", "ver o fiado", "ver meu fiado",
             "mostrar fiado", "mostrar o fiado",
             "caderneta", "abrir caderneta"):
        return _resposta("Abrindo o Fiado Certo, senhor.",
                         _abrir("o fiado", "/fiado"))

    # --- preço certo (página do próprio RC)
    if n in ("preco certo", "preco", "precificacao", "meu preco certo",
             "abrir preco certo", "abrir o preco certo",
             "abrir meu preco certo", "ver preco certo",
             "mostrar preco certo", "calcular preco", "custo e lucro"):
        return _resposta("Abrindo o Preço Certo, senhor.",
                         _abrir("o preço certo", "/preco"))

    # --- atalhos pessoais (ficam só com você, nunca no código)
    m = re.match(r"^(?:criar|salvar|novo|adicionar)\s+atalho\s+(\S+)\s+(\S+)$",
                 texto, re.I)
    if m:
        nome, url = normalizar(m.group(1)), _com_https(m.group(2))
        if not nome or len(nome) > 30 or not url_valida(url):
            return _resposta("Esse atalho não é válido, senhor. Exemplo: "
                             "criar atalho banco https://meubanco.com.br")
        return _resposta(f"Atalho '{nome}' salvo. Agora é só dizer: abrir {nome}.",
                         {"tipo": "salvar_atalho", "nome": nome, "url": url})

    m = re.match(r"^(?:apagar|remover|excluir|deletar)\s+atalho\s+(.+)$", n)
    if m:
        nome = m.group(1).strip()
        if nome not in atalhos:
            return _resposta(f"Não encontrei o atalho '{nome}', senhor.")
        return _resposta(f"Atalho '{nome}' apagado.",
                         {"tipo": "apagar_atalho", "nome": nome})

    if n in ("meus atalhos", "listar atalhos", "quais atalhos",
             "quais sao meus atalhos", "atalhos"):
        if not atalhos:
            return _resposta("Você ainda não tem atalhos. Crie um assim: "
                             "criar atalho banco https://meubanco.com.br")
        return _resposta("Seus atalhos:\n" + "\n".join(f"• {k}" for k in atalhos))

    # --- hora, data, identidade
    if re.search(r"\bque horas?\b|\bhoras? (?:sao|atual)\b|\bhora certa\b", n):
        d = _data_hora(agora)
        if d.minute == 0:
            return _resposta(f"Agora são {d.hour} horas em ponto.")
        return _resposta(f"Agora são {d.hour} horas e {d.minute} minutos.")

    if re.search(r"\bque dia\b|\bdata de hoje\b|\bdia da semana\b|"
                 r"\bqual a data\b|\bem que dia estamos\b", n):
        d = _data_hora(agora)
        return _resposta(f"Hoje é {DIAS[d.weekday()]}, {d.day} de "
                         f"{MESES[d.month - 1]} de {d.year}.")

    if re.search(r"quem (?:e|eh) voce|quem criou voce|qual (?:e )?seu nome", n):
        return _resposta("Eu sou o RC, seu assistente pessoal. Fui criado "
                         "com você em Python e ainda estou aprendendo.")

    # --- abrir qualquer site
    alvo = _resto_apos(_PREFIXOS_ABRIR, texto)
    if alvo is not None:
        if not alvo:
            return _resposta("Abrir o quê, senhor? Diga, por exemplo: "
                             "abrir youtube ou abrir globo.com")
        destino = resolver_destino(alvo, atalhos)
        if destino:
            nome, url = destino
            return _resposta(f"Abrindo {nome} para você, senhor.",
                             _abrir(nome, url))
        url = "https://www.google.com/search?q=" + urllib.parse.quote(alvo)
        return _resposta(f"Não conheço '{alvo}', senhor. Vou pesquisar no Google.",
                         _abrir("a pesquisa", url))

    # --- YouTube, mapas, pesquisa
    assunto = _resto_apos(_PREFIXOS_YOUTUBE, texto)
    if assunto is not None:
        if not assunto:
            return _resposta("O que devo procurar no YouTube, senhor?")
        assunto = re.sub(r"^(?:no youtube|musica|a musica)\s+", "", assunto,
                         flags=re.I)
        assunto = re.sub(r"\s+no youtube$", "", assunto, flags=re.I)
        url = ("https://www.youtube.com/results?search_query="
               + urllib.parse.quote(assunto))
        return _resposta(f"Procurando {assunto} no YouTube.",
                         _abrir("o YouTube", url))

    lugar = _resto_apos(_PREFIXOS_MAPA, texto)
    if lugar is not None:
        if not lugar:
            return _resposta("Qual lugar, senhor?")
        url = ("https://www.google.com/maps/search/?api=1&query="
               + urllib.parse.quote(lugar))
        return _resposta(f"Mostrando {lugar} no mapa.", _abrir("o mapa", url))

    assunto = _resto_apos(_PREFIXOS_PESQUISA, texto)
    if assunto is not None:
        if not assunto:
            return _resposta("Pesquisar o quê, senhor? Diga, por exemplo: "
                             "pesquisar Python para iniciantes")
        url = "https://www.google.com/search?q=" + urllib.parse.quote(assunto)
        return _resposta(f"Pesquisando {assunto}.", _abrir("o Google", url))

    # --- calculadora
    resultado = _calcular(n)
    if resultado:
        return _resposta(resultado)

    return _resposta("Não entendi, senhor. Diga 'ajuda' para ver o que eu "
                     "sei fazer.")
