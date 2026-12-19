/* mystationbox · Stock de máquinas antes da visita do promotor (dono, 12/12/2026).
 * 4 dias antes de cada visita aprovada na Agenda das tabaqueiras, a base de dados (msb_tab_stock_gerar, 09:05) cria um pedido
 * e avisa os funcionários que estão nessa estação (de serviço ou escalados lá hoje; 14/12/2026). Aqui: o cartão do funcionário no Início (contar por modelo e enviar) e, na Agenda, as
 * respostas para o administrador e a lista de modelos de cada marca. Tabelas msb_tab_stock e msb_tab_maquinas; a resposta
 * grava-se só pela função msb_tab_stock_responder. Usa do index.html: sb, EST, esc, dmy, status, falhou, ADMIN. */
"use strict";
var TST = {P: [], M: []};

/* ---------- regras puras (testadas em app/testes/tab_stock.js) ---------- */
var TSTR = {
  hoje: function () { return new Date().toLocaleDateString("sv-SE", {timeZone: "Europe/Lisbon"}); },
  // dia em que sai o aviso (4 dias antes da visita)
  diaAviso: function (dia) { var d = new Date(dia + "T12:00:00"); d.setDate(d.getDate() - 4); return d.toLocaleDateString("sv-SE"); },
  // modelos ativos de uma marca, pela ordem
  modelos: function (M, marca) { return (M || []).filter(function (m) { return m.marca === marca && m.ativo; }).sort(function (a, b) { return a.ordem - b.ordem || a.id - b.id; }); },
  // quantidades a enviar: {maquina_id: qtd} → [{maquina_id, qtd}] só dos modelos da lista, inteiros de 0 a 999
  linhas: function (mods, q) { return mods.map(function (m) { var n = Math.floor(+((q || {})[m.id]) || 0); return {maquina_id: m.id, qtd: Math.min(999, Math.max(0, n))}; }); },
  total: function (L) { return (L || []).reduce(function (s, l) { return s + (+l.qtd || 0); }, 0); },
  // resumo de uma resposta: «Silver 2 · Black 3»; tira o prefixo comum da marca para caber no telemóvel
  resumo: function (linhas) {
    if (!linhas || !linhas.length) return "";
    var nomes = linhas.map(function (l) { return String(l.nome || ""); }), pre = nomes[0];
    nomes.forEach(function (n) { while (pre && n.indexOf(pre) !== 0) pre = pre.slice(0, -1); });
    pre = pre.slice(0, pre.lastIndexOf(" ") + 1);
    return linhas.map(function (l) { return (pre && nomes.length > 1 ? String(l.nome).slice(pre.length) : l.nome) + " " + l.qtd; }).join(" · ");
  }
};

async function tstLer(est) {
  var hoje = TSTR.hoje();
  var r = await Promise.all([
    sb.from("msb_tab_stock").select("*").eq("estacao", est).gte("dia", hoje).order("dia"),
    sb.from("msb_tab_maquinas").select("*").eq("estacao", est).order("ordem"),
    sb.from("msb_tab_agenda").select("id,dia,marca,estado,promotor").eq("estacao", est).gte("dia", hoje).order("dia")
  ]);
  var e = r.find(function (x) { return x.error; }); if (e) throw e.error;
  var aprov = {}; (r[2].data || []).forEach(function (a) { aprov[a.id] = a; });
  TST.P = (r[0].data || []).filter(function (p) { return aprov[p.agenda_id] && aprov[p.agenda_id].estado === "aprovada"; });
  TST.M = r[1].data || []; TST.A = (r[2].data || []).filter(function (a) { return a.estado === "aprovada"; });
}

