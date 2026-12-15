// RC Fiado Certo — controle de fiado (protótipo, dados no aparelho).
(function () {
  "use strict";
  var CHAVE = "rc_fiado_v1";

  function daquiA(dias) {
    var d = new Date();
    d.setDate(d.getDate() + dias);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function semAcento(t) {
    return String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }
  function fmtReal(v) {
    return "R$ " + Number(v).toLocaleString("pt-BR",
      { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtData(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function exemplos() {
    var maria = uid() + "a", joao = uid() + "b", ana = uid() + "c";
    return {
      clientes: [
        { id: maria, nome: "Dona Maria (exemplo)", telefone: "", limite: 300 },
        { id: joao, nome: "Seu João (exemplo)", telefone: "", limite: 200 },
        { id: ana, nome: "Ana Paula (exemplo)", telefone: "", limite: 0 }
      ],
      lancamentos: [
        { id: uid(), clienteId: maria, tipo: "compra", valor: 86.50,
          descricao: "Compra do mês", data: daquiA(-40), vencimento: daquiA(-10) },
        { id: uid(), clienteId: maria, tipo: "pagamento", valor: 50,
          descricao: "Pagamento parcial", data: daquiA(-5), vencimento: "" },
        { id: uid(), clienteId: joao, tipo: "compra", valor: 42.90,
          descricao: "Arroz e feijão", data: daquiA(-3), vencimento: daquiA(27) },
        { id: uid(), clienteId: ana, tipo: "compra", valor: 25,
          descricao: "Pão e leite", data: daquiA(-20), vencimento: daquiA(10) },
        { id: uid(), clienteId: ana, tipo: "pagamento", valor: 25,
          descricao: "Pagou tudo", data: daquiA(-1), vencimento: "" }
      ]
    };
  }

  function carregar() {
    try {
      var bruto = localStorage.getItem(CHAVE);
      if (!bruto) return exemplos();
      var dados = JSON.parse(bruto);
      if (!dados || !Array.isArray(dados.clientes) || !Array.isArray(dados.lancamentos)) {
        return exemplos();
      }
      dados.clientes = dados.clientes.filter(function (c) {
        return c && typeof c.nome === "string" && c.id != null;
      });
      dados.lancamentos = dados.lancamentos.filter(function (l) {
        return l && l.clienteId != null && (l.tipo === "compra" || l.tipo === "pagamento") &&
          isFinite(Number(l.valor));
      });
      return dados;
    } catch (e) { return exemplos(); }
  }

  var dados = carregar();
  var editandoId = null;

  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch (e) {}
  }

  function lancamentosDe(clienteId) {
    return dados.lancamentos.filter(function (l) { return l.clienteId === clienteId; });
  }
  function saldoDe(clienteId) {
    var s = 0;
    lancamentosDe(clienteId).forEach(function (l) {
      s += l.tipo === "compra" ? Number(l.valor) : -Number(l.valor);
    });
    return Math.round(s * 100) / 100;
  }
  // Valor vencido e ainda não pago (pagamentos abatem primeiro o que venceu).
  function atrasadoDe(clienteId) {
    var hoje = daquiA(0), vencido = 0, pago = 0;
    lancamentosDe(clienteId).forEach(function (l) {
      if (l.tipo === "compra" && l.vencimento && l.vencimento < hoje) vencido += Number(l.valor);
      if (l.tipo === "pagamento") pago += Number(l.valor);
    });
    return Math.max(0, Math.round((vencido - pago) * 100) / 100);
  }

  var listaEl = document.getElementById("lista-clientes");
  var buscaEl = document.getElementById("busca");
  var formEl = document.getElementById("form-cliente");

  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function desenhar() {
    var total = 0, devendo = 0, atrasados = [];
    dados.clientes.forEach(function (c) {
      var s = saldoDe(c.id);
      if (s > 0) { total += s; devendo++; }
      var a = atrasadoDe(c.id);
      if (a > 0 && s > 0) atrasados.push({ cliente: c, valor: Math.min(a, s) });
    });
    document.getElementById("res-total").textContent = fmtReal(total);
    document.getElementById("res-clientes").textContent = devendo;
    document.getElementById("res-atrasados").textContent = atrasados.length;

    var alertasEl = document.getElementById("alertas");
    var listaAlertas = document.getElementById("lista-alertas");
    listaAlertas.innerHTML = "";
    atrasados.forEach(function (item) {
      listaAlertas.appendChild(el("li", null,
        "⏰ " + item.cliente.nome + " está atrasado: " + fmtReal(item.valor) + " vencido"));
    });
    alertasEl.hidden = atrasados.length === 0;

    var termo = semAcento(buscaEl.value.trim());
    var visiveis = dados.clientes.filter(function (c) {
      return !termo || semAcento(c.nome).indexOf(termo) >= 0;
    }).sort(function (a, b) { return saldoDe(b.id) - saldoDe(a.id); });

    listaEl.innerHTML = "";
    document.getElementById("vazio").hidden = visiveis.length > 0;

    visiveis.forEach(function (c) {
      var saldo = saldoDe(c.id);
      var atrasado = atrasadoDe(c.id);
      var cartao = el("article", "produto");
      var cab = el("div", "produto-cab");
      cab.appendChild(el("h3", null, c.nome));
      cab.appendChild(el("span", "produto-qtd" + (saldo > 0 ? " alerta-texto" : ""),
        saldo > 0 ? fmtReal(saldo) : "em dia"));
      cartao.appendChild(cab);

      var detalhes = [];
      if (c.telefone) detalhes.push("📱 " + c.telefone);
      if (c.limite > 0) detalhes.push("limite " + fmtReal(c.limite));
      if (atrasado > 0 && saldo > 0) detalhes.push("⏰ " + fmtReal(Math.min(atrasado, saldo)) + " vencido");
      if (c.limite > 0 && saldo > c.limite) detalhes.push("⚠️ acima do limite");
      if (detalhes.length) cartao.appendChild(el("p", "suave", detalhes.join(" · ")));

      var acoes = el("div", "produto-acoes");
      var btnFiado = el("button", "texto pequeno", "+ Fiado");
      btnFiado.type = "button";
      btnFiado.addEventListener("click", function () { lancar(c, "compra"); });
      var btnPagou = el("button", "texto pequeno", "Pagou");
      btnPagou.type = "button";
      btnPagou.addEventListener("click", function () { lancar(c, "pagamento"); });
      var btnCobrar = el("button", "texto pequeno", "Cobrar");
      btnCobrar.type = "button";
      btnCobrar.addEventListener("click", function () { cobrar(c, saldo); });
      var btnHist = el("button", "texto pequeno", "Histórico");
      btnHist.type = "button";
      btnHist.addEventListener("click", function () { mostrarHistorico(c); });
      var btnEditar = el("button", "texto pequeno", "Editar");
      btnEditar.type = "button";
      btnEditar.addEventListener("click", function () { abrirForm(c); });
      var btnExcluir = el("button", "texto pequeno perigo", "Excluir");
      btnExcluir.type = "button";
      btnExcluir.addEventListener("click", function () {
        if (!window.confirm("Excluir " + c.nome + " e todo o histórico dele?")) return;
        dados.clientes = dados.clientes.filter(function (x) { return x.id !== c.id; });
        dados.lancamentos = dados.lancamentos.filter(function (l) { return l.clienteId !== c.id; });
        salvar(); desenhar();
      });
      [btnFiado, btnPagou, btnCobrar, btnHist, btnEditar, btnExcluir]
        .forEach(function (b) { acoes.appendChild(b); });
      cartao.appendChild(acoes);
      listaEl.appendChild(cartao);
    });
  }

  function pedirValor(titulo) {
    var v = window.prompt(titulo, "");
    if (v === null) return null;
    // aceita 86,50 | 86.50 | 1.234,56 | 1.234 (milhar)
    var t = String(v).trim().replace(/\s/g, "").replace(/^R\$/i, "");
    if (t.indexOf(",") >= 0) t = t.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
    var n = Number(t);
    if (!isFinite(n) || n <= 0 || n > 1000000) { window.alert("Valor inválido."); return null; }
    return Math.round(n * 100) / 100;
  }

  function lancar(cliente, tipo) {
    var valor = pedirValor(tipo === "compra"
      ? "Novo fiado de " + cliente.nome + "\nValor da compra (R$):"
      : "Pagamento de " + cliente.nome + " (saldo: " + fmtReal(saldoDe(cliente.id)) + ")\nValor pago (R$):");
    if (valor === null) return;
    if (tipo === "pagamento" && valor > saldoDe(cliente.id)) {
      window.alert("Pagamento maior que o saldo (" + fmtReal(saldoDe(cliente.id)) +
        "). Nada foi alterado.");
      return;
    }
    var descricao = window.prompt(
      tipo === "compra" ? "O que foi comprado? (opcional)" : "Observação (opcional)", "");
    if (descricao === null) return;
    dados.lancamentos.push({
      id: uid(), clienteId: cliente.id, tipo: tipo, valor: valor,
      descricao: descricao.trim().slice(0, 80), data: daquiA(0),
      vencimento: tipo === "compra" ? daquiA(30) : ""
    });
    salvar(); desenhar();
  }

  function cobrar(cliente, saldo) {
    if (saldo <= 0) { window.alert(cliente.nome + " está em dia, nada a cobrar."); return; }
    var msg = "Olá, " + cliente.nome.replace(/\s*\(exemplo\)\s*/i, "") +
      "! Passando pra lembrar do fiado aqui da loja: saldo de " + fmtReal(saldo) +
      ". Quando puder passar pra acertar, agradeço. Obrigado!";
    var numero = String(cliente.telefone || "").replace(/\D/g, "");
    if (numero && numero.length <= 11) numero = "55" + numero;
    var url = numero
      ? "https://wa.me/" + numero + "?text=" + encodeURIComponent(msg)
      : "https://wa.me/?text=" + encodeURIComponent(msg);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function mostrarHistorico(cliente) {
    var secao = document.getElementById("historico");
    document.getElementById("historico-titulo").textContent =
      "Histórico — " + cliente.nome + " (saldo " + fmtReal(saldoDe(cliente.id)) + ")";
    var lista = document.getElementById("lista-historico");
    lista.innerHTML = "";
    var itens = lancamentosDe(cliente.id).slice()
      .sort(function (a, b) { return a.data < b.data ? 1 : -1; });
    if (!itens.length) lista.appendChild(el("li", "suave", "Nenhum lançamento ainda."));
    itens.forEach(function (l) {
      var sinal = l.tipo === "compra" ? "+" : "−";
      var texto = fmtData(l.data) + " · " + sinal + " " + fmtReal(l.valor) +
        (l.descricao ? " · " + l.descricao : "") +
        (l.tipo === "compra" && l.vencimento ? " · vence " + fmtData(l.vencimento) : "");
      lista.appendChild(el("li", l.tipo === "pagamento" ? "pago" : null, texto));
    });
    secao.hidden = false;
    secao.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  document.getElementById("btn-fechar-historico").addEventListener("click", function () {
    document.getElementById("historico").hidden = true;
  });

  function abrirForm(cliente) {
    editandoId = cliente ? cliente.id : null;
    document.getElementById("form-titulo").textContent =
      cliente ? "Editar cliente" : "Novo cliente";
    document.getElementById("f-nome").value = cliente ? cliente.nome : "";
    document.getElementById("f-telefone").value = cliente ? cliente.telefone || "" : "";
    document.getElementById("f-limite").value = cliente && cliente.limite ? cliente.limite : "";
    formEl.hidden = false;
    document.getElementById("f-nome").focus();
    formEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  document.getElementById("btn-novo").addEventListener("click", function () { abrirForm(null); });
  document.getElementById("btn-cancelar").addEventListener("click", function () {
    formEl.hidden = true; editandoId = null;
  });
  formEl.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var nome = document.getElementById("f-nome").value.trim();
    if (!nome) return;
    var telefone = document.getElementById("f-telefone").value.trim();
    var limite = Math.max(0, Number(document.getElementById("f-limite").value) || 0);
    if (editandoId) {
      dados.clientes.forEach(function (c) {
        if (c.id === editandoId) { c.nome = nome; c.telefone = telefone; c.limite = limite; }
      });
    } else {
      dados.clientes.push({ id: uid(), nome: nome, telefone: telefone, limite: limite });
    }
    formEl.hidden = true; editandoId = null;
    salvar(); desenhar();
  });
  buscaEl.addEventListener("input", desenhar);

  // ---------- backup
  document.getElementById("btn-exportar").addEventListener("click", function () {
    var pacote = { app: "RC Fiado Certo", versao: 1,
      exportado_em: new Date().toISOString(),
      clientes: dados.clientes, lancamentos: dados.lancamentos };
    var blob = new Blob([JSON.stringify(pacote, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rc-fiado-backup-" + daquiA(0) + ".json";
    document.body.appendChild(a); a.click(); a.remove();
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
        var pacote = JSON.parse(String(leitor.result));
        if (!pacote || !Array.isArray(pacote.clientes) || !Array.isArray(pacote.lancamentos)) {
          throw new Error("formato");
        }
        var vistos = Object.create(null);
        var DATA_OK = /^\d{4}-\d{2}-\d{2}$/;
        var clientes = pacote.clientes.slice(0, 5000).filter(function (c) {
          if (!c || typeof c.nome !== "string" || !c.nome.trim() || !c.id) return false;
          var k = String(c.id);
          if (vistos[k]) return false;
          vistos[k] = true;
          return true;
        }).map(function (c) {
          return { id: String(c.id), nome: c.nome.trim().slice(0, 80),
            telefone: typeof c.telefone === "string" ? c.telefone.slice(0, 20) : "",
            limite: Math.min(1e9, Math.max(0, Number(c.limite) || 0)) };
        });
        var ids = Object.create(null);
        clientes.forEach(function (c) { ids[c.id] = true; });
        var lancamentos = pacote.lancamentos.slice(0, 50000).filter(function (l) {
          return l && ids[String(l.clienteId)] === true &&
            (l.tipo === "compra" || l.tipo === "pagamento") &&
            isFinite(Number(l.valor)) && Number(l.valor) > 0 && Number(l.valor) <= 1e7;
        }).map(function (l) {
          return { id: String(l.id || uid()), clienteId: String(l.clienteId), tipo: l.tipo,
            valor: Math.round(Number(l.valor) * 100) / 100,
            descricao: typeof l.descricao === "string" ? l.descricao.slice(0, 80) : "",
            data: typeof l.data === "string" && DATA_OK.test(l.data.slice(0, 10)) ? l.data.slice(0, 10) : daquiA(0),
            vencimento: typeof l.vencimento === "string" && DATA_OK.test(l.vencimento.slice(0, 10)) ? l.vencimento.slice(0, 10) : "" };
        });
        if (!clientes.length) throw new Error("vazio");
        if (!window.confirm("Importar " + clientes.length + " cliente(s) do backup?\n" +
            "Isso substitui os dados atuais deste aparelho.")) return;
        dados = { clientes: clientes, lancamentos: lancamentos };
        salvar(); desenhar();
        window.alert("Backup importado: " + clientes.length + " cliente(s).");
      } catch (e) {
        window.alert("Não consegui ler esse arquivo. Use um backup exportado pelo RC Fiado Certo.");
      }
    };
    leitor.readAsText(arquivo);
  });

  salvar();
  desenhar();
})();
