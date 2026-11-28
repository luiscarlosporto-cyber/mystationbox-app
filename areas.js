/* mystationbox · menu por áreas (Fase 1 da reorganização aprovada a 01/11/2026).
 * 8 áreas fixas; cada uma tem páginas. Uma página é uma vista desta app (v-…) ou uma parte do módulo de stock,
 * que continua a ser o mesmo código (stock-tabaco-central), embutido sem cabeçalho nem menu próprios: aqui
 * escolhe-se o separador e mostram-se só os cartões dessa página. Nada foi apagado: tudo mudou de sítio. */
"use strict";
var AREAS = [
  {id: "col", n: "🏠 Início", func: 1, p: [["col", "Início"], ["fsc", "Formação"], ["seg", "Segurança"], ["per", "Perfil"], ["far", "Fardamento"]]},   // Área do Colaborador (26/11/2026, «sim» do dono): só contas de colaborador (func), app/colaborador.js
  // reorganização de 10/11/2026 (dono, «avança com tudo»): campo b = bloco do menu (Dia a dia · Controlo · Gestão). Terceiro campo de cada página: g = subgrupo, adm = só administrador.
  {id: "ini", n: "🏠 Painel", b: "Dia a dia", adm: 1, p: [["ini", "Painel de Gestão"], ["avi", "OCTAN AI"]]},
  {id: "cx", n: "💶 Caixa", adm: 1, p: [["reg", "Registo diário"], ["sai", "Saídas de caixa", {g: "Saídas e dívidas"}], ["cdv", "Clientes a dever", {g: "Saídas e dívidas"}], ["div", "Acordos de dívida", {g: "Saídas e dívidas"}], ["mes", "Mês dia a dia", {g: "Mês"}], ["fun", "Por colaborador", {g: "Mês"}], ["his", "Histórico"]]},   // «Mês dia a dia» e «Por colaborador» vieram de Resultados e «Acordos de dívida» de Equipa (auditoria de 28/11/2026, «siga» do dono)   // «Clientes a dever» 19/11/2026 (só Penafiel): app/caixa_pnf.js
  {id: "cmb", n: "⛽ Combustível", adm: 1, p: [["comb", "Entradas de combustível"], ["pre", "Preços ENSE", {g: "ENSE"}], ["ense", "Reporte mensal ENSE", {g: "ENSE"}], ["red", "Redução Repsol", {g: "Preços"}]]},   // «Redução Repsol» 16/11/2026: app/reducao.js
  {id: "stk", n: "📦 Stock", p: [["contar", "Contar"], ["art", "Artigos"], ["fal", "Em falta"], ["ler", "Ler código"], ["stock", "Stock atual", {nfunc: 1}], ["inv", "Inventário"], ["mov", "Movimentos"]]},
  {id: "cpr", n: "🛒 Compras", adm: 1, p: [["enc", "Por aprovar"], ["nova", "Nova encomenda"], ["comh", "Encomendas feitas"], ["sug", "Sugeridas pelos funcionários"], ["ent", "Entrada de mercadoria", {g: "Receções"}], ["dig", "Digitalizar fatura", {g: "Receções"}], ["fad", "Faturas da Adelaide", {g: "Receções"}], ["forn", "Por fornecedor", {g: "Fornecedores"}]]},   // «Por fornecedor» veio da área Fornecedores (28/11/2026)
  {id: "avr", n: "🛠️ Avarias", p: [["avn", "Comunicar avaria"], ["avg", "Gestão de avarias"]]},   // 25/11/2026, aprovado pelo dono: app/avarias.js (todos os perfis)
  /* Controlo e resultados (Fase 2 da auditoria de 28/11/2026, «sim» do dono): junta as antigas áreas Conferências, Fornecedores (Despesas),
     Resultados, Fraude e Documentos. As páginas são as mesmas, com os mesmos endereços; só mudaram de sítio. */
  {id: "ctl", n: "💰 Controlo e resultados", b: "Controlo", adm: 1, p: [["fcm", "Fechar o mês"], ["rep", "Repsol e Multibanco", {g: "Conferências"}], ["tms", "Fecho mensal TMS", {g: "Conferências"}], ["ban", "Banco", {g: "Conferências"}], ["liv", "Livro de movimentos", {g: "Conferências"}],
    ["cdm", "Conta do mês", {g: "Resultados"}], ["luc", "Lucro (margens)", {g: "Resultados"}], ["dsp", "Despesas", {g: "Resultados"}],
    ["ven", "Vendas e margens", {g: "Vendas"}], ["va", "Relatório de vendas", {g: "Vendas"}], ["maq", "Máquina de tabaco", {g: "Vendas"}], ["cmp", "Comparar estações", {g: "Vendas"}],
    ["fra", "Fraude", {g: "Análise"}],
    ["car", "Carregar documentos", {g: "Contabilidade"}], ["doc", "Documentos e procura", {g: "Contabilidade"}], ["kms", "Mapa de kms do gerente", {g: "Contabilidade"}]]},   // Fraude: só administrador, como desde 12/11/2026
  {id: "eqp", n: "👥 Equipa", b: "Gestão", p: [["hor", "Horário"], ["eq", "Equipa e acessos", {adm: 1}], ["pto", "Ponto Digital"], ["ptg", "Gestão de Picagens", {adm: 1}], ["ptf", "Fecho do mês", {adm: 1}], ["fdm", "Fardamento", {adm: 1}], ["fsa", "Formação", {adm: 1}], ["sga", "Segurança", {adm: 1}]]},
  {id: "def", n: "⚙️ Definições", adm: 1, p: [["rgr", "Regras por módulo"], ["mrg", "Margens e custos"], ["prod", "Produtos e códigos"], ["cfg", "Configuração do stock"]]}
];
/* páginas do módulo de stock: separador e cartões (pelo título, ou "#id" do cartão) a mostrar ou esconder.
   O cartão da encomenda muda de título ("Encomenda LOGISTA · Penafiel · por validar"), por isso vai pelo id. */