/* ---------- Funcionário: cartão no Início ---------- */
async function tstColab() {
  var box = document.getElementById("colTst"); if (!box) return;
  /* só quem está de serviço nesta estação (última picagem de hoje é uma entrada aqui) vê o pedido (dono, 13/12/2026: o Carlos
     respondeu de Penafiel ao pedido de Santo Tirso). A mesma regra trava a resposta na base de dados (msb_tab_stock_responder). */
  var est = EST;
  try { var ps = await sb.rpc("msb_tab_stock_posso", {p_estacao: est}); if (ps.error || !ps.data) { box.innerHTML = ""; return; } await tstLer(est); }
  catch (e) { box.innerHTML = ""; return; }
  if (est !== EST) return;
  /* depois de enviada, a contagem sai do Início (dono, 15/12/2026: «depois de feito, sair»); a correção fica na Agenda das tabaqueiras */
  box.innerHTML = TST.P.filter(function (p) { return !p.respondido_em; }).map(tstCartao).join("");
  box.querySelectorAll("[data-tst-mais],[data-tst-menos]").forEach(function (b) {
    b.onclick = function () { var i = document.getElementById("tstq" + (b.dataset.tstMais || b.dataset.tstMenos)); i.value = Math.max(0, Math.min(999, (+i.value || 0) + (b.dataset.tstMais ? 1 : -1))); tstSomar(i.dataset.p); };
  });
  box.querySelectorAll("[data-tst-q]").forEach(function (i) { i.oninput = function () { tstSomar(i.dataset.p); }; });
  box.querySelectorAll("[data-tst-env]").forEach(function (b) { b.onclick = function () { tstEnviar(+b.dataset.tstEnv, b); }; });
  box.querySelectorAll("[data-tst-abrir]").forEach(function (b) { b.onclick = function () { document.getElementById("tstf" + b.dataset.tstAbrir).hidden = false; b.hidden = true; }; });
}
function tstDiaTxt(dia) { var t = new Date(dia + "T12:00:00").toLocaleDateString("pt-PT", {weekday: "long"}); return t + ", " + dmy(dia).slice(0, 5); }
function tstCartao(p) {
  var mods = TSTR.modelos(TST.M, p.marca), feito = !!p.respondido_em, q = {};
  (p.linhas || []).forEach(function (l) { q[l.maquina_id] = l.qtd; });
  var form = (mods.length ? mods.map(function (m) {
    return "<div class='tst-lin'><span>" + esc(m.nome) + "</span><span class='tst-num'><button class='mini' data-tst-menos='" + p.id + "_" + m.id + "' aria-label='Menos'>−</button>" +
      "<input id='tstq" + p.id + "_" + m.id + "' data-tst-q data-p='" + p.id + "' data-m='" + m.id + "' type='number' inputmode='numeric' min='0' max='999' value='" + (q[m.id] || 0) + "'>" +
      "<button class='mini' data-tst-mais='" + p.id + "_" + m.id + "' aria-label='Mais'>+</button></span></div>";
  }).join("") : "<label class='tst-lin'><span>Total de máquinas " + esc(p.marca) + "</span><input id='tstt" + p.id + "' type='number' inputmode='numeric' min='0' max='9999' value='" + (p.total == null ? "" : p.total) + "'></label>") +
    "<label class='tst-nota'>Nota (opcional)<input id='tstn" + p.id + "' maxlength='300' value='" + esc(p.nota || "") + "'></label>" +
    "<div class='tst-fim'><span>Total: <b id='tsts" + p.id + "'>" + (mods.length ? TSTR.total(TSTR.linhas(mods, q)) : (p.total || 0)) + "</b></span><button class='btn p' data-tst-env='" + p.id + "'>" + (feito ? "Corrigir" : "Enviar stock") + "</button></div>";
  return "<section class='card tst-card cx14" + (feito ? " tst-feito" : "") + "'><b>" + (feito ? "✔ " : "📦 ") + "Visita da " + esc(p.marca) + " — " + esc(tstDiaTxt(p.dia)) + "</b>" +
    (feito ? "<span>Enviado por " + esc(p.respondido_nome || "") + ": " + p.total + " máquina(s). Pode corrigir até ao dia da visita.</span><button class='lk' data-tst-abrir='" + p.id + "'>Corrigir</button>"
           : "<span>Conte as máquinas da " + esc(p.marca) + " que há na loja. Basta um colega responder.</span>") +
    "<div id='tstf" + p.id + "' class='tst-form'" + (feito ? " hidden" : "") + ">" + form + "</div></section>";
}
function tstSomar(pid) {
  var s = 0; document.querySelectorAll("[data-tst-q][data-p='" + pid + "']").forEach(function (i) { s += Math.max(0, Math.floor(+i.value || 0)); });
  var o = document.getElementById("tsts" + pid); if (o) o.textContent = s;
}
async function tstEnviar(pid, b) {
  var p = TST.P.find(function (x) { return x.id === pid; }), mods = TSTR.modelos(TST.M, p.marca), q = {}, total = null;
  document.querySelectorAll("[data-tst-q][data-p='" + pid + "']").forEach(function (i) { q[i.dataset.m] = i.value; });
  if (!mods.length) {
    var t = document.getElementById("tstt" + pid).value;
    if (t === "" || +t < 0) return status(false, "⚠ Indique o total de máquinas.");
    total = Math.floor(+t);
  }
  b.disabled = true;
  var r = await sb.rpc("msb_tab_stock_responder", {p_id: pid, p_linhas: mods.length ? TSTR.linhas(mods, q) : [], p_total: total, p_nota: document.getElementById("tstn" + pid).value.trim()});
  b.disabled = false;
  if (r.error) return status(false, "⚠ " + falhou(r.error));
  status(true, "Stock enviado ✓ (" + r.data.total + " máquinas)");
  tstColab();
}

