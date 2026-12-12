/* mystationbox · Compras → Tabaco → Agenda das tabaqueiras (dono, 10/12/2026).
 * As marcas (JTI, Tabaqueira, BAT) pedem um dia inteiro para a ação de venda. O dono marca (marca, dia, promotor) e fica logo
 * aprovada; só uma marca por dia em cada estação (a base de dados recusa a segunda). Pode desmarcar (fica recusada, com rasto).
 * Regras em app/tab_agenda_regras.js; tabela msb_tab_agenda. Usa do index.html: sb, EST, esc, dmy, status, falhou, msbConfirma. */
"use strict";
var TAG = {mes: null, L: []};
var TAG_COR = {JTI: "tag-jti", Tabaqueira: "tag-tbq", BAT: "tag-glo"};
var TAG_EST = {por_validar: "?", aprovada: "✔", recusada: "✖"};

async function carregarTabAgenda() {
  var box = document.getElementById("tagCorpo"); if (!box) return;
  var hoje = TAGENDA.iso(new Date());
  TAG.mes = TAG.mes || hoje.slice(0, 7);
  box.innerHTML = "<p class='mut'>A carregar…</p>";
  // do mês mostrado (ou de hoje, se for antes) para a frente: chega para o calendário, para os pedidos por validar e para ver choques
  var desde = TAG.mes + "-01" < hoje ? TAG.mes + "-01" : hoje;
  var r = await sb.from("msb_tab_agenda").select("*").eq("estacao", EST).gte("dia", desde).order("dia");
  if (r.error) { box.innerHTML = "<p class='bad'>✖ " + esc(falhou(r.error)) + "</p>"; return; }
  TAG.L = r.data || [];
  tagDesenhar();
}

function tagMesNome(m) { var t = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString("pt-PT", {month: "long", year: "numeric"}); return t.charAt(0).toUpperCase() + t.slice(1); }
function tagMesMais(m, n) { var d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }

function tagDesenhar() {
  var box = document.getElementById("tagCorpo"), hoje = TAGENDA.iso(new Date()), PV = TAGENDA.porValidar(TAG.L);
  var h = "<section class='card'><h3 class='m0'>Nova marcação</h3><p class='mut nota'>A marca pede o dia; marca-se aqui e fica logo aprovada. Só uma marca por dia nesta estação.</p>" +
    "<div class='tag-form'><label>Marca<select id='tagMarca'>" + TAGENDA.MARCAS.map(function (m) { return "<option>" + m + "</option>"; }).join("") + "</select></label>" +
    "<label>Dia<input type='date' id='tagDia' min='" + hoje + "'></label>" +
    "<label class='tag-larga'>Promotor (nome e contacto)<input id='tagProm' maxlength='120' placeholder='Ex.: Ana Silva 912 345 678'></label>" +
    "<label class='tag-larga'>Nota (opcional)<input id='tagNota' maxlength='300'></label></div>" +
    "<div id='tagAviso'></div><button class='btn p' id='tagGravar'>Marcar e aprovar</button></section>";
  if (PV.length) {
    h += "<section class='card'><h3 class='m0'>Por validar (" + PV.length + ")</h3><div class='tag-pv'>" + PV.map(function (m) {
      return "<div class='tag-lin'><span><span class='tag-chip " + TAG_COR[m.marca] + "'>" + esc(m.marca) + "</span> <b>" + dmy(m.dia) + "</b>" + (m.promotor ? " · " + esc(m.promotor) : "") + (m.nota ? " <span class='mut'>· " + esc(m.nota) + "</span>" : "") + "</span>" +
        "<span><button class='mini' data-tag='aprovada' data-id='" + m.id + "'>✔ Aprovar</button> <button class='mini risco' data-tag='recusada' data-id='" + m.id + "'>✖ Recusar</button></span></div>";
    }).join("") + "</div>" + (PV.length > 1 ? "<button class='btn' id='tagTodas'>✔ Aprovar todas</button>" : "") + "</section>";
  }
  var S = TAGENDA.mes(TAG.L, EST, TAG.mes);
  h += "<section class='card'><div class='tag-top'><button class='mini' id='tagAnt'>‹</button><b>" + esc(tagMesNome(TAG.mes)) + "</b><button class='mini' id='tagSeg'>›</button>" +
    "<span class='tag-leg'>" + TAGENDA.MARCAS.map(function (m) { return "<span class='tag-chip " + TAG_COR[m] + "'>" + m + "</span>"; }).join(" ") + "</span></div>" +
    "<div class='tag-grelha'>" + ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map(function (d) { return "<div class='tag-sem'>" + d + "</div>"; }).join("") +
    S.flat().map(function (c) {
      if (!c) return "<div class='tag-dia tag-nada'></div>";
      return "<div class='tag-dia" + (c.dia === hoje ? " hoje" : "") + "'><b>" + c.n + "</b>" + c.m.map(function (m) {
        return "<div class='tag-chip " + TAG_COR[m.marca] + " " + m.estado + "' title='" + esc(m.promotor || "") + "'>" + esc(m.marca) + " " + TAG_EST[m.estado] +
          (m.estado === "aprovada" && c.dia >= hoje ? " <button class='lk' data-tag='recusada' data-id='" + m.id + "' title='Desmarcar'>✖</button>" : "") + "</div>";
      }).join("") + "</div>";
    }).join("") + "</div><p class='mut f12 m0'>✔ aprovada · ? por validar · ✖ recusada (não ocupa o dia)</p></section>";
  h += "<div id='tagStock'></div>";   // stock de máquinas antes da visita (12/12/2026): app/tab_stock.js
  box.innerHTML = h;
  if (window.tstAgenda) tstAgenda();
  document.getElementById("tagAnt").onclick = function () { TAG.mes = tagMesMais(TAG.mes, -1); carregarTabAgenda(); };
  document.getElementById("tagSeg").onclick = function () { TAG.mes = tagMesMais(TAG.mes, 1); carregarTabAgenda(); };
  document.getElementById("tagDia").onchange = tagVerDia;
  document.getElementById("tagGravar").onclick = tagGravar;
  var tt = document.getElementById("tagTodas"); if (tt) tt.onclick = function () { tagDecidirVarios(PV, tt); };
  box.querySelectorAll("[data-tag]").forEach(function (b) { b.onclick = function () { tagDecidir(+b.dataset.id, b.dataset.tag, b); }; });
}