var NEXP = {
  contar: {tab: "count", hide: ["Encomenda para validar", "#ordCard"]},
  enc: {tab: "count", only: ["Encomenda para validar", "#ordCard"], vazio: "Não há encomendas por aprovar nesta estação. Faça uma em Compras → Nova encomenda."},
  ler: {tab: "scan"}, stock: {tab: "stock"}, inv: {tab: "inventory"},
  nova: {tab: "settings", only: ["Encomenda a partir das vendas", "Encomenda manual"]},
  ent: {tab: "settings", only: ["Entrada de mercadoria"]},
  maq: {tab: "settings", only: ["Vendas da máquina de tabaco"]},
  prod: {tab: "settings", only: ["Gestão de produtos"]},
  cfg: {tab: "settings", only: ["Configuração da base de dados central", "Importante"]}
};
var VISTA_DA = {avi: "avi", ini: "ini", reg: "reg", sai: "sai", his: "his", ven: "tab", comh: "tab", mov: "tab", rep: "rep", tms: "tms", mes: "mes", fun: "fun", eq: "ges", luc: "luc", cdm: "cdm", mrg: "mrg", comb: "comb", ense: "ense", va: "va", kms: "kms", pre: "pre", dig: "dig", dsp: "dsp", ban: "ban", liv: "liv", fra: "fra", div: "div", pto: "pto", ptg: "ptg", ptf: "ptf", art: "art", fal: "fal", sug: "sug", col: "col", per: "per", far: "far", fdm: "fdm", fsc: "fsc", fsa: "fsa", seg: "seg", sga: "seg", red: "red", fad: "fad", cdv: "cdv", avn: "avn", avg: "avg", cmp: "cmp", doc: "doc", hor: "hor", forn: "forn", car: "car", fcm: "fcm", rgr: "rgr"};   // cmp, doc, hor, forn e car: vistas criadas por beta/paginas.js
/* Tudo o que define o menu está neste ficheiro (auditoria de 28/11/2026, «siga» do dono): AREAS (áreas e páginas), VISTA_DA,
   NEXP, GESTOR_PAGINAS e MENU (ícones, páginas com separadores, barras do telemóvel). beta/beta.js e beta/paginas.js só desenham.
   Testes: node app/testes/menu.js (cada página aparece a quem deve e só a quem deve). */
var MENU = {
  /* ícone de cada área (letra do conjunto ICONES de beta/beta.js) */
  icones: {col: "n", avr: "w", ini: "p", cx: "t", cmb: "g", stk: "c", cpr: "h", ctl: "d", eqp: "u", def: "a"},
  /* páginas que no menu são uma só, com separadores em cima */
  grupos: [{n: "Receções", p: ["ent", "dig", "fad"]}, {n: "Vendas", p: ["ven", "va", "maq", "cmp"]}, {n: "Resultado do mês", p: ["cdm", "luc"]}],
  /* barra do telemóvel do colaborador (Área do Colaborador, 26/11/2026): páginas, não áreas; [página, nome, ícone, área que a acende] */
  barraCol: [["col", "Início", "n"], ["pto", "Ponto", "q"], ["hor", "Horário", "y"], ["art", "Stock", "c", "stk"], ["per", "Perfil", "e"]],
  /* barra do telemóvel dos outros perfis: áreas; as restantes ficam em «Mais» */
  barraTel: function () { return window.GESTOR ? ["cx", "ctl", "avr"] : ADMIN ? ["ini", "cx", "avr", "eqp"] : ["col", "stk", "avr", "eqp"]; }   // administrador: Avarias e Equipa à mão no telemóvel (Fase 2, 28/11/2026)
};
var PAGINA = "ini";
/* confirmação: na beta é uma janela da app; na versão atual continua a do navegador */
function msbConfirma(t, acao) { return window.MSB_NAV ? MSB_NAV.confirma(t, acao) : Promise.resolve(confirm(t)); }
/* Gestor de estação (dono, 19/11/2026): administrador externo de uma estação, só com estas páginas (msb_gestores; as regras de acesso estão na base de dados) */
var GESTOR_PAGINAS = {reg: 1, sai: 1, cdv: 1, his: 1, ven: 1, va: 1, maq: 1, rep: 1, tms: 1, liv: 1, avn: 1, avg: 1};   // Avarias (25/11/2026): todas as contas   // Livro de movimentos: sim do dono, 19/11/2026 (sem fechar o mês)
function paraGestor(x) { return !window.GESTOR || GESTOR_PAGINAS[x[0]]; }
function soColab() { return !ADMIN && !window.GESTOR; }
function areasVisiveis() { return AREAS.filter(function (a) { return (ADMIN || !a.adm) && (!a.func || soColab()) && a.p.some(paraGestor); }); }
function paginasDe(a) { return a.p.filter(function (x) { return (ADMIN || !(x[2] && x[2].adm)) && !(x[2] && x[2].nfunc && soColab()) && paraGestor(x); }); }   // nfunc: o colaborador não vê (Stock atual, 26/11/2026)
/* primeira página de quem entra: o funcionário só vê Stock e Horário (dono, 10/11/2026) */
function inicio() { return window.GESTOR ? "reg" : ADMIN ? "ini" : "col"; }   // colaborador: Início da Área do Colaborador (26/11/2026; antes «contar»)
function areaDe(pg) { return AREAS.find(function (a) { return a.p.some(function (x) { return x[0] === pg; }); }); }

