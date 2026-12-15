// RC Preço Certo - custo e preço de venda para quem vende comida e
// artesanato. Protótipo: os dados ficam no navegador deste aparelho
// (localStorage), igual aos outros módulos do RC.
(function () {
  "use strict";

  var CHAVE = "rc_preco_v1";
  // conversão para a unidade base de cada família (g, ml)
  var FAMILIAS = {
    kg: { familia: "massa", fator: 1000 },
    g: { familia: "massa", fator: 1 },
    L: { familia: "volume", fator: 1000 },
    ml: { familia: "volume", fator: 1 },
    un: { familia: "un", fator: 1 },
    pct: { familia: "pct", fator: 1 },
    cx: { familia: "cx", fator: 1 }
  };
  var UNIDADES = Object.keys(FAMILIAS);

  var listaReceitasEl = document.getElementById("lista-receitas");
  var listaIngredientesEl = document.getElementById("lista-ingredientes");
  var vazioEl = document.getElementById("vazio");
  var buscaEl = document.getElementById("busca");
  var formEl = document.getElementById("form-receita");
  var itensEl = document.getElementById("itens-receita");
  var previaEl = document.getElementById("previa");
  var editandoReceitaId = null;
  var editandoIngredienteId = null;

  function lerJSON(chave, padrao) {
    try {
      var v = localStorage.getItem(chave);
      return v ? JSON.parse(v) : padrao;
    } catch (e) { return padrao; }
  }
  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch (e) { /* tudo bem */ }
  }
  function semAcento(texto) {
    return String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }
  function novoId(prefixo) {
    return prefixo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function fmtNum(n) {
    return (Math.round(Number(n) * 100) / 100).toString().replace(".", ",");
  }
  function fmtReais(n) {
    return "R$ " + Number(n || 0).toFixed(2).replace(".", ",");
  }
  function daquiA(dias) {
    var d = new Date();
    d.setDate(d.getDate() + dias);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function exemplos() {
    var ing = [
      { id: "ex-farinha", nome: "Farinha de trigo (exemplo)", preco: 5, quantidade: 1, unidade: "kg" },
      { id: "ex-acucar", nome: "Açúcar (exemplo)", preco: 4.5, quantidade: 1, unidade: "kg" },
      { id: "ex-cenoura", nome: "Cenoura (exemplo)", preco: 6, quantidade: 1, unidade: "kg" },
      { id: "ex-oleo", nome: "Óleo (exemplo)", preco: 8, quantidade: 900, unidade: "ml" },
      { id: "ex-ovos", nome: "Ovos (exemplo)", preco: 18, quantidade: 30, unidade: "un" },
      { id: "ex-fermento", nome: "Fermento em pó (exemplo)", preco: 4, quantidade: 100, unidade: "g" },
      { id: "ex-chocolate", nome: "Chocolate em pó (exemplo)", preco: 12, quantidade: 500, unidade: "g" },
      { id: "ex-leite-cond", nome: "Leite condensado (exemplo)", preco: 6, quantidade: 395, unidade: "g" },
      { id: "ex-embalagem", nome: "Embalagem/caixinha (exemplo)", preco: 20, quantidade: 50, unidade: "un" }
    ];
    var receitas = [
      {
        id: "ex-bolo", nome: "Bolo de cenoura (exemplo)", rendimento: 12,
        margem: 60, taxa: 0,
        itens: [
          { ingredienteId: "ex-cenoura", quantidade: 300, unidade: "g" },
          { ingredienteId: "ex-farinha", quantidade: 300, unidade: "g" },
          { ingredienteId: "ex-acucar", quantidade: 300, unidade: "g" },
          { ingredienteId: "ex-oleo", quantidade: 200, unidade: "ml" },
          { ingredienteId: "ex-ovos", quantidade: 4, unidade: "un" },
          { ingredienteId: "ex-fermento", quantidade: 15, unidade: "g" },
          { ingredienteId: "ex-chocolate", quantidade: 100, unidade: "g" }
        ]
      },
      {
        id: "ex-brigadeiro", nome: "Brigadeiro (exemplo)", rendimento: 25,
        margem: 80, taxa: 15,
        itens: [
          { ingredienteId: "ex-leite-cond", quantidade: 395, unidade: "g" },
          { ingredienteId: "ex-chocolate", quantidade: 50, unidade: "g" },
          { ingredienteId: "ex-embalagem", quantidade: 25, unidade: "un" }
        ]
      }
    ];
    return { ingredientes: ing, receitas: receitas };
  }

  var dados = lerJSON(CHAVE, null);
  if (!dados || !Array.isArray(dados.ingredientes) || !Array.isArray(dados.receitas)) {
    dados = exemplos();
    salvar();
  }
  dados.ingredientes = dados.ingredientes.filter(function (i) {
    return i && typeof i.nome === "string" && Object.prototype.hasOwnProperty.call(FAMILIAS, i.unidade);
  });
  dados.receitas = dados.receitas.filter(function (r) {
    return r && typeof r.nome === "string" && Array.isArray(r.itens) &&
      r.itens.every(function (it) { return it && typeof it === "object"; });
  });

  function ingredientePorId(id) {
    var achado = null;
    dados.ingredientes.forEach(function (i) { if (i.id === id) achado = i; });
    return achado;
  }

  // custo de um item da receita; devolve null se as unidades não combinam
  function custoItem(item) {
    var ing = ingredientePorId(item.ingredienteId);
    if (!ing || !(Number(ing.quantidade) > 0)) return null;
    var fIng = FAMILIAS[ing.unidade];
    var fItem = FAMILIAS[item.unidade];
    if (!fIng || !fItem || fIng.familia !== fItem.familia) return null;
    var qtdIngBase = Number(ing.quantidade) * fIng.fator;
    var qtdItemBase = Number(item.quantidade) * fItem.fator;
    return Number(ing.preco) * (qtdItemBase / qtdIngBase);
  }

  function calcular(receita) {
    var custoTotal = 0;
    var faltando = [];
    receita.itens.forEach(function (item) {
      var c = custoItem(item);
      if (c === null) {
        var ing = ingredientePorId(item.ingredienteId);
        faltando.push(ing ? ing.nome : "ingrediente apagado");
      } else {
        custoTotal += c;
      }
    });
    var rendimento = Math.max(1, Number(receita.rendimento) || 1);
    var margem = Math.max(0, Number(receita.margem) || 0);
    var taxa = Math.min(99, Math.max(0, Number(receita.taxa) || 0));
    var custoUnidade = custoTotal / rendimento;
    // preço que, depois de descontar a taxa do app, deixa custo + margem
    var preco = (custoUnidade * (1 + margem / 100)) / (1 - taxa / 100);
    var lucro = preco * (1 - taxa / 100) - custoUnidade;
    return {
      custoTotal: custoTotal, custoUnidade: custoUnidade,
      preco: preco, lucro: lucro, faltando: faltando
    };
  }

  function desenhar() {
    var termo = semAcento(buscaEl.value.trim());
    var visiveis = dados.receitas.filter(function (r) {
      return !termo || semAcento(r.nome).indexOf(termo) >= 0;
    });

    document.getElementById("res-produtos").textContent = dados.receitas.length;
    document.getElementById("res-ingredientes").textContent = dados.ingredientes.length;
    var lucros = dados.receitas.map(function (r) { return calcular(r).lucro; });
    var lucroMedio = lucros.length
      ? lucros.reduce(function (a, b) { return a + b; }, 0) / lucros.length : 0;
    document.getElementById("res-lucro").textContent = fmtReais(lucroMedio);

    listaReceitasEl.textContent = "";
    vazioEl.hidden = visiveis.length !== 0;
    visiveis.forEach(function (r) {
      var c = calcular(r);
      var li = el("li", "produto");
      var info = el("div", "produto-info");
      info.appendChild(el("strong", "", r.nome));
      var detalhes = [
        "rende " + fmtNum(r.rendimento) + " un",
        "custo " + fmtReais(c.custoUnidade) + "/un",
        "margem " + fmtNum(r.margem) + "%"
      ];
      if (Number(r.taxa) > 0) detalhes.push("taxa app " + fmtNum(r.taxa) + "%");
      info.appendChild(el("span", "suave", detalhes.join(" · ")));
      if (c.faltando.length) {
        info.appendChild(el("span", "alerta-texto",
          "⚠️ Confira: " + c.faltando.join(", ") + " (apagado ou unidade diferente)"));
      }
      li.appendChild(info);

      var numeros = el("div", "produto-qtd preco-numeros");
      numeros.appendChild(el("span", "qtd", fmtReais(c.preco)));
      numeros.appendChild(el("span", "suave",
        "preço sugerido · lucro " + fmtReais(c.lucro) + "/un"));
      li.appendChild(numeros);

      var acoes = el("div", "produto-acoes");
      var btnEditar = el("button", "texto pequeno", "Editar");
      btnEditar.type = "button";
      btnEditar.addEventListener("click", function () { abrirFormReceita(r); });
      var btnApagar = el("button", "texto pequeno perigo", "Apagar");
      btnApagar.type = "button";
      btnApagar.addEventListener("click", function () {
        if (window.confirm("Apagar " + r.nome + "?")) {
          dados.receitas = dados.receitas.filter(function (x) { return x.id !== r.id; });
          salvar(); desenhar();
        }
      });
      acoes.appendChild(btnEditar);
      acoes.appendChild(btnApagar);
      li.appendChild(acoes);
      listaReceitasEl.appendChild(li);
    });

    listaIngredientesEl.textContent = "";
    dados.ingredientes.forEach(function (ing) {
      var li = el("li", "produto");
      var cab = el("div", "produto-cab");
      cab.appendChild(el("strong", "", ing.nome));
      cab.appendChild(el("span", "suave",
        fmtReais(ing.preco) + " por " + fmtNum(ing.quantidade) + " " + ing.unidade));
      li.appendChild(cab);
      var acoes = el("div", "produto-acoes");
      var btnEditar = el("button", "texto pequeno", "Editar");
      btnEditar.type = "button";
      btnEditar.addEventListener("click", function () { abrirFormIngrediente(ing); });
      var btnApagar = el("button", "texto pequeno perigo", "Apagar");
      btnApagar.type = "button";
      btnApagar.addEventListener("click", function () {
        var usado = dados.receitas.some(function (r) {
          return r.itens.some(function (it) { return it.ingredienteId === ing.id; });
        });
        var aviso = usado
          ? ing.nome + " é usado em algum produto; apagar vai deixar o custo incompleto. Apagar mesmo assim?"
          : "Apagar " + ing.nome + "?";
        if (window.confirm(aviso)) {
          dados.ingredientes = dados.ingredientes.filter(function (x) { return x.id !== ing.id; });
          salvar(); desenhar();
        }
      });
      acoes.appendChild(btnEditar);
      acoes.appendChild(btnApagar);
      li.appendChild(acoes);
      listaIngredientesEl.appendChild(li);
    });
  }

  // ---------- formulário de receita (itens dinâmicos)
  function linhaItem(item) {
    var linha = el("div", "item-receita");
    var sel = document.createElement("select");
    sel.className = "item-ingrediente";
    sel.setAttribute("aria-label", "Ingrediente");
    dados.ingredientes.forEach(function (ing) {
      var op = document.createElement("option");
      op.value = ing.id;
      op.textContent = ing.nome;
      sel.appendChild(op);
    });
    if (item) sel.value = item.ingredienteId;

    var qtd = document.createElement("input");
    qtd.type = "number";
    qtd.min = "0";
    qtd.step = "any";
    qtd.className = "item-quantidade";
    qtd.placeholder = "Qtd.";
    qtd.setAttribute("aria-label", "Quantidade usada");
    qtd.value = item ? item.quantidade : "";

    var selUn = document.createElement("select");
    selUn.className = "item-unidade";
    selUn.setAttribute("aria-label", "Unidade");
    UNIDADES.forEach(function (u) {
      var op = document.createElement("option");
      op.value = u;
      op.textContent = u;
      selUn.appendChild(op);
    });
    var ingAtual = ingredientePorId(sel.value);
    selUn.value = item ? item.unidade : (ingAtual ? ingAtual.unidade : "g");

    var btnRemover = el("button", "texto pequeno perigo", "✕");
    btnRemover.type = "button";
    btnRemover.setAttribute("aria-label", "Remover ingrediente");
    btnRemover.addEventListener("click", function () {
      linha.remove();
      atualizarPrevia();
    });

    sel.addEventListener("change", function () {
      var ing = ingredientePorId(sel.value);
      if (ing) selUn.value = ing.unidade;
      atualizarPrevia();
    });
    qtd.addEventListener("input", atualizarPrevia);
    selUn.addEventListener("change", atualizarPrevia);

    linha.appendChild(sel);
    linha.appendChild(qtd);
    linha.appendChild(selUn);
    linha.appendChild(btnRemover);
    return linha;
  }

  function lerItensDoForm() {
    var itens = [];
    itensEl.querySelectorAll(".item-receita").forEach(function (linha) {
      var id = linha.querySelector(".item-ingrediente").value;
      var qtd = Number(linha.querySelector(".item-quantidade").value);
      var unidade = linha.querySelector(".item-unidade").value;
      if (id && qtd > 0) itens.push({ ingredienteId: id, quantidade: qtd, unidade: unidade });
    });
    return itens;
  }

  function receitaDoForm() {
    return {
      nome: document.getElementById("f-nome").value.trim(),
      rendimento: Math.max(1, Number(document.getElementById("f-rendimento").value) || 1),
      margem: Math.max(0, Number(document.getElementById("f-margem").value) || 0),
      taxa: Math.min(99, Math.max(0, Number(document.getElementById("f-taxa").value) || 0)),
      itens: lerItensDoForm()
    };
  }

  function atualizarPrevia() {
    var r = receitaDoForm();
    if (!r.itens.length) {
      previaEl.textContent = "Adicione os ingredientes para ver o custo e o preço sugerido.";
      return;
    }
    var c = calcular(r);
    previaEl.textContent =
      "Custo da receita: " + fmtReais(c.custoTotal) +
      " · custo por unidade: " + fmtReais(c.custoUnidade) +
      " · preço sugerido: " + fmtReais(c.preco) +
      " · lucro por unidade: " + fmtReais(c.lucro) +
      (c.faltando.length ? " · ⚠️ confira: " + c.faltando.join(", ") : "");
  }

  function abrirFormReceita(r) {
    if (!dados.ingredientes.length) {
      window.alert("Cadastre pelo menos um ingrediente aqui embaixo primeiro.");
      document.getElementById("i-nome").focus();
      return;
    }
    editandoReceitaId = r ? r.id : null;
    document.getElementById("form-titulo").textContent = r ? "Editar produto" : "Novo produto";
    document.getElementById("f-nome").value = r ? r.nome : "";
    document.getElementById("f-rendimento").value = r ? r.rendimento : 1;
    document.getElementById("f-margem").value = r ? r.margem : 60;
    document.getElementById("f-taxa").value = r ? r.taxa : 0;
    itensEl.textContent = "";
    var itens = r && r.itens.length ? r.itens : [null];
    itens.forEach(function (item) { itensEl.appendChild(linhaItem(item)); });
    formEl.hidden = false;
    atualizarPrevia();
    formEl.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("f-nome").focus();
  }

  document.getElementById("btn-novo").addEventListener("click", function () { abrirFormReceita(null); });
  document.getElementById("btn-cancelar").addEventListener("click", function () {
    formEl.hidden = true; editandoReceitaId = null;
  });
  document.getElementById("btn-add-item").addEventListener("click", function () {
    itensEl.appendChild(linhaItem(null));
    atualizarPrevia();
  });
  ["f-rendimento", "f-margem", "f-taxa"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", atualizarPrevia);
  });

  formEl.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var r = receitaDoForm();
    if (!r.nome) return;
    if (!r.itens.length) {
      window.alert("Adicione pelo menos um ingrediente com quantidade.");
      return;
    }
    var c = calcular(r);
    if (c.faltando.length) {
      window.alert("Confira estes ingredientes (unidade diferente da cadastrada): " +
        c.faltando.join(", ") + ".\nEx.: se cadastrou em kg, use kg ou g na receita.");
      return;
    }
    if (editandoReceitaId) {
      dados.receitas.forEach(function (x) {
        if (x.id === editandoReceitaId) Object.assign(x, r);
      });
    } else {
      r.id = novoId("r");
      dados.receitas.unshift(r);
    }
    salvar();
    formEl.hidden = true; editandoReceitaId = null;
    desenhar();
  });

  buscaEl.addEventListener("input", desenhar);

  // ---------- formulário de ingrediente
  var formIngEl = document.getElementById("form-ingrediente");
  function abrirFormIngrediente(ing) {
    editandoIngredienteId = ing.id;
    document.getElementById("i-nome").value = ing.nome;
    document.getElementById("i-preco").value = ing.preco;
    document.getElementById("i-quantidade").value = ing.quantidade;
    document.getElementById("i-unidade").value = ing.unidade;
    document.getElementById("btn-salvar-ingrediente").textContent = "Salvar alteração";
    document.getElementById("btn-cancelar-ingrediente").hidden = false;
    formIngEl.scrollIntoView({ behavior: "smooth", block: "center" });
    document.getElementById("i-nome").focus();
  }
  function limparFormIngrediente() {
    editandoIngredienteId = null;
    formIngEl.reset();
    document.getElementById("btn-salvar-ingrediente").textContent = "Salvar ingrediente";
    document.getElementById("btn-cancelar-ingrediente").hidden = true;
  }
  document.getElementById("btn-cancelar-ingrediente")
    .addEventListener("click", limparFormIngrediente);

  formIngEl.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var ing = {
      nome: document.getElementById("i-nome").value.trim().slice(0, 60),
      preco: Math.max(0, Number(document.getElementById("i-preco").value) || 0),
      quantidade: Number(document.getElementById("i-quantidade").value) || 0,
      unidade: document.getElementById("i-unidade").value
    };
    if (!ing.nome || ing.quantidade <= 0) {
      window.alert("Informe o nome e uma quantidade maior que zero.");
      return;
    }
    if (editandoIngredienteId) {
      dados.ingredientes.forEach(function (x) {
        if (x.id === editandoIngredienteId) Object.assign(x, ing);
      });
    } else {
      ing.id = novoId("i");
      dados.ingredientes.push(ing);
    }
    salvar();
    limparFormIngrediente();
    desenhar();
  });

  // ---------- backup (exportar / importar)
  document.getElementById("btn-exportar").addEventListener("click", function () {
    var pacote = {
      app: "RC Preço Certo",
      versao: 1,
      exportado_em: new Date().toISOString(),
      ingredientes: dados.ingredientes,
      receitas: dados.receitas
    };
    var blob = new Blob([JSON.stringify(pacote, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rc-preco-certo-backup-" + daquiA(0) + ".json";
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
        var pacote = JSON.parse(String(leitor.result));
        if (!pacote || !Array.isArray(pacote.ingredientes) ||
            !Array.isArray(pacote.receitas)) throw new Error("formato");
        var ingredientes = pacote.ingredientes.slice(0, 3000).filter(function (i) {
          return i && typeof i.nome === "string" && i.nome.trim() &&
            isFinite(Number(i.quantidade)) && Number(i.quantidade) > 0 &&
            Object.prototype.hasOwnProperty.call(FAMILIAS, i.unidade);
        }).map(function (i, idx) {
          return {
            id: typeof i.id === "string" && i.id ? i.id : "imp-i" + idx,
            nome: i.nome.trim().slice(0, 60),
            preco: Math.min(1e9, Math.max(0, Number(i.preco) || 0)),
            quantidade: Math.min(1e9, Number(i.quantidade)),
            unidade: i.unidade
          };
        });
        var idsValidos = Object.create(null);
        ingredientes.forEach(function (i) { idsValidos[i.id] = true; });
        var receitas = pacote.receitas.slice(0, 3000).filter(function (r) {
          return r && typeof r.nome === "string" && r.nome.trim() &&
            Array.isArray(r.itens);
        }).map(function (r, idx) {
          return {
            id: typeof r.id === "string" && r.id ? r.id : "imp-r" + idx,
            nome: r.nome.trim().slice(0, 80),
            rendimento: Math.min(1e6, Math.max(1, Number(r.rendimento) || 1)),
            margem: Math.min(10000, Math.max(0, Number(r.margem) || 0)),
            taxa: Math.min(99, Math.max(0, Number(r.taxa) || 0)),
            itens: r.itens.filter(function (it) {
              return it && idsValidos[it.ingredienteId] === true &&
                isFinite(Number(it.quantidade)) && Number(it.quantidade) > 0 &&
                Object.prototype.hasOwnProperty.call(FAMILIAS, it.unidade);
            }).map(function (it) {
              return { ingredienteId: it.ingredienteId,
                       quantidade: Math.min(1e9, Number(it.quantidade)), unidade: it.unidade };
            })
          };
        }).filter(function (r) { return r.itens.length; });
        if (!ingredientes.length && !receitas.length) throw new Error("vazio");
        if (!window.confirm("Importar " + receitas.length + " produto(s) e " +
            ingredientes.length + " ingrediente(s) do backup?\n" +
            "Isso substitui os dados atuais deste aparelho.")) return;
        dados = { ingredientes: ingredientes, receitas: receitas };
        salvar(); desenhar();
        window.alert("Backup importado: " + receitas.length + " produto(s) e " +
          ingredientes.length + " ingrediente(s).");
      } catch (e) {
        window.alert("Não consegui ler esse arquivo. Use um backup exportado pelo RC Preço Certo.");
      }
    };
    leitor.readAsText(arquivo);
  });

  desenhar();
})();
