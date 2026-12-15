// RC Estoque Pro - controle de estoque com alerta de item acabando e de
// validade, código de barras, validade por lote, histórico e relatório.
// Protótipo: os dados ficam no navegador deste aparelho (localStorage),
// igual aos atalhos pessoais do RC.
(function () {
  "use strict";

  var CHAVE = "rc_estoque_v1";
  var CHAVE_HISTORICO = "rc_estoque_historico_v1";
  var CHAVE_EXEMPLOS = "rc_estoque_exemplos";
  var DIAS_ALERTA_VALIDADE = 7;
  var MAX_HISTORICO = 300;

  var listaEl = document.getElementById("lista-produtos");
  var alertasEl = document.getElementById("alertas");
  var listaAlertasEl = document.getElementById("lista-alertas");
  var vazioEl = document.getElementById("vazio");
  var buscaEl = document.getElementById("busca");
  var formEl = document.getElementById("form-produto");
  var editandoId = null;
  var destacadoId = null;

  function lerJSON(chave, padrao) {
    try {
      var v = localStorage.getItem(chave);
      return v ? JSON.parse(v) : padrao;
    } catch (e) { return padrao; }
  }
  function salvar() {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(produtos));
      localStorage.setItem(CHAVE_HISTORICO, JSON.stringify(historico));
    } catch (e) { /* tudo bem */ }
  }

  function daquiA(dias) {
    var d = new Date();
    d.setDate(d.getDate() + dias);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  function semAcento(texto) {
    return String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }
  function arredondar(n) { return Math.round(Number(n) * 100) / 100; }
  function novoId(prefixo) {
    return prefixo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // ---------- lotes: cada lote tem quantidade e validade próprias.
  function normalizarProduto(p) {
    p.codigoBarras = typeof p.codigoBarras === "string" ? p.codigoBarras : "";
    if (!Array.isArray(p.lotes)) p.lotes = [];
    p.lotes = p.lotes.filter(function (l) {
      return l && isFinite(Number(l.quantidade)) && Number(l.quantidade) > 0;
    }).slice(0, 200).map(function (l) {
      return {
        id: typeof l.id === "string" && l.id ? l.id : novoId("l"),
        quantidade: arredondar(l.quantidade),
        validade: typeof l.validade === "string" ? l.validade.slice(0, 10) : ""
      };
    });
    // migração dos dados antigos (sem lotes): cria um lote com a
    // quantidade e a validade que já estavam salvas, sem perder nada.
    if (!p.lotes.length && Number(p.quantidade) > 0 && p.validade) {
      p.lotes = [{ id: novoId("l"), quantidade: arredondar(p.quantidade),
                   validade: String(p.validade).slice(0, 10) }];
    }
    sincronizarValidade(p);
    return p;
  }
  function sincronizarValidade(p) {
    var validades = p.lotes.filter(function (l) { return l.validade; })
      .map(function (l) { return l.validade; }).sort();
    if (validades.length) p.validade = validades[0];
    else if (p.lotes.length) p.validade = "";
    else p.validade = p.validade || "";
  }
  function adicionarLote(p, quantidade, validade) {
    if (quantidade <= 0) return;
    var existente = null;
    p.lotes.forEach(function (l) {
      if (l.validade === (validade || "")) existente = l;
    });
    if (existente) existente.quantidade = arredondar(existente.quantidade + quantidade);
    else p.lotes.push({ id: novoId("l"), quantidade: arredondar(quantidade),
                        validade: validade || "" });
    sincronizarValidade(p);
  }
  function consumirLotes(p, quantidade) {
    // sai primeiro do lote que vence antes (sem validade fica por último)
    var restantes = quantidade;
    var ordenados = p.lotes.slice().sort(function (a, b) {
      if (!a.validade) return 1;
      if (!b.validade) return -1;
      return a.validade < b.validade ? -1 : 1;
    });
    ordenados.forEach(function (l) {
      if (restantes <= 0) return;
      var tira = Math.min(l.quantidade, restantes);
      l.quantidade = arredondar(l.quantidade - tira);
      restantes = arredondar(restantes - tira);
    });
    p.lotes = p.lotes.filter(function (l) { return l.quantidade > 0; });
    sincronizarValidade(p);
  }

  function exemplos() {
    return [
      { nome: "Leite integral 1L (exemplo)", categoria: "Laticínios", quantidade: 3, unidade: "un", minimo: 6, validade: daquiA(2), codigoBarras: "7891000100103" },
      { nome: "Pão francês (exemplo)", categoria: "Padaria", quantidade: 40, unidade: "un", minimo: 20, validade: daquiA(0), codigoBarras: "" },
      { nome: "Refrigerante 2L (exemplo)", categoria: "Bebidas", quantidade: 5, unidade: "un", minimo: 8, validade: daquiA(45), codigoBarras: "" },
      { nome: "Queijo mussarela (exemplo)", categoria: "Frios", quantidade: 2, unidade: "kg", minimo: 1, validade: daquiA(5), codigoBarras: "" },
      { nome: "Arroz 5kg (exemplo)", categoria: "Mercearia", quantidade: 12, unidade: "pct", minimo: 4, validade: daquiA(90), codigoBarras: "" },
      { nome: "Café 500g (exemplo)", categoria: "Mercearia", quantidade: 9, unidade: "pct", minimo: 3, validade: daquiA(60), codigoBarras: "" }
    ].map(function (p, i) { p.id = "ex" + i; return normalizarProduto(p); });
  }

  var produtos = lerJSON(CHAVE, null);
  if (!Array.isArray(produtos)) {
    produtos = exemplos();
    try { localStorage.setItem(CHAVE_EXEMPLOS, "1"); } catch (e) { /* ignora */ }
  } else {
    produtos = produtos.filter(function (p) {
      return p && typeof p === "object" && typeof p.nome === "string" && typeof p.id === "string";
    }).map(normalizarProduto);
  }
  var historico = lerJSON(CHAVE_HISTORICO, []);
  if (!Array.isArray(historico)) historico = [];
  historico = historico.filter(function (h) {
    return h && typeof h === "object" && typeof h.nome === "string";
  });
  salvar();

  function diasParaVencer(validade) {
    if (!validade) return null;
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var v = new Date(validade + "T00:00:00");
    return Math.round((v - hoje) / 86400000);
  }
  function acabando(p) { return Number(p.quantidade) <= Number(p.minimo); }
  function lotesVencendo(p) {
    return p.lotes.filter(function (l) {
      var d = diasParaVencer(l.validade);
      return d !== null && d <= DIAS_ALERTA_VALIDADE;
    });
  }
  function vencendo(p) {
    if (lotesVencendo(p).length) return true;
    var d = diasParaVencer(p.validade);
    return d !== null && d <= DIAS_ALERTA_VALIDADE;
  }
  function fmtNum(n) { return arredondar(n).toString().replace(".", ","); }
  function fmtData(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  function textoValidadeData(validade) {
    var d = diasParaVencer(validade);
    if (d === null) return "";
    if (d < 0) return "VENCIDO há " + (-d) + (d === -1 ? " dia" : " dias") + " (" + fmtData(validade) + ")";
    if (d === 0) return "vence HOJE (" + fmtData(validade) + ")";
    if (d === 1) return "vence amanhã (" + fmtData(validade) + ")";
    return "vence em " + d + " dias (" + fmtData(validade) + ")";
  }
  function textoValidade(p) { return textoValidadeData(p.validade); }
  function textoLotes(p) {
    if (p.lotes.length <= 1) return "";
    return "lotes: " + p.lotes.map(function (l) {
      return fmtNum(l.quantidade) + " " + p.unidade +
        (l.validade ? " (" + fmtData(l.validade) + ")" : " (sem validade)");
    }).join(", ");
  }

  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function desenharRelatorioEHistorico() {
    var saidas = {};
    historico.forEach(function (h) {
      if (h.tipo !== "saida") return;
      if (!saidas[h.nome]) saidas[h.nome] = { nome: h.nome, total: 0, unidade: h.unidade || "un" };
      saidas[h.nome].total = arredondar(saidas[h.nome].total + Number(h.quantidade || 0));
    });
    var giro = Object.keys(saidas).map(function (k) { return saidas[k]; })
      .sort(function (a, b) { return b.total - a.total; }).slice(0, 5);
    var relGiro = document.getElementById("rel-giro");
    relGiro.textContent = "";
    if (!giro.length) {
      relGiro.appendChild(el("li", "suave", "Ainda sem saídas registradas. Dê saída nos produtos e o ranking aparece aqui."));
    }
    giro.forEach(function (g) {
      relGiro.appendChild(el("li", "", g.nome + " — " + fmtNum(g.total) + " " + g.unidade + " de saída"));
    });

    var relVal = document.getElementById("rel-validade");
    relVal.textContent = "";
    var itens = [];
    produtos.forEach(function (p) {
      var lotes = lotesVencendo(p);
      if (lotes.length) {
        lotes.forEach(function (l) {
          itens.push({ texto: p.nome + " — lote de " + fmtNum(l.quantidade) + " " +
                       p.unidade + " " + textoValidadeData(l.validade),
                       dias: diasParaVencer(l.validade) });
        });
      } else if (vencendo(p)) {
        itens.push({ texto: p.nome + " — " + textoValidade(p),
                     dias: diasParaVencer(p.validade) });
      }
    });
    itens.sort(function (a, b) { return a.dias - b.dias; });
    if (!itens.length) {
      relVal.appendChild(el("li", "suave", "Nada vencendo nos próximos " + DIAS_ALERTA_VALIDADE + " dias. 🎉"));
    }
    itens.forEach(function (i) { relVal.appendChild(el("li", "", i.texto)); });

    var listaHist = document.getElementById("lista-historico");
    listaHist.textContent = "";
    document.getElementById("historico-vazio").hidden = historico.length !== 0;
    historico.slice(0, 30).forEach(function (h) {
      var quando = new Date(h.data);
      var dataTexto = isNaN(quando) ? "" :
        quando.toLocaleDateString("pt-BR") + " " +
        quando.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      listaHist.appendChild(el("li", h.tipo === "entrada" ? "pago" : "",
        (h.tipo === "entrada" ? "⬆ Entrada" : "⬇ Saída") + " · " + h.nome +
        " · " + fmtNum(h.quantidade) + " " + (h.unidade || "un") +
        (h.validadeLote ? " · lote vence " + fmtData(h.validadeLote) : "") +
        (dataTexto ? " · " + dataTexto : "")));
    });
  }

  function desenhar() {
    var termo = semAcento(buscaEl.value.trim());
    var visiveis = produtos.filter(function (p) {
      return !termo || semAcento(p.nome + " " + (p.categoria || "") + " " +
        (p.codigoBarras || "")).indexOf(termo) >= 0;
    });

    document.getElementById("res-total").textContent = produtos.length;
    document.getElementById("res-acabando").textContent = produtos.filter(acabando).length;
    document.getElementById("res-vencendo").textContent = produtos.filter(vencendo).length;

    listaAlertasEl.textContent = "";
    var comAlerta = produtos.filter(function (p) { return acabando(p) || vencendo(p); });
    alertasEl.hidden = comAlerta.length === 0;
    comAlerta.forEach(function (p) {
      var motivos = [];
      if (acabando(p)) motivos.push("acabando: " + fmtNum(p.quantidade) + " " + p.unidade +
        " (mínimo " + fmtNum(p.minimo) + ")");
      lotesVencendo(p).forEach(function (l) {
        motivos.push("lote de " + fmtNum(l.quantidade) + " " + p.unidade + " " +
          textoValidadeData(l.validade));
      });
      if (vencendo(p) && !lotesVencendo(p).length) motivos.push(textoValidade(p));
      listaAlertasEl.appendChild(el("li", "", p.nome + " — " + motivos.join(" · ")));
    });

    listaEl.textContent = "";
    vazioEl.hidden = visiveis.length !== 0;
    visiveis.forEach(function (p) {
      var li = el("li", "produto" + (acabando(p) || vencendo(p) ? " com-alerta" : "") +
        (p.id === destacadoId ? " destacado" : ""));
      li.id = "produto-" + p.id;

      var info = el("div", "produto-info");
      info.appendChild(el("strong", "", p.nome));
      var detalhes = [];
      if (p.categoria) detalhes.push(p.categoria);
      detalhes.push("mínimo " + fmtNum(p.minimo) + " " + p.unidade);
      if (p.codigoBarras) detalhes.push("cód. " + p.codigoBarras);
      if (p.validade) detalhes.push(textoValidade(p));
      var lotes = textoLotes(p);
      if (lotes) detalhes.push(lotes);
      info.appendChild(el("span", "suave", detalhes.join(" · ")));
      li.appendChild(info);

      var qtd = el("div", "produto-qtd");
      var btnMenos = el("button", "passo", "−");
      btnMenos.type = "button";
      btnMenos.setAttribute("aria-label", "Saída de 1 de " + p.nome);
      btnMenos.addEventListener("click", function () { movimentar(p.id, -1); });
      var btnMais = el("button", "passo", "+");
      btnMais.type = "button";
      btnMais.setAttribute("aria-label", "Entrada de 1 de " + p.nome);
      btnMais.addEventListener("click", function () { movimentar(p.id, 1); });
      qtd.appendChild(btnMenos);
      qtd.appendChild(el("span", "qtd" + (acabando(p) ? " baixa" : ""),
        fmtNum(p.quantidade) + " " + p.unidade));
      qtd.appendChild(btnMais);
      li.appendChild(qtd);

      var acoes = el("div", "produto-acoes");
      var btnEntrada = el("button", "texto pequeno", "Entrada");
      btnEntrada.type = "button";
      btnEntrada.addEventListener("click", function () {
        var v = window.prompt("Entrada de " + p.nome + " (" + p.unidade + ")\nQuantas unidades entraram?", "");
        if (v === null) return;
        var n = Number(String(v).replace(",", "."));
        if (!isFinite(n) || n <= 0) { window.alert("Quantidade inválida."); return; }
        var validadeLote = perguntarValidadeLote(p);
        if (validadeLote === null) return;
        movimentar(p.id, n, validadeLote);
      });
      var btnSaida = el("button", "texto pequeno", "Saída");
      btnSaida.type = "button";
      btnSaida.addEventListener("click", function () {
        var v = window.prompt("Saída de " + p.nome + " (" + p.unidade + ")\nQuantas unidades saíram?", "");
        if (v === null) return;
        var n = Number(String(v).replace(",", "."));
        if (!isFinite(n) || n <= 0) { window.alert("Quantidade inválida."); return; }
        movimentar(p.id, -n);
      });
      var btnEditar = el("button", "texto pequeno", "Editar");
      btnEditar.type = "button";
      btnEditar.addEventListener("click", function () { abrirForm(p); });
      var btnApagar = el("button", "texto pequeno perigo", "Apagar");
      btnApagar.type = "button";
      btnApagar.addEventListener("click", function () {
        if (window.confirm("Apagar " + p.nome + " do estoque?")) {
          produtos = produtos.filter(function (x) { return x.id !== p.id; });
          salvar(); desenhar();
        }
      });
      acoes.appendChild(btnEntrada);
      acoes.appendChild(btnSaida);
      acoes.appendChild(btnEditar);
      acoes.appendChild(btnApagar);
      li.appendChild(acoes);
      listaEl.appendChild(li);
    });

    desenharRelatorioEHistorico();
  }

  function perguntarValidadeLote(p) {
    var v = window.prompt(
      "Validade deste lote de " + p.nome + " (opcional)\n" +
      "Digite no formato DD/MM/AAAA ou deixe vazio se não tiver validade:", "");
    if (v === null) return null;
    v = v.trim();
    if (!v) return "";
    var m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) {
      window.alert("Data inválida. Use DD/MM/AAAA, ex.: 31/12/2026. Nada foi alterado.");
      return null;
    }
    var iso = m[3] + "-" + m[2] + "-" + m[1];
    var d = new Date(iso + "T00:00:00");
    if (isNaN(d) || d.getDate() !== Number(m[1]) || d.getMonth() + 1 !== Number(m[2])) {
      window.alert("Data inválida. Nada foi alterado.");
      return null;
    }
    return iso;
  }

  function movimentar(id, delta, validadeLote) {
    var produto = null;
    produtos.forEach(function (p) { if (p.id === id) produto = p; });
    if (!produto) return;
    if (delta < 0 && -delta > Number(produto.quantidade)) {
      window.alert("Saída maior que o estoque: " + produto.nome + " tem só " +
        fmtNum(produto.quantidade) + " " + produto.unidade + ". Nada foi alterado.");
      return;
    }
    produto.quantidade = arredondar(Number(produto.quantidade) + delta);
    if (delta > 0) adicionarLote(produto, delta, validadeLote || "");
    else consumirLotes(produto, -delta);
    historico.unshift({
      id: novoId("h"),
      produtoId: produto.id,
      nome: produto.nome,
      tipo: delta > 0 ? "entrada" : "saida",
      quantidade: Math.abs(delta),
      unidade: produto.unidade,
      validadeLote: delta > 0 ? (validadeLote || "") : "",
      data: new Date().toISOString()
    });
    historico = historico.slice(0, MAX_HISTORICO);
    salvar(); desenhar();
  }

  function abrirForm(p, codigoPreenchido) {
    editandoId = p ? p.id : null;
    document.getElementById("form-titulo").textContent = p ? "Editar produto" : "Novo produto";
    document.getElementById("f-nome").value = p ? p.nome : "";
    document.getElementById("f-categoria").value = p ? (p.categoria || "") : "";
    document.getElementById("f-unidade").value = p ? p.unidade : "un";
    document.getElementById("f-quantidade").value = p ? p.quantidade : 0;
    document.getElementById("f-minimo").value = p ? p.minimo : 1;
    document.getElementById("f-validade").value = p ? (p.validade || "") : "";
    document.getElementById("f-codigo").value = p ? (p.codigoBarras || "") : (codigoPreenchido || "");
    formEl.hidden = false;
    formEl.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("f-nome").focus();
  }

  document.getElementById("btn-novo").addEventListener("click", function () { abrirForm(null); });
  document.getElementById("btn-cancelar").addEventListener("click", function () {
    formEl.hidden = true; editandoId = null;
  });

  formEl.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var dados = {
      nome: document.getElementById("f-nome").value.trim(),
      categoria: document.getElementById("f-categoria").value.trim(),
      unidade: document.getElementById("f-unidade").value,
      quantidade: Math.max(0, Number(document.getElementById("f-quantidade").value) || 0),
      minimo: Math.max(0, Number(document.getElementById("f-minimo").value) || 0),
      validade: document.getElementById("f-validade").value || "",
      codigoBarras: document.getElementById("f-codigo").value.trim().slice(0, 30)
    };
    if (!dados.nome) return;
    if (editandoId) {
      produtos.forEach(function (p) {
        if (p.id !== editandoId) return;
        var qtdMudou = Number(p.quantidade) !== dados.quantidade;
        Object.assign(p, dados);
        if (qtdMudou) {
          p.lotes = dados.quantidade > 0
            ? [{ id: novoId("l"), quantidade: dados.quantidade, validade: dados.validade }]
            : [];
        } else if (dados.validade && !p.lotes.length && dados.quantidade > 0) {
          p.lotes = [{ id: novoId("l"), quantidade: dados.quantidade, validade: dados.validade }];
        }
        sincronizarValidade(p);
        if (dados.validade && !p.lotes.length) p.validade = dados.validade;
      });
    } else {
      dados.id = novoId("p");
      dados.lotes = dados.quantidade > 0
        ? [{ id: novoId("l"), quantidade: dados.quantidade, validade: dados.validade }]
        : [];
      produtos.unshift(normalizarProduto(dados));
    }
    salvar();
    formEl.hidden = true; editandoId = null;
    desenhar();
  });

  buscaEl.addEventListener("input", function () { destacadoId = null; desenhar(); });

  document.getElementById("btn-lista-compras").addEventListener("click", function () {
    var faltando = produtos.filter(acabando);
    if (!faltando.length) { window.alert("Nada acabando por enquanto."); return; }
    var texto = "Lista de compras (RC Estoque Pro):\n" + faltando.map(function (p) {
      return "- " + p.nome + " (tem " + fmtNum(p.quantidade) + " " + p.unidade +
        ", mínimo " + fmtNum(p.minimo) + ")";
    }).join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(function () {
        window.alert("Lista de compras copiada! Cole no WhatsApp ou onde quiser.");
      }, function () { window.prompt("Copie a lista:", texto); });
    } else {
      window.prompt("Copie a lista:", texto);
    }
  });

  // ---------- código de barras pela câmera (BarcodeDetector)
  var cameraEl = document.getElementById("camera");
  var videoEl = document.getElementById("video-camera");
  var streamCamera = null;
  var timerCamera = null;
  var aoBipar = null;

  function fecharCamera() {
    if (timerCamera) { clearInterval(timerCamera); timerCamera = null; }
    if (streamCamera) {
      streamCamera.getTracks().forEach(function (t) { t.stop(); });
      streamCamera = null;
    }
    videoEl.srcObject = null;
    cameraEl.hidden = true;
    aoBipar = null;
  }
  document.getElementById("btn-fechar-camera").addEventListener("click", fecharCamera);

  function bipar(callback) {
    if (!("BarcodeDetector" in window) ||
        !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      window.alert("Este navegador não suporta leitura de código de barras pela câmera.\n" +
        "Sem problema: digite o código no campo de busca ou no cadastro do produto.");
      return;
    }
    aoBipar = callback;
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" }, audio: false
    }).then(function (stream) {
      streamCamera = stream;
      videoEl.srcObject = stream;
      cameraEl.hidden = false;
      cameraEl.scrollIntoView({ behavior: "smooth", block: "center" });
      videoEl.play();
      var detector = new window.BarcodeDetector();
      timerCamera = setInterval(function () {
        detector.detect(videoEl).then(function (codigos) {
          if (codigos && codigos.length && codigos[0].rawValue) {
            var codigo = String(codigos[0].rawValue).trim();
            var cb = aoBipar;
            fecharCamera();
            if (cb) cb(codigo);
          }
        }).catch(function () { /* quadro ainda não pronto */ });
      }, 350);
    }).catch(function () {
      fecharCamera();
      window.alert("Não consegui abrir a câmera (permissão negada?).\n" +
        "Você pode digitar o código de barras manualmente.");
    });
  }

  function produtoPorCodigo(codigo) {
    var achado = null;
    produtos.forEach(function (p) {
      if (p.codigoBarras && p.codigoBarras === codigo) achado = p;
    });
    return achado;
  }

  document.getElementById("btn-bipar").addEventListener("click", function () {
    bipar(function (codigo) {
      var p = produtoPorCodigo(codigo);
      if (p) {
        buscaEl.value = codigo;
        destacadoId = p.id;
        desenhar();
        var li = document.getElementById("produto-" + p.id);
        if (li) li.scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (window.confirm("Código " + codigo + " ainda não está cadastrado.\n" +
          "Quer cadastrar um produto com esse código agora?")) {
        abrirForm(null, codigo);
      }
    });
  });
  document.getElementById("btn-bipar-form").addEventListener("click", function () {
    bipar(function (codigo) {
      document.getElementById("f-codigo").value = codigo;
    });
  });

  // ---------- backup (exportar / importar produtos e histórico)
  document.getElementById("btn-exportar").addEventListener("click", function () {
    var dados = {
      app: "RC Estoque Pro",
      versao: 2,
      exportado_em: new Date().toISOString(),
      produtos: produtos,
      historico: historico
    };
    var blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rc-estoque-backup-" + daquiA(0) + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  var arquivoEl = document.getElementById("arquivo-backup");
  document.getElementById("btn-importar").addEventListener("click", function () {
    arquivoEl.click();
  });
  arquivoEl.addEventListener("change", function () {
    var arquivo = arquivoEl.files && arquivoEl.files[0];
    arquivoEl.value = "";
    if (!arquivo) return;
    if (arquivo.size > 5 * 1024 * 1024) {
      window.alert("Arquivo grande demais para ser um backup do RC."); return;
    }
    var leitor = new FileReader();
    leitor.onload = function () {
      try {
        var dados = JSON.parse(String(leitor.result));
        var lista = Array.isArray(dados) ? dados : dados.produtos;
        if (!Array.isArray(lista)) throw new Error("formato");
        var limpos = lista.slice(0, 5000).filter(function (p) {
          return p && typeof p.nome === "string" && p.nome.trim();
        }).map(function (p, i) {
          return normalizarProduto({
            id: typeof p.id === "string" && p.id ? p.id : "imp" + i + Date.now().toString(36),
            nome: p.nome.trim().slice(0, 80),
            categoria: typeof p.categoria === "string" ? p.categoria.slice(0, 40) : "",
            quantidade: Math.min(1e9, Math.max(0, Number(p.quantidade) || 0)),
            unidade: typeof p.unidade === "string" ? p.unidade.slice(0, 10) : "un",
            minimo: Math.min(1e9, Math.max(0, Number(p.minimo) || 0)),
            validade: typeof p.validade === "string" ? p.validade.slice(0, 10) : "",
            codigoBarras: typeof p.codigoBarras === "string" ? p.codigoBarras.slice(0, 30) : "",
            lotes: Array.isArray(p.lotes) ? p.lotes : []
          });
        });
        if (!limpos.length) throw new Error("vazio");
        var histImportado = [];
        if (dados && Array.isArray(dados.historico)) {
          histImportado = dados.historico.filter(function (h) {
            return h && typeof h.nome === "string" &&
              (h.tipo === "entrada" || h.tipo === "saida");
          }).slice(0, MAX_HISTORICO).map(function (h) {
            return {
              id: typeof h.id === "string" && h.id ? h.id : novoId("h"),
              produtoId: typeof h.produtoId === "string" ? h.produtoId : "",
              nome: h.nome.slice(0, 80),
              tipo: h.tipo,
              quantidade: Math.min(1e9, Math.max(0, Number(h.quantidade) || 0)),
              unidade: typeof h.unidade === "string" ? h.unidade.slice(0, 10) : "un",
              validadeLote: typeof h.validadeLote === "string" ? h.validadeLote.slice(0, 10) : "",
              data: typeof h.data === "string" ? h.data.slice(0, 30) : ""
            };
          });
        }
        if (!window.confirm("Importar " + limpos.length + " produto(s) do backup?\n" +
            "Isso substitui os produtos atuais deste aparelho.")) return;
        produtos = limpos;
        historico = histImportado;
        salvar(); desenhar();
        window.alert("Backup importado: " + limpos.length + " produto(s).");
      } catch (e) {
        window.alert("Não consegui ler esse arquivo. Use um backup exportado pelo RC Estoque.");
      }
    };
    leitor.readAsText(arquivo);
  });

  desenhar();
})();