function montarMenu() {
  if (!$("#equipa").parentElement.matches("#v-ges")) $("#v-ges").appendChild($("#equipa"));
  AREAS_TEL = MENU.barraTel();   // colaborador: Avarias na barra do telemóvel (25/11/2026); Início (26/11/2026). Na beta a barra do colaborador é BARRA_COL (beta.js)
  if (!ADMIN) AREAS.find(function (x) { return x.id === "eqp"; }).n = "👥 Horário e ponto";   // o funcionário tem o Horário e o Ponto Digital (25/11/2026) nesta área
  if (window.MSB_NAV) { MSB_NAV.montar(); if (window.notifMontar) notifMontar(); ir(inicio()); if (ADMIN && window.tmsEmail) setTimeout(tmsEmail, 1500); if (window.pdocLink) pdocLink(); return; }   // navegação da beta; #doc=… abre um documento
  var vis = areasVisiveis(), mais = vis.some(function (a) { return AREAS_TEL.indexOf(a.id) < 0; });
  $("#areas").innerHTML = vis.map(function (a) { var i = a.n.indexOf(" "); return "<button data-a='" + a.id + "'" + (AREAS_TEL.indexOf(a.id) < 0 ? " class='extra'" : "") + "><i>" + a.n.slice(0, i) + "</i><span>" + (a.c ? "<em class='lg'>" + a.n.slice(i + 1) + "</em><em class='cu'>" + a.c + "</em>" : a.n.slice(i + 1)) + "</span></button>"; }).join("") +
    (mais ? "<button data-a='mais' class='so-tel'><i>☰</i><span>Mais</span></button>" : "");
  $$("#areas button").forEach(function (b) { b.onclick = function () { if (b.dataset.a === "mais") return abrirMais(); $("#maisMenu").hidden = true; var a = AREAS.find(function (x) { return x.id === b.dataset.a; }); ir(paginasDe(a)[0][0]); }; });
  ir(inicio());
  if (window.notifMontar) notifMontar();   // sino das notificações (avarias), em todas as contas
}
function marcar(pg) {
  PAGINA = pg; var a = areaDe(pg) || AREAS[0];
  if (window.MSB_NAV) return MSB_NAV.marcar(pg, a);
  $$("#areas button").forEach(function (b) { b.classList.toggle("on", b.dataset.a === a.id || (b.dataset.a === "mais" && AREAS_TEL.indexOf(a.id) < 0)); });
  var ps = paginasDe(a), gr = "";
  $("#subnav").innerHTML = ps.length > 1 ? ps.map(function (x) { var g = (x[2] && x[2].g) || "", t = g && g !== gr ? "<span class='subg'>" + g + "</span>" : ""; gr = g || gr; return t + "<button data-p='" + x[0] + "'" + (x[0] === pg ? " class='on'" : "") + ">" + x[1] + "</button>"; }).join("") : "";
  $$("#subnav button").forEach(function (b) { b.onclick = function () { ir(b.dataset.p); }; });
}
/* ir para uma página (também chamado pelo módulo de stock, ex.: depois de criar uma encomenda) */
function ir(pg) {
  var a = areaDe(pg), ent = a && a.p.find(function (x) { return x[0] === pg; }); if (!a || (a.adm && !ADMIN) || (a.func && !soColab()) || (ent[2] && ent[2].adm && !ADMIN) || (ent[2] && ent[2].nfunc && soColab()) || !paraGestor([pg])) { pg = inicio(); a = areaDe(pg); }
  if (NEXP[pg]) { vistaBase("nex"); marcar(pg); nexMostrar(pg); }
  else {
    var v = VISTA_DA[pg] || pg;
    if (v === "tab") TAB_PARTE = pg;
    vistaBase(v); marcar(pg);
  }
  window.scrollTo(0, 0);
}
window.msbIr = ir;
/* as vistas antigas chamam vista("reg"), etc.: passam a acertar também o menu */
var vistaBase = vista;
vista = function (v) { var pg = Object.keys(VISTA_DA).find(function (k) { return VISTA_DA[k] === v; }) || v; vistaBase(v); if (areaDe(pg)) marcar(pg); };
window.depoisVista = function (v) {
  if (v === "dig" && !FD) carregarFaturasDig();
  if (v === "ini") carregarInicio();
  if (v === "tms") carregarTMS();
  if (v === "ges") carregarEquipa();
  if (v === "luc") carregarLucro();
  if (v === "mrg") carregarMargens();
  if (v === "comb") carregarEntradasComb();
  if (v === "ense") carregarENSE();
  if (v === "va") carregarVendasArtigos();
  if (v === "kms") carregarKms();
  if (v === "pre") carregarPrecos();
  if (v === "avi") carregarAvisos();
  if (v === "dsp") carregarDespesas();
  if (v === "cdm") carregarConta();
  if (v === "ban") carregarBanco();
  if (v === "liv") carregarNucleo();
  if (v === "fra") carregarFraude();
  if (v === "fcm") carregarFecho();
  if (v === "rgr") carregarRegras();   // Definições → Regras por módulo (28/11/2026): app/definicoes.js   // Fechar o mês (Fase 3 da auditoria, 28/11/2026): app/fecho_mes.js
  if (v === "div") carregarDividas();
  if (v === "red") carregarReducao();
  if (v === "fad") carregarFad();
  if (v === "cdv") carregarClientesDever();
  if (v === "pto") carregarPonto();
  if (v === "ptg") carregarPtg();
  if (v === "ptf") carregarPtf();
  if (v === "far") carregarFarda();   // Fardamento (27/11/2026): app/fardas.js
  if (v === "fdm") carregarFdm();
  if (v === "fsc") carregarFsc();   // Formação & Segurança (28/11/2026): app/cursos.js (colaborador) e app/cursos_editor.js (administrador)
  if (v === "fsa") carregarFsa();
  if (v === "seg") carregarSeg();   // Segurança (28/11/2026): extintores, app/extintores.js
  if (v !== "fsc" && window.fscParar) fscParar();
  if (window.fardaObrigatoria) fardaObrigatoria(v);
  if ($("#avRO")) $("#avRO").hidden = ADMIN || ["avn", "avg", "col", "per", "far", "fsc", "seg", "fal", "art", "pto", "hor"].indexOf(v) >= 0;   // nas Avarias, Em falta, Ponto e Área do Colaborador o colaborador também regista ou só consulta o que é seu: o aviso «só consultar» não se aplica
  if (v === "avn") carregarAvNova();
  if (v === "avg") carregarAvGestao();
  if (window.camParar) camParar();   // Artigos e Artigos em falta (25/11/2026): a câmara desliga-se ao mudar de página
  if (v === "art") carregarArtigos();
  if (v === "fal") carregarArtigosFalta();
  if (v === "col") carregarColab();
  if (v === "per") carregarPerfil();
  if (v === "sug") carregarSugeridas();
};

