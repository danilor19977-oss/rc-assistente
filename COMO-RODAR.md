# RC v3 — site + app instalável (celular e desktop)

Feito para o Danilo. Agora o RC tem **backend** (`server.py` + `cerebro.py`) e
**frontend** (pasta `static/`), e pode virar app no celular e no computador.

## O que mudou em relação à v2

- **Sem links pessoais no código.** O `abrir github` abre `github.com` (não o seu perfil)
  e o `abrir jobbol` / `abrir gupy` saíram. Seus links agora são **atalhos seus**:
  ```
  criar atalho jobbol https://www.jobbol.com.br/minhas-candidaturas
  criar atalho gupy https://portal.gupy.io
  abrir jobbol
  ```
  No site, os atalhos ficam só no **seu navegador**. No `rc_local.py`, ficam no
  arquivo `atalhos_pessoais.json` (que o `.gitignore` não deixa subir para o GitHub).
- **Abre qualquer site em aba própria:** `abrir globo.com`, `abrir youtube`,
  `abrir globo ponto com` (por voz). Se não conhecer o nome, ele pesquisa no Google.
- **Novos comandos:** `tocar <música>` (YouTube), `mapa de <lugar>`,
  calculadora (`quanto é 15 vezes 8`), `meus atalhos`, `apagar atalho <nome>`, `limpar`.
- **Voz sem instalar nada no site:** o navegador já tem microfone e fala. Por isso
  o PyAudio deixa de ser problema na versão web.
- Só links `http`/`https` são aceitos (bloqueia `javascript:` e `file:`).

## Rodar no seu PC (não precisa instalar nada)

1. Abra a pasta no VS Code e, no terminal:
   ```
   python server.py
   ```
2. Abra **http://localhost:8000** no Chrome ou Edge.
3. Toque no 🎤 e fale, ou digite. Para parar o servidor: `Ctrl+C`.

Testes do cérebro: `python testes.py`

## Versão local com voz (opcional)

`python rc_local.py` — usa o mesmo cérebro, com `pyttsx3` e microfone.
Para ativar a voz: `pip install -r requirements-voz.txt`. Sem isso, funciona por texto.

## Colocar no ar (link para o celular)

O microfone no celular **só funciona em endereço seguro (https)**, então o jeito é
publicar. Exemplo com o Render (tem plano gratuito):

1. Suba esta pasta em um repositório no GitHub.
2. No Render: **New > Web Service**, escolha o repositório.
3. Em **Start Command** coloque: `python server.py` (não precisa de build nem de pacotes).
4. Quando terminar, o Render dá um link `https://....onrender.com`.

(Railway e Fly.io funcionam parecido. No plano gratuito do Render o site "dorme"
quando fica parado e a primeira abertura demora alguns segundos.)

## Instalar como app

- **Android (Chrome):** abra o link > menu ⋮ > **Instalar app** (ou o botão "Instalar app" no topo do RC).
- **iPhone (Safari):** botão Compartilhar > **Adicionar à Tela de Início**.
- **Windows/Mac (Chrome ou Edge):** ícone de instalar na barra de endereço, ou botão "Instalar app".

## Limites que vale conhecer

- O site **não controla o computador** (não abre programas nem arquivos); ele abre
  sites em outra aba. Para isso, só um programa local, como o `rc_local.py`.
- Se o navegador bloquear a nova aba, o RC mostra um botão "Abrir ..." para você tocar.
- Reconhecimento de voz funciona melhor no Chrome/Edge e no Safari recente; no Firefox
  o microfone some e fica só o texto.
- O servidor é feito para uso pessoal. Se for mostrar para muita gente, o próximo passo
  é trocar `server.py` por FastAPI e ligar uma IA como cérebro.

## Arquivos

- `cerebro.py` — o cérebro (comandos), sem nenhum link pessoal
- `server.py` — o backend (API + entrega da tela)
- `static/` — o frontend (index.html, style.css, app.js, manifest, service worker, ícones)
- `rc_local.py` — versão com voz para rodar no PC
- `testes.py` — testes do cérebro
- `requirements-voz.txt` — só para o rc_local.py
