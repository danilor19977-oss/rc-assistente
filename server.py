"""Servidor do RC (BACKEND).

Usa só a biblioteca padrão do Python: não precisa instalar nada.
  - GET  /              -> a tela de chat (pasta static/)
  - POST /api/comando   -> recebe {"texto": ...} e devolve a resposta do cérebro
  - GET  /api/saude     -> {"ok": true} (para testar se está no ar)

Rodar no seu PC:   python server.py   e abrir  http://localhost:8000
Na hospedagem, a variável PORT é definida pelo serviço automaticamente.
"""

import json
import mimetypes
import os
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import cerebro

PASTA_ESTATICA = (Path(__file__).parent / "static").resolve()
LIMITE_CORPO = 20_000  # bytes aceitos em um pedido

mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("application/manifest+json", ".webmanifest")

CSP = ("default-src 'self'; img-src 'self' data:; style-src 'self'; "
       "script-src 'self'; connect-src 'self'; manifest-src 'self'; "
       "media-src 'self' blob:; "
       "base-uri 'none'; frame-ancestors 'none'")


class Manipulador(BaseHTTPRequestHandler):
    server_version = "RC/2.0"

    def _enviar(self, codigo, corpo, tipo):
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(corpo)

    def _json(self, codigo, dados):
        corpo = json.dumps(dados, ensure_ascii=False).encode("utf-8")
        self._enviar(codigo, corpo, "application/json; charset=utf-8")

    def do_GET(self):
        caminho = urllib.parse.urlparse(self.path).path
        if caminho == "/api/saude":
            return self._json(200, {"ok": True})
        if caminho == "/":
            caminho = "/index.html"
        if caminho == "/estoque":
            caminho = "/estoque.html"
        if caminho == "/fiado":
            caminho = "/fiado.html"
        if caminho == "/preco":
            caminho = "/preco.html"
        if "\x00" in caminho or "\\" in caminho:
            alvo = PASTA_ESTATICA  # caminho malformado: vira 404
        else:
            alvo = (PASTA_ESTATICA / caminho.lstrip("/")).resolve()
        # só entrega arquivos de dentro da pasta static/
        if PASTA_ESTATICA not in alvo.parents or not alvo.is_file():
            return self._json(404, {"erro": "não encontrado"})
        tipo = mimetypes.guess_type(alvo.name)[0] or "application/octet-stream"
        if tipo.startswith("text/") or tipo.endswith("json"):
            tipo += "; charset=utf-8"
        self._enviar(200, alvo.read_bytes(), tipo)

    # HEAD: usado pela hospedagem e por monitores para ver se o site está no ar.
    do_HEAD = do_GET

    def do_POST(self):
        if urllib.parse.urlparse(self.path).path != "/api/comando":
            return self._json(404, {"erro": "não encontrado"})
        try:
            tamanho = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            tamanho = 0
        if tamanho <= 0 or tamanho > LIMITE_CORPO:
            return self._json(413, {"erro": "pedido inválido ou grande demais"})
        try:
            dados = json.loads(self.rfile.read(tamanho).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return self._json(400, {"erro": "JSON inválido"})
        if not isinstance(dados, dict) or not isinstance(dados.get("texto"), str):
            return self._json(400, {"erro": "faltou o campo 'texto'"})
        resposta = cerebro.processar(dados["texto"], dados.get("agora"),
                                     dados.get("atalhos"))
        self._json(200, resposta)


def main():
    porta = int(os.environ.get("PORT", "8000"))
    # No PC: só o seu computador acessa. Na hospedagem (PORT definida): aberto.
    host = os.environ.get("HOST") or ("0.0.0.0" if "PORT" in os.environ
                                      else "127.0.0.1")
    servidor = ThreadingHTTPServer((host, porta), Manipulador)
    print(f"RC no ar em http://localhost:{porta}  (Ctrl+C para parar)")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nRC desligado.")
    finally:
        servidor.server_close()


if __name__ == "__main__":
    main()