/* ---------------- módulo de stock embutido ---------------- */
var NEX_URL = "/stock-tabaco-central/", NEX_EST = null, NEX_PRONTO = false, NEX_PEND = null;
function prepararNexStock() {
  try {
    localStorage.setItem("stc_company", JSON.stringify(EST));
    var c = JSON.parse(localStorage.getItem("stc_cloud") || "null");
    if (!c || !c.url || !c.key) localStorage.setItem("stc_cloud", JSON.stringify({url: MSB_CONFIG.url, key: MSB_CONFIG.key}));
  } catch (e) { /* sem armazenamento: o módulo pede o login lá dentro */ }
}
/* mensagens do módulo de stock (dentro do iframe ficavam escondidas atrás da barra de baixo) */
window.msbAviso = function (t) {
  var e = $("#msbAviso"); if (!e) { e = document.createElement("div"); e.id = "msbAviso"; document.body.appendChild(e); }
  var mau = /erro|não |falh|vazia|sem /i.test(t);
  e.className = mau ? "msgErr" : "msgOk"; e.textContent = (mau ? "⚠ " : "✓ ") + t;
  e.style.cssText = "position:fixed;left:12px;right:12px;top:12px;z-index:100;padding:12px 14px;border-radius:12px;font-weight:600;box-shadow:0 6px 24px rgba(0,0,0,.25)";
  clearTimeout(window.msbAviso.t); window.msbAviso.t = setTimeout(function () { e.remove(); }, mau ? 8000 : 4000);
  e.onclick = function () { e.remove(); };
};
function nexDoc() { try { var f = $("#nexFrame"); return f && f.contentDocument; } catch (e) { return null; } }
function nexAjustar() {
  var d = nexDoc(); if (!d || !d.head || d.getElementById("msb-embed")) return;
  var st = d.createElement("style"); st.id = "msb-embed";
  st.textContent = "header,nav,footer{display:none!important}main{padding-top:4px!important}body{background:transparent!important}" + (window.MSB_NAV ? MSB_NAV.nexCss : "");
  d.head.appendChild(st);
  if (window.MSB_NAV) MSB_NAV.limpar(d.body);
}
function nexMostrar(pg) {
  var box = $("#nexBox");
  if (NEX_EST !== EST || !$("#nexFrame")) {
    prepararNexStock(); NEX_EST = EST; NEX_PRONTO = false; if (typeof MAQ_AUTO !== "undefined") MAQ_AUTO = "";
    box.innerHTML = "<iframe id='nexFrame' title='Stock e encomendas' src='" + NEX_URL + "?msb=" + Date.now() + "' allow='camera; clipboard-write' style='width:100%;height:calc(100dvh - 170px);min-height:520px;border:0;border-radius:12px;background:transparent'></iframe><div id='nexVazio' class='vazio' hidden></div>";
    $("#nexFrame").addEventListener("load", function () { NEX_PRONTO = true; nexAjustar(); if (NEX_PEND) nexAplicar(NEX_PEND); });
  }
  NEX_PEND = pg;
  if (NEX_PRONTO) nexAplicar(pg);
}
var NEX_OBS = null, NEX_T0 = 0;
function nexAplicar(pg) {
  var cfg = NEXP[pg], d = nexDoc(); if (!cfg || !d) return;
  nexAjustar();
  var b = d.querySelector("nav button[data-tab='" + cfg.tab + "']");
  if (!b) { setTimeout(function () { if (PAGINA === pg) nexAplicar(pg); }, 400); return; }   // ainda a entrar
  b.click(); NEX_T0 = Date.now();
  var sec = d.getElementById("tab-" + cfg.tab);
  if (sec) Array.prototype.forEach.call(sec.querySelectorAll(".card"), function (c) {
    if (c.parentElement !== sec) return;
    var h = c.querySelector("h2"), t = h ? h.textContent.trim() : "", em = function (l) { return !!l && (l.indexOf(t) >= 0 || (c.id && l.indexOf("#" + c.id) >= 0)); };
    c.style.display = (cfg.only ? em(cfg.only) : !em(cfg.hide)) ? "" : "none";
  });
  /* as encomendas chegam do servidor depois: vigiar os cartões e decidir o "vazio" só quando já carregou */
  if (NEX_OBS) NEX_OBS.disconnect();
  try { NEX_OBS = new d.defaultView.MutationObserver(function () { if (NEXP[PAGINA]) nexVis(PAGINA); }); NEX_OBS.observe(d.body, {subtree: true, attributes: true, attributeFilter: ["class"], childList: true}); } catch (e) { NEX_OBS = null; }
  nexVis(pg);
  try { d.defaultView.scrollTo(0, 0); } catch (e) { /* nada */ }
  if (pg === "maq" && typeof maqAuto === "function") { try { maqVigiar(d.defaultView); } catch (e) { /* nada */ } maqAuto(); if (typeof maqTurnosAuto === "function") maqTurnosAuto(); }

}
function nexVis(pg) {
  var cfg = NEXP[pg], d = nexDoc(); if (!cfg || !d) return;
  var sec = d.getElementById("tab-" + cfg.tab), vis = 0;
  if (sec) Array.prototype.forEach.call(sec.querySelectorAll(".card"), function (c) { if (c.parentElement === sec && c.style.display !== "none" && !c.classList.contains("hidden")) vis++; });
  var vz = $("#nexVazio"), espera = cfg.vazio && !vis && Date.now() - NEX_T0 < 6000;
  vz.hidden = !(cfg.vazio && !vis); vz.textContent = espera ? "A carregar…" : (cfg.vazio || "");
  $("#nexFrame").style.display = vz.hidden ? "" : "none";
  if (espera) setTimeout(function () { if (PAGINA === pg) nexVis(pg); }, 1000);
}

