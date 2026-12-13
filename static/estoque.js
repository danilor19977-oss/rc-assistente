// RC Estoque - controle de estoque simples, com alerta de item acabando
// e de validade. Protótipo: os dados ficam no navegador deste aparelho
// (localStorage), igual aos atalhos pessoais do RC.
(function () {
  "use strict";

  var CHAVE = "rc_estoque_v1";
  var CHAVE_EXEMPLOS = "rc_estoque_exemplos";
  var DIAS_ALERTA_VALIDADE = 7;

  var listaEl = document.getElementById("lista-produtos");
  var alertasEl = document.getElementById("alertas");
  var listaAlertasEl = document.getElementById("lista-alertas");
  var vazioEl = document.getElementById("vazio");
  var buscaEl = document.getElementById("busca");
  var formEl = document.getElementById("form-produto");
  var editandoId = null;

  function lerJSON(chave, padrao) {
    try {
      var v = localStorage.getItem(chave);
      return v ? JSON.parse(v) : padrao;
    } catch (e) { return padrao; }
  }
  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(produtos)); } catch (e) { /* tudo bem */ }
  }

  function daquiA(dias) {
    // data LOCAL (toISOString usa UTC e errava 1 dia à noite no Brasil)
    var d = new Date();
    d.setDate(d.getDate() + dias);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  function semAcento(texto) {
    return String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }

  function exemplos() {
    return [
      { nome: "Leite integral 1L (exemplo)", categoria: "Laticínios", quantidade: 3, unidade: "un", minimo: 6, validade: daquiA(2) },
      { nome: "Pão francês (exemplo)", categoria: "Padaria", quantidade: 40, unidade: "un", minimo: 20, validade: daquiA(0) },
      { nome: "Refrigerante 2L (exemplo)", categoria: "Bebidas", quantidade: 5, unidade: "un", minimo: 8, validade: daquiA(45) },
      { nome: "Queijo mussarela (exemplo)", categoria: "Frios", quantidade: 2, unidade: "kg", minimo: 1, validade: daquiA(5) },
      { nome: "Arroz 5kg (exemplo)", categoria: "Mercearia", quantidade: 12, unidade: "pct", minimo: 4, validade: daquiA(90) },
      { nome: "Café 500g (exemplo)", categoria: "Mercearia", quantidade: 9, unidade: "pct", minimo: 3, validade: daquiA(60) }
    ].map(function (p, i) { p.id = "ex" + i; return p; });
  }

  var produtos = lerJSON(CHAVE, null);
  if (!Array.isArray(produtos)) {
    produtos = exemplos();
    try { localStorage.setItem(CHAVE_EXEMPLOS, "1"); } catch (e) { /* ignora */ }
    salvar();
  }

  function diasParaVencer(validade) {
    if (!validade) return null;
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var v = new Date(validade + "T00:00:00");
    return Math.round((v - hoje) / 86400000);
  }
  function acabando(p) { return Number(p.quantidade) <= Number(p.minimo); }
  function vencendo(p) {
    var d = diasParaVencer(p.validade);
    return d !== null && d <= DIAS_ALERTA_VALIDADE;
  }
  function fmtNum(n) {
    var x = Number(n);
    return (Math.round(x * 100) / 100).toString().replace(".", ",");
  }
  function fmtData(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  function textoValidade(p) {
    var d = diasParaVencer(p.validade);
    if (d === null) return "";
    if (d < 0) return "VENCIDO há " + (-d) + (d === -1 ? " dia" : " dias") + " (" + fmtData(p.validade) + ")";
    if (d === 0) return "vence HOJE (" + fmtData(p.validade) + ")";
    if (d === 1) return "vence amanhã (" + fmtData(p.validade) + ")";
    return "vence em " + d + " dias (" + fmtData(p.validade) + ")";
  }

  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function desenhar() {
    var termo = semAcento(buscaEl.value.trim());
    var visiveis = produtos.filter(function (p) {
      return !termo || semAcento(p.nome + " " + (p.categoria || "")).indexOf(termo) >= 0;
    });

    document.getElementById("res-total").textContent = produtos.length;
    document.getElementById("res-acabando").textContent = produtos.filter(acabando).length;
    document.getElementById("res-vencendo").textContent = produtos.filter(vencendo).length;

    // alertas
    listaAlertasEl.textContent = "";
    var comAlerta = produtos.filter(function (p) { return acabando(p) || vencendo(p); });
    alertasEl.hidden = comAlerta.length === 0;
    comAlerta.forEach(function (p) {
      var motivos = [];
      if (acabando(p)) motivos.push("acabando: " + fmtNum(p.quantidade) + " " + p.unidade +
        " (mínimo " + fmtNum(p.minimo) + ")");
      if (vencendo(p)) motivos.push(textoValidade(p));
      listaAlertasEl.appendChild(el("li", "", p.nome + " — " + motivos.join(" · ")));
    });

    // lista
    listaEl.textContent = "";
    vazioEl.hidden = visiveis.length !== 0;
    visiveis.forEach(function (p) {
      var li = el("li", "produto" + (acabando(p) || vencendo(p) ? " com-alerta" : ""));

      var info = el("div", "produto-info");
      info.appendChild(el("strong", "", p.nome));
      var detalhes = [];
      if (p.categoria) detalhes.push(p.categoria);
      detalhes.push("mínimo " + fmtNum(p.minimo) + " " + p.unidade);
      if (p.validade) detalhes.push(textoValidade(p));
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
        movimentar(p.id, n);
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
  }

  function movimentar(id, delta) {
    var produto = null;
    produtos.forEach(function (p) { if (p.id === id) produto = p; });
    if (!produto) return;
    if (delta < 0 && -delta > Number(produto.quantidade)) {
      window.alert("Saída maior que o estoque: " + produto.nome + " tem só " +
        fmtNum(produto.quantidade) + " " + produto.unidade + ". Nada foi alterado.");
      return;
    }
    produto.quantidade = Math.round((Number(produto.quantidade) + delta) * 100) / 100;
    salvar(); desenhar();
  }

  function abrirForm(p) {
    editandoId = p ? p.id : null;
    document.getElementById("form-titulo").textContent = p ? "Editar produto" : "Novo produto";
    document.getElementById("f-nome").value = p ? p.nome : "";
    document.getElementById("f-categoria").value = p ? (p.categoria || "") : "";
    document.getElementById("f-unidade").value = p ? p.unidade : "un";
    document.getElementById("f-quantidade").value = p ? p.quantidade : 0;
    document.getElementById("f-minimo").value = p ? p.minimo : 1;
    document.getElementById("f-validade").value = p ? (p.validade || "") : "";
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
      validade: document.getElementById("f-validade").value || ""
    };
    if (!dados.nome) return;
    if (editandoId) {
      produtos.forEach(function (p) {
        if (p.id === editandoId) { Object.assign(p, dados); }
      });
    } else {
      dados.id = "p" + Date.now().toString(36);
      produtos.unshift(dados);
    }
    salvar();
    formEl.hidden = true; editandoId = null;
    desenhar();
  });

  buscaEl.addEventListener("input", desenhar);

  document.getElementById("btn-lista-compras").addEventListener("click", function () {
    var faltando = produtos.filter(acabando);
    if (!faltando.length) { window.alert("Nada acabando por enquanto."); return; }
    var texto = "Lista de compras (RC Estoque):\n" + faltando.map(function (p) {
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

  // ---------- backup (exportar / importar os produtos)
  document.getElementById("btn-exportar").addEventListener("click", function () {
    var dados = {
      app: "RC Estoque",
      versao: 1,
      exportado_em: new Date().toISOString(),
      produtos: produtos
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
    var leitor = new FileReader();
    leitor.onload = function () {
      try {
        var dados = JSON.parse(String(leitor.result));
        var lista = Array.isArray(dados) ? dados : dados.produtos;
        if (!Array.isArray(lista)) throw new Error("formato");
        var limpos = lista.filter(function (p) {
          return p && typeof p.nome === "string" && p.nome.trim();
        }).map(function (p, i) {
          return {
            id: typeof p.id === "string" && p.id ? p.id : "imp" + i + Date.now().toString(36),
            nome: p.nome.trim().slice(0, 80),
            categoria: typeof p.categoria === "string" ? p.categoria.slice(0, 40) : "",
            quantidade: Math.max(0, Number(p.quantidade) || 0),
            unidade: typeof p.unidade === "string" ? p.unidade.slice(0, 10) : "un",
            minimo: Math.max(0, Number(p.minimo) || 0),
            validade: typeof p.validade === "string" ? p.validade.slice(0, 10) : ""
          };
        });
        if (!limpos.length) throw new Error("vazio");
        if (!window.confirm("Importar " + limpos.length + " produto(s) do backup?\n" +
            "Isso substitui os produtos atuais deste aparelho.")) return;
        produtos = limpos;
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
