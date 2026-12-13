// RC - frontend (a tela).
// OUVIDO: microfone do navegador.  BOCA: voz do navegador.
// CÉREBRO: o servidor (/api/comando).  MÃOS: abrir sites em outra aba.
(function () {
  "use strict";

  const chat = document.getElementById("chat");
  const form = document.getElementById("form");
  const campo = document.getElementById("texto");
  const btnMic = document.getElementById("btn-mic");
  const btnVoz = document.getElementById("btn-voz");
  const btnLimpar = document.getElementById("btn-limpar");
  const btnInstalar = document.getElementById("btn-instalar");

  const CHAVE_ATALHOS = "jarvis_atalhos"; // seus links pessoais ficam só aqui
  const CHAVE_VOZ = "jarvis_voz";

  function lerJSON(chave, padrao) {
    try {
      const v = localStorage.getItem(chave);
      return v ? JSON.parse(v) : padrao;
    } catch (e) {
      return padrao;
    }
  }
  function salvarJSON(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* tudo bem */ }
  }

  let atalhos = lerJSON(CHAVE_ATALHOS, {});
  let vozLigada = lerJSON(CHAVE_VOZ, true) !== false;

  // ---------- utilidades
  function agoraLocal() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
      "T" + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }

  function urlSegura(url) {
    // páginas do próprio RC (ex.: /estoque) também são seguras
    if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) {
      return true;
    }
    try {
      const p = new URL(url).protocol;
      return p === "http:" || p === "https:";
    } catch (e) {
      return false;
    }
  }

  function adicionarMensagem(quem, texto, link) {
    const div = document.createElement("div");
    div.className = "msg " + quem;
    const p = document.createElement("p");
    p.textContent = texto; // textContent: nunca interpreta HTML
    div.appendChild(p);
    if (link && urlSegura(link.url)) {
      const a = document.createElement("a");
      a.className = "link-abrir";
      a.href = link.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "Abrir " + link.nome;
      div.appendChild(a);
    }
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
    return div;
  }

  // ---------- BOCA (voz)
  function falar(texto) {
    if (!vozLigada || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const fala = new SpeechSynthesisUtterance(texto.replace(/[•]/g, ""));
    fala.lang = "pt-BR";
    const vozes = window.speechSynthesis.getVoices();
    const pt = vozes.find((v) => /^pt[-_]BR/i.test(v.lang)) ||
      vozes.find((v) => /^pt/i.test(v.lang));
    if (pt) fala.voice = pt;
    window.speechSynthesis.speak(fala);
  }

  function atualizarBotaoVoz() {
    btnVoz.setAttribute("aria-pressed", String(vozLigada));
    btnVoz.textContent = vozLigada ? "🔊" : "🔇";
  }
  btnVoz.addEventListener("click", function () {
    vozLigada = !vozLigada;
    salvarJSON(CHAVE_VOZ, vozLigada);
    if (!vozLigada && "speechSynthesis" in window) window.speechSynthesis.cancel();
    atualizarBotaoVoz();
  });

  // ---------- MÃOS (abrir sites em aba própria)
  function abrirSite(url) {
    if (!urlSegura(url)) return false;
    const aba = window.open(url, "_blank");
    if (!aba) return false; // o navegador bloqueou o pop-up
    try { aba.opener = null; } catch (e) { /* ignora */ }
    return true;
  }

  function tratarResposta(dados) {
    const acao = dados.acao || null;
    let link = null;

    if (acao && acao.tipo === "abrir") {
      // Páginas do próprio RC (ex.: /estoque) abrem na mesma tela;
      // sites de fora abrem em outra aba (com botão se o navegador bloquear).
      if (typeof acao.url === "string" && acao.url.startsWith("/") &&
          !acao.url.startsWith("//")) {
        window.location.href = acao.url;
        return;
      }
      if (!abrirSite(acao.url)) link = { url: acao.url, nome: acao.nome || "o site" };
    } else if (acao && acao.tipo === "salvar_atalho") {
      atalhos[acao.nome] = acao.url;
      salvarJSON(CHAVE_ATALHOS, atalhos);
    } else if (acao && acao.tipo === "apagar_atalho") {
      delete atalhos[acao.nome];
      salvarJSON(CHAVE_ATALHOS, atalhos);
    } else if (acao && acao.tipo === "limpar") {
      chat.textContent = "";
    }

    if (!(acao && acao.tipo === "limpar")) {
      adicionarMensagem("jarvis", dados.resposta, link);
    }
    falar(dados.resposta);
  }

  // ---------- CÉREBRO (servidor)
  async function enviar(texto) {
    texto = texto.trim();
    if (!texto) return;
    adicionarMensagem("eu", texto);
    const pensando = adicionarMensagem("jarvis", "…");
    pensando.classList.add("pensando");
    try {
      const r = await fetch("/api/comando", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: texto, agora: agoraLocal(), atalhos: atalhos }),
      });
      if (!r.ok) throw new Error("http " + r.status);
      const dados = await r.json();
      pensando.remove();
      tratarResposta(dados);
    } catch (e) {
      pensando.remove();
      adicionarMensagem("jarvis", "Não consegui falar com o servidor, senhor. Verifique a conexão.");
    }
  }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    const texto = campo.value;
    campo.value = "";
    enviar(texto);
  });

  document.getElementById("sugestoes").addEventListener("click", function (ev) {
    const b = ev.target.closest("button[data-cmd]");
    if (b) enviar(b.dataset.cmd);
  });

  btnLimpar.addEventListener("click", function () { chat.textContent = ""; });

  // ---------- OUVIDO (microfone)
  const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let ouvindo = false;

  if (!Reconhecimento) {
    btnMic.hidden = true; // navegador sem reconhecimento de voz: fica só o texto
  } else {
    rec = new Reconhecimento();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    rec.onstart = function () {
      ouvindo = true;
      btnMic.classList.add("ouvindo");
    };
    rec.onend = function () {
      ouvindo = false;
      btnMic.classList.remove("ouvindo");
    };
    rec.onresult = function (ev) {
      enviar(ev.results[0][0].transcript);
    };
    rec.onerror = function (ev) {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        adicionarMensagem("jarvis", "Preciso da sua permissão para usar o microfone, senhor. " +
          "Libere nas configurações do site e tente de novo.");
      } else if (ev.error === "no-speech") {
        adicionarMensagem("jarvis", "Não ouvi nada. Toque no microfone e fale perto do aparelho.");
      } else if (ev.error !== "aborted") {
        adicionarMensagem("jarvis", "Não consegui te ouvir agora. Pode digitar o comando.");
      }
    };

    btnMic.addEventListener("click", function () {
      if (ouvindo) { rec.stop(); return; }
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      try { rec.start(); } catch (e) { /* já estava ouvindo */ }
    });
  }

  // ---------- instalar como app (PWA)
  let eventoInstalar = null;
  window.addEventListener("beforeinstallprompt", function (ev) {
    ev.preventDefault();
    eventoInstalar = ev;
    btnInstalar.hidden = false;
  });
  btnInstalar.addEventListener("click", async function () {
    if (!eventoInstalar) return;
    eventoInstalar.prompt();
    await eventoInstalar.userChoice;
    eventoInstalar = null;
    btnInstalar.hidden = true;
  });
  window.addEventListener("appinstalled", function () { btnInstalar.hidden = true; });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* sem cache offline, tudo bem */ });
  }

  // ---------- início
  atualizarBotaoVoz();
  adicionarMensagem("jarvis", "RC online, senhor. Toque no microfone, digite um comando ou diga 'ajuda'.");
})();