/* ---------------- Início ---------------- */
function hojeISO(n) { var d = new Date(); d.setDate(d.getDate() + (n || 0)); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function cartao(pg, titulo, grande, texto, tom) { return "<button class='c " + (tom || "") + "' data-p='" + pg + "'><h3>" + titulo + "</h3>" + (grande != null ? "<div class='g'>" + grande + "</div>" : "") + (texto ? "<p>" + texto + "</p>" : "") + "</button>"; }
async function carregarInicio() {
  if (ADMIN && window.MSB_NAV && MSB_NAV.painel) return MSB_NAV.painel();   // painel novo da beta
  var box = $("#iniCorpo"); box.innerHTML = "<div class='mut'>A carregar…</div>";
  try {
    var hoje = hojeISO(0), mes = hoje.slice(0, 7), L = await linhasMes(mes), h = "";
    var dHoje = L.filter(function (r) { return r.dia === hoje; }), dOntem = L.filter(function (r) { return r.dia === hojeISO(-1); });
    var T = {v: 0, d: 0, n: 0}; L.forEach(function (r) { T.v += r.vendas_c || 0; var x = dif(r); if (x != null) { T.d += x; T.n++; } });
    var dia = function (ls, nome) { var v = ls.reduce(function (s, r) { return s + (r.vendas_c || 0); }, 0), df = ls.reduce(function (s, r) { var x = dif(r); return s + (x || 0); }, 0);
      return cartao("reg", nome, ls.length ? fmt(v) + "<small> €</small>" : "—", ls.length ? ls.length + " de 2 turnos registados · diferença " + sinal(df) + " €" : "Nenhum turno registado", ls.length === 2 ? cls(df) === "wn" ? "al" : "ok" : "al"); };
    h += dia(dHoje, "Hoje · " + dmy(hoje).slice(0, 5)) + dia(dOntem, "Ontem · " + dmy(hojeISO(-1)).slice(0, 5));
    h += cartao("mes", "Este mês · vendas", fmt(T.v) + "<small> €</small>", L.length + " turnos · diferença acumulada " + sinal(T.d) + " €", cls(T.d / Math.max(1, T.n)) === "wn" ? "al" : "");
    var sai = await sb.from("msb_saidas").select("valor_c").eq("estacao", EST).is("recebido", null);
    var ns = (sai.data || []).length, vs = (sai.data || []).reduce(function (s, x) { return s + (x.valor_c || 0); }, 0);
    h += cartao("sai", "Saídas por entregar", ns ? fmt(vs) + "<small> €</small>" : "0", ns ? ns + " saída(s) de caixa ainda por entregar" : "Tudo entregue", ns ? "al" : "ok");
    if (ADMIN) {
      try { h = (await cartaoAvisos()) + h; } catch (e) { /* os avisos nunca impedem o Início de abrir */ }
      aviSelo();
      var dias = new Date().getDate() - 1, tem = {}; L.forEach(function (r) { if (r.dia < hoje) tem[r.dia + r.turno] = 1; });
      var falta = 0; for (var i = 1; i <= dias; i++) { var k = mes + "-" + String(i).padStart(2, "0"); if (!tem[k + "t1"]) falta++; if (!tem[k + "t2"]) falta++; }
      h += cartao("mes", "Turnos em falta este mês", String(falta), falta ? "Até ontem, sem registo" : "Todos registados até ontem", falta ? "al" : "ok");
      var o = await sb.from("orders").select("id,lines").eq("company_id", EST).eq("status", "pendente");
      var no = (o.data || []).length;
      h += cartao("enc", "Encomendas por aprovar", String(no), no ? "Abrir para ver o PDF e aprovar" : "Nenhuma à espera", no ? "al" : "ok");
      var ant = addMes(mes, -1), tm = await sb.from("msb_tms").select("chave").eq("estacao", EST).eq("mes", ant).limit(1);
      var temTms = (tm.data || []).length > 0;
      h += cartao("tms", "Fecho TMS de " + new Date(ant + "-15").toLocaleDateString("pt-PT", {month: "long"}), temTms ? "✔" : "—", temTms ? "Importado: ver a conferência" : "Ainda não carregado", temTms ? "ok" : "al");
      var dc = await sb.from("msb_docs").select("emissao").eq("estacao", EST).order("emissao", {ascending: false}).limit(1);
      var ult = dc.data && dc.data[0] && dc.data[0].emissao;
      h += cartao("rep", "Último documento Repsol", ult ? dmy(ult).slice(0, 5) : "—", ult ? "Emitido a " + dmy(ult) : "Nenhum carregado", "");
    }
    h += cartao("contar", "Stock de tabaco", "📦", "Contar, ler códigos e ver o stock", "");
    box.innerHTML = h;
    $$("#iniCorpo [data-p]").forEach(function (b) { b.onclick = function () { ir(b.dataset.p); }; });
  } catch (e) { box.innerHTML = "<div class='bad'>" + esc(falhou(e)) + "</div>"; }
}

/* ---------------- 📥 Carregar ficheiro (um só botão, Fase 3 da proposta) ----------------
 * Reconhece o ficheiro pelo conteúdo e entrega-o ao leitor que já existia, na página certa:
 * folha de turno .xls → Caixa · fotografia de talão → Caixa (fecho digitalizado) · PDF Repsol → Conferências ·
 * fecho mensal TMS .csv → Conferências · relatório de vendas em Excel (.xlsx; CSV recusado: não traz a loja) → pergunta: encomenda (Adelaide/Logista)
 * ou vendas da máquina. Os leitores continuam a confirmar a loja e a recusar o que não reconhecem. */
async function tipoFicheiro(f) {
  var b = new Uint8Array(await f.slice(0, 64).arrayBuffer()), ini = String.fromCharCode.apply(null, b);
  if (/^image\//.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name)) return "foto";
  if (ini.slice(0, 4) === "%PDF") {
    var todo = new TextDecoder("latin1").decode(new Uint8Array(await f.arrayBuffer()));
    if (!/\/Font\b|\/ObjStm\b/.test(todo) && /\/Image\b/.test(todo)) return "fatura";   // PDF digitalizado: só imagem, sem texto
    // relatório de vendas do CBOS (título "CBOS | Resultado turno…") ou documento Repsol
    var txt = new TextDecoder("latin1").decode(new Uint8Array(await f.slice(0, 200000).arrayBuffer()));
    if (ehPrecosPdf(txt)) return "precos";                                                                      // tabela semanal de preços (ENSE)
    if (/Folhas de turno|0046006F006C0068006100730020006400650020007400750072006E006F/i.test(txt)) return "folha";   // FOLHA DE FECHO TURNO MENSAL
    return /00430042004F0053|CBOS/i.test(txt) ? "cbos" : "pdf";                                                    // TURNO POR FORMAS DE COBRANÇA MENSAL
  }
  if (b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0) return "xls";
  if (/^comercio;/i.test(ini.replace(/^﻿/, ""))) return "tms";
  if (b[0] === 0x50 && b[1] === 0x4B) return "vendas";             // relatório de vendas: só Excel (o CSV não diz a loja)
  if (/\.csv$/i.test(f.name)) return "csv";
  return "";
}
function esperarNex(prova, ms) {
  return new Promise(function (ok, ko) {
    var t0 = Date.now();
    (function v() { var w = null; try { w = $("#nexFrame") && $("#nexFrame").contentWindow; } catch (e) { /* nada */ }
      if (w && prova(w)) return ok(w);
      if (Date.now() - t0 > (ms || 20000)) return ko(new Error("o módulo de stock ainda não abriu; tente de novo"));
      setTimeout(v, 300); })();
  });
}
function escolherVendas(f) {
  painel("<h3>📈 Relatório de vendas: " + esc(f.name) + "</h3><p id='vaGuardado' class='mut' style='margin:0'>A guardar o relatório…</p><p class='mut' style='margin:0'>O que quer fazer com ele?</p>" +
    "<div class='bar'><button class='btn' data-v='so'>✔ Só guardar</button><button class='btn p' data-v='tabaco'>🛒 Encomenda de tabaco · ADELAIDE</button><button class='btn az' data-v='aquecido'>🛒 Encomenda de aquecido e recargas · LOGISTA</button><button class='btn' data-v='maq'>📈 Só ver as vendas da máquina</button><button class='btn' data-v=''>Cancelar</button></div>");
  ir("reg");
  /* fica sempre guardado na app (fonte única das vendas por artigo: ENSE, etc.) */
  guardarVendasExcel(f).then(function (r) { var e = $("#vaGuardado"); if (e) { e.className = "msgOk"; e.textContent = "✔ Guardado na app: vendas de " + dmy(r.de) + " a " + dmy(r.ate) + " (" + r.linhas.length + " artigos)."; } })
    .catch(function (e) { var x = $("#vaGuardado"); if (x) { x.className = "msgErr"; x.textContent = "✖ Não ficou guardado: " + falhou(e); } });
  $$("#painel [data-v]").forEach(function (b) { b.onclick = async function () {
    var o = b.dataset.v; fecharPainel(); if (!o) return;
    if (o === "so") { ir("va"); return; }
    ir(o === "maq" ? "maq" : "nova");
    try {
      var w = await esperarNex(function (w) { return o === "maq" ? w.document.getElementById("maqFile") && w.document.getElementById("maqFile").onchange : typeof w.salesChange === "function"; });
      var ev = {target: {files: [await ficheiroNoQuadro(f, w)], value: "", dataset: {sup: o}}};
      if (o === "maq") { maqVigiar(w); w.document.getElementById("maqFile").onchange(ev); } else w.salesChange(ev);
    } catch (e) { status(false, "⚠ " + e.message); }
  }; });
}
function escolherFoto(f) {
  if (!ADMIN) { ir("reg"); $("#fFecho").onchange.call({files: [f], value: ""}); return; }
  ir("reg");
  painel("<h3>📷 " + esc(f.name) + "</h3><p class='mut' style='margin:0'>O que é esta fotografia?</p><div class='bar'><button class='btn p' data-f='fecho'>🧾 Fecho MB ou Solred</button><button class='btn az' data-f='fatura'>📄 Fatura de fornecedor</button><button class='btn' data-f=''>Cancelar</button></div>");
  $$("#painel [data-f]").forEach(function (b) { b.onclick = function () { var o = b.dataset.f; fecharPainel();
    if (o === "fecho") $("#fFecho").onchange.call({files: [f], value: ""}); else if (o === "fatura") digitalizarFatura(f); }; });
}
async function carregarFicheiros(fs) {
  var g = {pdf: [], precos: [], cbos: [], folha: [], foto: [], fatura: [], xls: [], tms: [], vendas: [], csv: [], "": []};
  for (var i = 0; i < fs.length; i++) g[await tipoFicheiro(fs[i])].push(fs[i]);
  /* Excel de créditos MB/Solred por transferência: reconhece-se pelo cabeçalho (N.º doc. · Mont. em MI) */
  /* extrato do banco (Crédito Agrícola): reconhece-se pela primeira linha «Operação: Consulta de Movimentos de Contas» */
  var ext = []; if (ADMIN) for (var x = g.vendas.length - 1; x >= 0; x--) if (await ehExtrato(g.vendas[x])) ext.push(g.vendas.splice(x, 1)[0]);
  /* histórico de movimentos de carburante (receções de combustível): reconhece-se pelo cabeçalho (Nº Documento · Tanque · Produto) */
  var hcb = []; if (ADMIN) for (var y = g.vendas.length - 1; y >= 0; y--) if (await ehHistCarburante(g.vendas[y])) hcb.push(g.vendas.splice(y, 1)[0]);
  /* exportCatalog do CBOS (folhas PRODUTOS + TARIFAS POR PRODUTO) e fatura da Adelaide (PDF), 19/11/2026 */
  var cat = []; if (ADMIN) for (var z = g.vendas.length - 1; z >= 0; z--) if (await ehCatalogo(g.vendas[z])) cat.push(g.vendas.splice(z, 1)[0]);
  var fad = []; if (ADMIN) for (var w = g.pdf.length - 1; w >= 0; w--) if (await ehFaturaAdelaide(g.pdf[w])) fad.push(g.pdf.splice(w, 1)[0]);
  var trf = []; for (var k = g.vendas.length - 1; k >= 0; k--) if (await ehTransferencias(g.vendas[k])) trf.push(g.vendas.splice(k, 1)[0]);
  if (g[""].length || g.csv.length) ir("reg");      // a mensagem aparece na barra do Registo
  if (g[""].length) status(false, "⚠ Não reconheço: " + g[""].map(function (f) { return f.name; }).join(", ") + ". Ficheiros aceites: folha de turno (.xls), fotografia do talão, PDF da Repsol, fecho mensal TMS (.csv), relatório de vendas de tabaco (Excel .xlsx), extrato do banco (Excel), histórico de movimentos de carburante (Excel), catálogo do CBOS (Excel «exportCatalog»), fatura da Adelaide (PDF), relatório «Turno por formas de cobrança» (PDF feito com «Guardar como PDF»).");
  if (g.csv.length) status(false, "⚠ " + g.csv.map(function (f) { return f.name; }).join(", ") + ": o relatório de vendas tem de ser em Excel (.xlsx), porque o CSV não diz de que estação é.");
  if (g.tms.length) { ir("tms"); for (var j = 0; j < g.tms.length; j++) await importarTMS(g.tms[j]); }
  if (g.pdf.length) { ir("rep"); carregarPdfs(g.pdf); }
  for (var q = 0; q < g.precos.length; q++) await importarPrecos(g.precos[q]);
  if (g.cbos.length) await importarVendasCBOS(g.cbos[0]);
  if (g.folha.length) await importarFolhaFecho(g.folha[0]);
  if (g.xls.length) { ir("reg"); $("#fXls").onchange.call({files: [g.xls[0]], value: ""}); }
  if (g.fatura.length) digitalizarFatura(g.fatura[0]);
  if (g.foto.length) escolherFoto(g.foto[0]);
  if (trf.length) await importarTransferencias(trf[0]);
  if (ext.length) await importarExtrato(ext[0]);
  if (cat.length) await importarCatalogo(cat[0]);
  for (var fa = 0; fa < fad.length; fa++) await importarFaturaAdelaide(fad[fa]);
  if (hcb.length) { COMB_PEND = hcb[0]; ir("comb"); }
  if (g.vendas.length) escolherVendas(g.vendas[0]);
  var varios = g.xls.length + g.foto.length + g.vendas.length > (g.xls.length ? 1 : 0) + (g.foto.length ? 1 : 0) + (g.vendas.length ? 1 : 0);
  if (varios) status(false, "⚠ Só se lê uma folha de turno, um talão e um relatório de vendas de cada vez: carregue os restantes depois.");
}
$("#bCarregar").onclick = function () { $("#fCarregar").click(); };
$("#fCarregar").onchange = function () { var fs = Array.from(this.files || []); this.value = ""; if (fs.length) carregarFicheiros(fs); };

/* ---------------- telemóvel: barra de áreas em baixo, "Mais" para as restantes ---------------- */
var AREAS_TEL = ["ini", "cx", "avr", "eqp"];   // barra do telemóvel; a do funcionário acerta-se em montarMenu
function abrirMais() {
  var el = $("#maisMenu"); el.hidden = !el.hidden; if (el.hidden) return;
  el.innerHTML = "<div class='mm'>" + areasVisiveis().filter(function (a) { return AREAS_TEL.indexOf(a.id) < 0; }).map(function (a) { return "<button data-a='" + a.id + "'>" + a.n + "</button>"; }).join("") + "</div>";
  $$("#maisMenu [data-a]").forEach(function (b) { b.onclick = function () { el.hidden = true; var a = AREAS.find(function (x) { return x.id === b.dataset.a; }); ir(a.p[0][0]); }; });
}
/* Este ficheiro é o último a carregar. Se o arranque (assíncrono) acabou antes dele, foi aqui que ficou o menu por montar. */
if (window.APP_ARRANCOU) montarMenu();