function tagVerDia() {
  var dia = document.getElementById("tagDia").value, av = document.getElementById("tagAviso"), o = dia && TAGENDA.ocupado(TAG.L, EST, dia);
  if (!o) { av.innerHTML = dia ? "<p class='ok m0'>✔ " + dmy(dia) + " está livre.</p>" : ""; return true; }
  av.innerHTML = "<p class='bad m0'>✖ " + dmy(dia) + " já tem " + esc(o.marca) + " (" + (o.estado === "aprovada" ? "aprovada" : "por validar") + "). Dias livres: " +
    TAGENDA.livres(TAG.L, EST, dia, 3).map(function (d) { return "<button class='lk' data-livre='" + d + "'>" + dmy(d) + "</button>"; }).join(", ") + "</p>";
  av.querySelectorAll("[data-livre]").forEach(function (b) { b.onclick = function () { document.getElementById("tagDia").value = b.dataset.livre; tagVerDia(); }; });
  return false;
}

async function tagGravar() {
  var b = document.getElementById("tagGravar"), dia = document.getElementById("tagDia").value;
  if (!dia) return status(false, "⚠ Escolha o dia.");
  if (!tagVerDia()) return status(false, "⚠ Esse dia já está ocupado nesta estação.");
  b.disabled = true;
  var r = await sb.from("msb_tab_agenda").insert({estacao: EST, dia: dia, marca: document.getElementById("tagMarca").value,
    promotor: document.getElementById("tagProm").value.trim(), nota: document.getElementById("tagNota").value.trim()}).select("id").single();
  if (r.error) { b.disabled = false; return status(false, /um_por_dia|duplicate/.test(r.error.message || "") ? "⚠ Esse dia acabou de ser ocupado por outra marca. Escolha outro." : "⚠ " + falhou(r.error)); }
  // Quem marca é o dono e valida logo (dono, 10/12/2026): a base de dados regista o pedido e a aprovação, com quem e quando.
  var a = await sb.from("msb_tab_agenda").update({estado: "aprovada"}).eq("id", r.data.id);
  b.disabled = false;
  if (a.error) { status(false, "⚠ Marcado, mas ficou por validar: " + falhou(a.error)); return carregarTabAgenda(); }
  status(true, "Marcado e aprovado ✓"); carregarTabAgenda();
}

async function tagDecidir(id, estado, b) {
  var m = TAG.L.find(function (x) { return x.id === id; });
  if (estado === "recusada" && !(await msbConfirma((m.estado === "aprovada" ? "Desmarcar " : "Recusar ") + m.marca + " a " + dmy(m.dia) + "? O dia fica livre e o registo fica.", m.estado === "aprovada" ? "Desmarcar" : "Recusar"))) return;
  b.disabled = true;
  var r = await sb.from("msb_tab_agenda").update({estado: estado}).eq("id", id);
  if (r.error) { b.disabled = false; return status(false, "⚠ " + falhou(r.error)); }
  status(true, estado === "aprovada" ? "Aprovada ✓" : "Recusada ✓"); carregarTabAgenda();
}

async function tagDecidirVarios(PV, b) {
  b.disabled = true;
  var r = await sb.from("msb_tab_agenda").update({estado: "aprovada"}).in("id", PV.map(function (m) { return m.id; }));
  if (r.error) { b.disabled = false; return status(false, "⚠ " + falhou(r.error)); }
  status(true, PV.length + " aprovadas ✓"); carregarTabAgenda();
}