/* ---------- Administrador: na Agenda das tabaqueiras ---------- */
async function tstAgenda(aberto) {
  var box = document.getElementById("tagStock"); if (!box) return;
  try { await tstLer(EST); } catch (e) { box.innerHTML = "<section class='card'><p class='bad m0'>✖ " + esc(falhou(e)) + "</p></section>"; return; }
  var porAgenda = {}; TST.P.forEach(function (p) { porAgenda[p.agenda_id] = p; });
  var hoje = TSTR.hoje(), lim = new Date(); lim.setDate(lim.getDate() + 45); lim = lim.toLocaleDateString("sv-SE");
  var V = (TST.A || []).filter(function (a) { return a.dia <= lim; });
  var h = "<section class='card cx18' id='tagStockSec'><h3 class='m0'>Stock de máquinas para as próximas visitas</h3>" +
    "<p class='mut nota'>4 dias antes de cada visita, os funcionários de serviço nesta estação recebem um aviso para contar as máquinas da marca. Só quem tem a entrada picada aqui pode responder.</p>" +
    (V.length ? V.map(function (a) {
      var p = porAgenda[a.id], est;
      if (p && p.respondido_em) est = "<span class='ok'>✔ " + esc(p.respondido_nome || "") + " · " + p.total + " máquina(s)</span>";
      else if (p) est = "<span class='warn'>À espera de resposta (aviso de " + dmy(p.pedido_em.slice(0, 10)) + ")</span>";
      else est = "<span class='mut'>" + (TSTR.diaAviso(a.dia) <= hoje ? "O aviso sai na próxima volta das 09:05" : "Aviso sai a " + dmy(TSTR.diaAviso(a.dia)) + ", às 09:05") + "</span>";
      var det = p && p.respondido_em ? (TSTR.resumo(p.linhas) || "Total indicado: " + p.total) + (p.nota ? " · " + p.nota : "") : "";
      return "<div class='tst-adm'><div><span class='tag-chip " + (TAG_COR[a.marca] || "") + "'>" + esc(a.marca) + "</span> <b>" + dmy(a.dia) + "</b></div>" + est +
        (det ? "<div class='mut f13'>" + esc(det) + "</div>" : "") + "</div>";
    }).join("") : "<p class='mut m0'>Sem visitas aprovadas nas próximas semanas.</p>") +
    "<details class='tst-mods'" + (aberto ? " open" : "") + "><summary>Modelos de cada marca</summary>" + TAGENDA.MARCAS.map(function (mc) {
      var L = TST.M.filter(function (m) { return m.marca === mc; }).sort(function (a, b) { return a.ordem - b.ordem || a.id - b.id; });
      return "<div class='tst-marca'><b>" + esc(mc) + "</b>" + (L.length ? L.map(function (m) {
        return "<label class='tst-mod" + (m.ativo ? "" : " off") + "'><input type='checkbox' data-tst-ativo='" + m.id + "'" + (m.ativo ? " checked" : "") + "> " + esc(m.nome) + (m.codigo ? " <span class='mut'>" + esc(m.codigo) + "</span>" : "") + "</label>";
      }).join("") : "<p class='mut m0'>Sem modelos: pede-se só o total.</p>") +
        "<div class='tst-novo'><input maxlength='80' placeholder='Novo modelo " + esc(mc) + "' data-tst-novo='" + esc(mc) + "'><button class='mini' data-tst-junta='" + esc(mc) + "'>Acrescentar</button></div></div>";
    }).join("") + "<p class='mut nota'>Desligar um modelo tira-o dos próximos pedidos; as respostas antigas ficam como estavam.</p></details></section>";
  box.innerHTML = h;
  box.querySelectorAll("[data-tst-ativo]").forEach(function (c) { c.onchange = function () { tstModAtivo(+c.dataset.tstAtivo, c.checked, c); }; });
  box.querySelectorAll("[data-tst-junta]").forEach(function (b) { b.onclick = function () { tstModNovo(b.dataset.tstJunta, b); }; });
}
async function tstModAtivo(id, ativo, c) {
  c.disabled = true;
  var r = await sb.from("msb_tab_maquinas").update({ativo: ativo}).eq("id", id);
  c.disabled = false;
  if (r.error) { c.checked = !ativo; return status(false, "⚠ " + falhou(r.error)); }
  status(true, ativo ? "Modelo ligado ✓" : "Modelo desligado ✓"); tstAgenda(true);
}
async function tstModNovo(marca, b) {
  var i = b.parentNode.querySelector("[data-tst-novo]"), nome = i.value.trim().toUpperCase();
  if (!nome) return status(false, "⚠ Escreva o nome do modelo.");
  var ordem = TST.M.filter(function (m) { return m.marca === marca; }).reduce(function (s, m) { return Math.max(s, m.ordem); }, 0) + 1;
  b.disabled = true;
  var r = await sb.from("msb_tab_maquinas").insert({estacao: EST, marca: marca, nome: nome, ordem: ordem});
  b.disabled = false;
  if (r.error) return status(false, "⚠ " + falhou(r.error));
  status(true, "Modelo acrescentado ✓"); tstAgenda(true);
}

if (typeof module !== "undefined") module.exports = TSTR;
