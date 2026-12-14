/* mystationbox · Avarias → Intervenções Repsol (14/12/2026, pedido do dono: «só acompanhar», «publica, para as duas estações»).
 * O OCTAN AI lê os emails da Manutenção Repsol (OnCall24) nas duas contas e entrega-os à msb-ense; a base de dados guarda cada email
 * (msb_repsol_interv_ev) e um resumo por intervenção (msb_repsol_interv). Aqui: lista da estação escolhida, ficha com a linha do tempo
 * e os PDF, e a ligação à avaria (pelo n.º do pedido escrito na avaria, ou sugerida e confirmada pelo administrador).
 * Nunca muda o estado de uma avaria. Só o administrador vê. Regras em repsol_manut_regras.js. */
"use strict";
var RM = {lista: [], avarias: [], refs: {}, ligs: {}, filtro: "acompanhar", ficha: null};
function falhouRm(e) { var m = falhou(e); return /msb_repsol|does not exist|schema cache|42P01|42883|PGRST20/i.test(m + " " + (e && e.code || "")) ? "As intervenções Repsol ainda não estão ativas na base de dados." : m; }
function rmData(t) { if (!t) return "—"; var d = new Date(t); return d.toLocaleDateString("pt-PT", {timeZone: "Europe/Lisbon"}) + " " + d.toLocaleTimeString("pt-PT", {timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit"}); }
function rmEstado(id) { var e = REPSOL_MANUT.estado(id); return "<span class='rmEstado rm-" + esc(id) + "'>" + e.ic + " " + esc(e.txt) + "</span>"; }
function rmAvNum(a) { return a ? AVARIAS.numeroTxt(a.estacao, a.numero, a.ano) : ""; }

async function rmCarregar(est) {
  var q = await Promise.all([
    lerTudo(function () { return sb.from("msb_repsol_interv").select("id,estacao,numero,descricao,tipo_trabalho,riscos,autorizante,estado,estado_txt,tecnico,inicio_em,fim_em,ultimo_em,n_emails,avaria_id,ligacao,ligacao_por,ligacao_em").eq("estacao", est); }, ["id"]),
    lerTudo(function () { return sb.from("msb_avarias").select("id,estacao,numero,ano,titulo,descricao,estado,criado_em").eq("estacao", est); }, ["id"]),
    lerTudo(function () { return sb.from("msb_avarias_admin").select("avaria_id,ref_pedido").eq("estacao", est); }, ["avaria_id"])
  ]);
  q.forEach(function (x) { if (x.error) throw x.error; });
  RM.lista = q[0].data || []; RM.avarias = q[1].data || []; RM.refs = {};
  (q[2].data || []).forEach(function (x) { if (x.ref_pedido) RM.refs[x.avaria_id] = x.ref_pedido; });
  RM.ligs = {}; RM.lista.forEach(function (i) { RM.ligs[i.id] = REPSOL_MANUT.ligacao(i, RM.avarias, RM.refs); });
}

async function carregarRepsolManut() {
  var box = $("#irpCorpo"); if (!box) return;
  box.innerHTML = "<div class='mut'>A carregar…</div>";
  try { await rmCarregar(EST); } catch (e) { box.innerHTML = "<div class='aviso'>⚠ " + esc(falhouRm(e)) + "</div>"; return; }
  rmDesenhar();
}

function rmDesenhar() {
  var box = $("#irpCorpo"); if (!box) return;
  var L = REPSOL_MANUT.filtrar(RM.lista, RM.filtro, RM.ligs), acomp = RM.lista.filter(REPSOL_MANUT.aAcompanhar).length;
  var sug = RM.lista.filter(function (i) { return RM.ligs[i.id] && RM.ligs[i.id].tipo === "sugerida"; }).length;
  var F = [["acompanhar", "A acompanhar"], ["avaria", "Com avaria"], ["sem", "Sem avaria"], ["todas", "Todas"]];
  box.innerHTML = "<div class='avTopo'><div><h2>Intervenções Repsol · " + esc(avEst(EST)) + "</h2><p class='mut'>" + RM.lista.length + (RM.lista.length === 1 ? " intervenção" : " intervenções") +
    " · " + acomp + " a acompanhar" + (sug ? " · <b>" + sug + (sug === 1 ? " ligação sugerida" : " ligações sugeridas") + "</b>" : "") + "</p></div></div>" +
    "<p class='mut nota'>Resumo dos emails da Manutenção Repsol (OnCall24), lidos pelo OCTAN AI. Só para acompanhar: o estado das avarias não muda sozinho.</p>" +
    "<div class='avAbas' role='tablist'>" + F.map(function (f) {
      var n = REPSOL_MANUT.filtrar(RM.lista, f[0], RM.ligs).length;
      return "<button role='tab' data-f='" + f[0] + "' aria-selected='" + (RM.filtro === f[0]) + "'" + (RM.filtro === f[0] ? " class='on'" : "") + ">" + f[1] + " <i>" + n + "</i></button>";
    }).join("") + "</div>" +
    (RM.lista.length ? "" : "<div class='card'><p class='m0'>Ainda não chegaram emails da Manutenção Repsol desta estação.</p><p class='mut m0'>Assim que o OCTAN AI for atualizado no PC, traz os emails desde junho de 2026.</p></div>") +
    "<div class='rmLista'>" + L.map(rmCartao).join("") + (RM.lista.length && !L.length ? "<p class='mut'>Nada neste separador.</p>" : "") + "</div>";
  $$("#irpCorpo .avAbas button").forEach(function (b) { b.onclick = function () { RM.filtro = b.dataset.f; rmDesenhar(); }; });
  $$("#irpCorpo .rmCartao").forEach(function (c) { c.onclick = function () { rmAbrirFicha(+c.dataset.id); }; });
}

function rmCartao(i) {
  var l = RM.ligs[i.id] || {}, av = l.avaria;
  var lig = l.tipo === "confirmada" || l.tipo === "pedido" ? "🔗 Avaria " + esc(rmAvNum(av)) : l.tipo === "sugerida" ? "💡 Ligação sugerida: " + esc(rmAvNum(av)) : i.estado === "guia" ? "" : "Sem pedido";
  return "<button class='rmCartao' data-id='" + i.id + "'><span class='rmCartao-l1'><b>N.º " + esc(i.numero) + "</b>" + rmEstado(i.estado) + "</span>" +
    "<span class='rmCartao-tit'>" + esc(i.descricao || i.tipo_trabalho || (i.estado === "guia" ? "Transferência de combustível" : "Intervenção")) + "</span>" +
    "<span class='mut rmCartao-meta'>" + esc(rmData(i.inicio_em || i.ultimo_em)) + (i.tecnico ? " · 👷 " + esc(i.tecnico) : "") + (lig ? " · " + lig : "") + "</span></button>";
}

async function rmAbrirFicha(id) {
  var i = RM.lista.find(function (x) { return x.id === id; }); if (!i) return;
  var d = $("#rmFicha");
  if (!d) {
    d = document.createElement("dialog"); d.id = "rmFicha"; d.className = "avDlg";
    d.onclose = function () { RM.ficha = null; d.remove(); };
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    document.body.appendChild(d); d.showModal();
  }
  RM.ficha = id;
  d.innerHTML = "<div class='avDlg-cab'><b>A carregar…</b><button class='np-x' aria-label='Fechar'>✕</button></div>";
  d.querySelector(".np-x").onclick = function () { d.close(); };
  try {
    var r = await sb.from("msb_repsol_interv_ev").select("id,tipo,quando,estado,estado_txt,tecnico,empresa,tipo_trabalho,descricao,riscos,autorizante,autorizacao,dados,anexos").eq("estacao", i.estacao).eq("numero", i.numero).order("quando");
    if (r.error) throw r.error;
    if (RM.ficha !== id) return;
    rmDesenharFicha(d, i, r.data || []);
  } catch (e) { d.querySelector(".avDlg-cab b").textContent = "⚠ " + falhouRm(e); }
}

function rmDesenharFicha(d, i, ev) {
  var l = RM.ligs[i.id] || {}, av = l.avaria;
  var T = {inicio: "Início da reparação", estado: "Mudança de estado", guia: "Guia de transferência de combustível"};
  function linha(e) {
    var det = [];
    if (e.tipo === "inicio" && e.descricao) det.push(esc(e.descricao));
    if (e.tipo === "estado") det.push("<b>" + esc(REPSOL_MANUT.estado(e.estado).txt) + "</b>" + (e.estado_txt && e.estado === "outro" ? " (" + esc(e.estado_txt) + ")" : "") + (e.tipo_trabalho ? " · " + esc(e.tipo_trabalho) : ""));
    if (e.tecnico) det.push("Técnico: " + esc(e.tecnico) + (e.empresa ? " · " + esc(e.empresa) : ""));
    if (e.autorizacao) det.push("Autorização de trabalho n.º " + esc(e.autorizacao));
    if (e.riscos && e.riscos.length) det.push("Riscos: " + e.riscos.map(esc).join(", "));
    if (e.autorizante) det.push("Autorizado por " + esc(e.autorizante));
    var lit = e.dados && e.dados.litros;
    if (lit && lit.length) det.push("Litros: " + lit.map(function (x) { return esc(x.produto || x.sap) + " " + esc(String(x.litros).replace(".", ",")) + " L"; }).join(" · "));
    var pdf = (e.anexos || []).map(function (a) { return "<button class='btn mini rmPdf' data-c='" + esc(a.caminho) + "'>📄 " + esc(a.nome) + "</button>"; }).join("");
    return "<li><i>" + (e.tipo === "inicio" ? "🔧" : e.tipo === "guia" ? "⛽" : REPSOL_MANUT.estado(e.estado).ic) + "</i><div><span><b>" + T[e.tipo] + "</b></span><small>" + esc(rmData(e.quando)) + "</small>" +
      det.map(function (x) { return "<p>" + x + "</p>"; }).join("") + (pdf ? "<div class='avLinha'>" + pdf + "</div>" : "") + "</div></li>";
  }
  var ligHtml;
  if (l.tipo === "confirmada") ligHtml = "<p>🔗 Ligada à avaria <b>" + esc(rmAvNum(av)) + "</b> · " + esc(av ? av.titulo : "") + "</p><p class='mut'>Confirmada por " + esc(i.ligacao_por || "—") + " · " + esc(rmData(i.ligacao_em)) + "</p>" +
    "<div class='avLinha'><button class='btn' id='rmVerAv'>Abrir a avaria</button><button class='lk' id='rmDesligar'>Desfazer a ligação</button></div>";
  else if (l.tipo === "pedido") ligHtml = "<p>🔗 Ligada à avaria <b>" + esc(rmAvNum(av)) + "</b> · " + esc(av.titulo) + "</p><p class='mut'>Pelo n.º do pedido escrito na avaria.</p><div class='avLinha'><button class='btn' id='rmVerAv'>Abrir a avaria</button></div>";
  else if (l.tipo === "sugerida") ligHtml = "<p>💡 Parece ser a avaria <b>" + esc(rmAvNum(av)) + "</b> · " + esc(av.titulo) + " (" + esc(avDia(String(av.criado_em).slice(0, 10))) + ")</p>" +
    "<div class='avLinha'><button class='btn p' id='rmConfirmar'>✅ Confirmar ligação</button><button class='btn' id='rmRecusar'>Não é esta</button><button class='lk' id='rmVerAv'>Abrir a avaria</button></div>";
  else ligHtml = "<p class='mut'>Sem pedido: fica só no resumo.</p>";
  var outras = RM.avarias.filter(function (a) { return !av || a.id !== av.id; }).sort(function (a, b) { return String(b.criado_em).localeCompare(String(a.criado_em)); }).slice(0, 40);
  if (l.tipo !== "confirmada" && l.tipo !== "pedido" && outras.length) ligHtml += "<div class='avLinha'><select id='rmOutra' aria-label='Ligar a outra avaria'><option value=''>Ligar a outra avaria…</option>" +
    outras.map(function (a) { return "<option value='" + a.id + "'>" + esc(rmAvNum(a)) + " · " + esc(String(a.titulo).slice(0, 60)) + "</option>"; }).join("") + "</select><button class='btn' id='rmLigarOutra'>Ligar</button></div>";
  d.innerHTML = "<div class='avDlg-cab'><b>Intervenção Repsol n.º " + esc(i.numero) + " · " + esc(avEst(i.estacao)) + "</b><button class='np-x' aria-label='Fechar'>✕</button></div>" +
    "<div class='avDlg-corpo'><div class='avFichaTopo'><h2>" + esc(i.descricao || i.tipo_trabalho || "Intervenção") + "</h2><div class='avLinha'>" + rmEstado(i.estado) + "</div></div>" +
    "<dl class='avDados'><dt>Início</dt><dd>" + esc(rmData(i.inicio_em)) + "</dd>" +
    (i.fim_em ? "<dt>Fim</dt><dd>" + esc(rmData(i.fim_em)) + (i.inicio_em ? " · " + esc(REPSOL_MANUT.duracao(i.inicio_em, i.fim_em)) : "") + "</dd>" : "") +
    (i.tecnico ? "<dt>Técnico</dt><dd>" + esc(i.tecnico) + "</dd>" : "") + (i.tipo_trabalho ? "<dt>Trabalho</dt><dd>" + esc(i.tipo_trabalho) + "</dd>" : "") +
    (i.riscos && i.riscos.length ? "<dt>Riscos</dt><dd>" + i.riscos.map(esc).join(", ") + "</dd>" : "") + (i.autorizante ? "<dt>Autorizado por</dt><dd>" + esc(i.autorizante) + "</dd>" : "") +
    "<dt>Emails</dt><dd>" + i.n_emails + "</dd></dl>" +
    "<div class='avSec'><h4>Avaria</h4>" + ligHtml + "</div>" +
    "<div class='avSec'><h4>Linha do tempo</h4><ol class='avHist rmTempo'>" + ev.map(linha).join("") + "</ol><p class='mut avNota'>🔒 Os emails da Repsol ficam guardados tal como chegaram.</p></div>" +
    "<p id='rmMsg' class='avMsg' role='status'></p></div>";
  d.querySelector(".np-x").onclick = function () { d.close(); };
  function msg(t) { var m = d.querySelector("#rmMsg"); m.textContent = t; m.className = "avMsg bad"; }
  async function ligar(avId, tipo, el) {
    if (el) el.disabled = true;
    try {
      var r = await sb.rpc("msb_repsol_ligar", {p_id: i.id, p_avaria: avId, p_ligacao: tipo}); if (r.error) throw r.error;
      await rmCarregar(i.estacao); rmAbrirFicha(i.id); if (window.PAGINA === "irp") rmDesenhar();
    } catch (e) { msg("⚠ " + falhouRm(e)); if (el) el.disabled = false; }
  }
  var b;
  if ((b = d.querySelector("#rmConfirmar"))) b.onclick = function () { ligar(av.id, "confirmada", b); };
  if ((b = d.querySelector("#rmRecusar"))) { var br = b; br.onclick = function () { ligar(av.id, "recusada", br); }; }
  if ((b = d.querySelector("#rmDesligar"))) { var bd = b; bd.onclick = async function () { if (await msbConfirma("Desfazer a ligação à avaria " + rmAvNum(av) + "?", "Desfazer")) ligar(null, null, bd); }; }
  if ((b = d.querySelector("#rmLigarOutra"))) { var bo = b; bo.onclick = function () { var v = +d.querySelector("#rmOutra").value; if (!v) { msg("Escolha a avaria."); return; } ligar(v, "confirmada", bo); }; }
  if ((b = d.querySelector("#rmVerAv"))) b.onclick = function () { d.close(); avAbrirFicha(av.id); };
  d.querySelectorAll(".rmPdf").forEach(function (p) {
    p.onclick = async function () {
      var w = window.open("", "_blank");
      var s = await sb.storage.from("msb-originais").createSignedUrl(p.dataset.c, 300);
      if (s.error || !s.data) { if (w) w.close(); msg("⚠ Não foi possível abrir o PDF."); return; }
      if (w) w.location = s.data.signedUrl; else location.href = s.data.signedUrl;
    };
  });
}

/* bloco na ficha da avaria (só administrador): as intervenções Repsol ligadas a esta avaria */
async function rmBlocoFicha(a, adm, el) {
  if (!el || !avAdmin()) return;
  try {
    var r = await sb.from("msb_repsol_interv").select("id,estacao,numero,descricao,tipo_trabalho,estado,tecnico,inicio_em,fim_em,ultimo_em,avaria_id,ligacao").eq("estacao", a.estacao).order("ultimo_em", {ascending: false}).limit(500);
    if (r.error) return;   // tabela ainda não ativa: a ficha continua igual
    var refs = {}; refs[a.id] = adm && adm.ref_pedido;
    var L = REPSOL_MANUT.daAvaria(a, r.data || [], refs); if (!L.length) return;
    el.innerHTML = "<h4>Intervenção Repsol <i>" + L.length + "</i></h4><ul class='rmLig'>" + L.map(function (i) {
      return "<li><button class='lk' data-irp='" + i.id + "'>N.º " + esc(i.numero) + "</button> " + rmEstado(i.estado) + "<br><span class='mut'>" + esc(rmData(i.fim_em || i.inicio_em || i.ultimo_em)) + (i.tecnico ? " · " + esc(i.tecnico) : "") + "</span></li>";
    }).join("") + "</ul><p class='mut avNota'>Só para acompanhar: o estado da avaria muda-se aqui, à mão.</p>";
    el.hidden = false;
    el.querySelectorAll("[data-irp]").forEach(function (b) {
      b.onclick = async function () {
        var f = $("#avFicha"); if (f) f.close();
        try { await rmCarregar(a.estacao); rmAbrirFicha(+b.dataset.irp); } catch (e) { msbErro(falhouRm(e)); }
      };
    });
  } catch (e) { /* a ficha da avaria não depende disto */ }
}
