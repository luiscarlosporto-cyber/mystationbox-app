/* mystationbox · Caixa → Mês → Falhas por colaborador (dono, 06/12/2026).
 * Por mês e estação: um cartão por colaborador com as diferenças dos turnos (Registo diário), os acertos do administrador
 * (com motivo; mudar = anular e criar outro) e o total a imputar (as sobras compensam as falhas). «Selar mês» guarda o total
 * e o resumo desse momento e bloqueia os acertos até «Reabrir». PDF: uma folha A4 por colaborador, para assinar, só com o
 * valor final de cada turno depois do acerto (sem acertos, falhas nem sobras: decisão do dono, 06/12/2026).
 * Regras em app/falhas_regras.js. Tabelas msb_falhas_acertos e msb_falhas_selos (só administrador; não vão para o msb_eventos).
 * Usa do index.html: sb, EST, MES, ADMIN, fmt, sinal, num, esc, dmy, addMes, status, falhou, msbConfirma, carregarPdfLib. */
"use strict";
var FCX = {mes: null, L: [], abertos: {}};
var FCX_EST = {sto: "Santo Tirso", pnf: "Penafiel Circular"};

async function carregarFalhasCaixa() {
  var box = document.getElementById("fcxCorpo"); if (!box) return;
  FCX.mes = FCX.mes || MES;
  box.innerHTML = "<p class='mut'>A carregar…</p>";
  try {
    var m = FCX.mes, fim = addMes(m, 1) + "-01";
    var q = await Promise.all([
      sb.from("msb_turnos").select("dia,turno,func,vendas_c,mb_c,solred_c,pres_c,num_c,forn_c,chq_c,cred_c,dever_c,pagou_c").eq("estacao", EST).gte("dia", m + "-01").lt("dia", fim).order("dia"),
      sb.from("msb_falhas_acertos").select("*").eq("estacao", EST).eq("mes", m).order("criado_em"),
      sb.from("msb_falhas_selos").select("*").eq("estacao", EST).eq("mes", m).is("reaberto_em", null),
      sb.from("msb_colab_lojas").select("colaborador_id").eq("estacao", EST)
    ]);
    q.forEach(function (r) { if (r.error) throw r.error; });
    var ids = (q[3].data || []).map(function (x) { return x.colaborador_id; }), co = ids.length ? await sb.from("msb_colaboradores").select("nome,curto").in("id", ids) : {data: []};
    if (co.error) throw co.error;
    FCX.L = FALHAS.montar(q[0].data, q[1].data, q[2].data, co.data);
    fcxDesenhar();
  } catch (e) { box.innerHTML = "<p class='bad'>✖ " + esc(falhou(e)) + "</p>"; }
}

function fcxEur(c) { return sinal(c) + " €"; }
function fcxCor(c) { return c < 0 ? "bad" : c > 0 ? "ok" : "mut"; }
function fcxMesNome(m) { var t = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString("pt-PT", {month: "long", year: "numeric"}); return t.charAt(0).toUpperCase() + t.slice(1); }

function fcxDesenhar() {
  var box = document.getElementById("fcxCorpo"), L = FCX.L, T = FALHAS.totais(L);
  var h = "<section class='card'><div class='fcx-top'><button class='mini' id='fcxAnt'>‹</button><b class='fcx-mes'>" + esc(fcxMesNome(FCX.mes)) + " · " + esc(FCX_EST[EST] || EST) + "</b><button class='mini' id='fcxSeg'>›</button>" +
    "<span class='fcx-sel " + (T.n && T.selados === T.n ? "ok" : "") + "'>" + T.selados + " de " + T.n + " selados</span>" + (L.length ? "<button class='mini' id='fcxPdfTodos'>PDF de todos</button>" : "") + "</div>" +
    "<div class='fcx-tot'><div><span>Falhas</span><b class='bad'>" + fcxEur(T.falhas_c) + "</b></div><div><span>Sobras</span><b class='ok'>" + fcxEur(T.sobras_c) + "</b></div>" +
    "<div><span>Acertos</span><b>" + fcxEur(T.acertos_c) + "</b></div><div><span>A imputar</span><b class='" + fcxCor(T.imputar_c) + "'>" + fcxEur(T.imputar_c) + "</b></div></div>" +
    "<p class='mut nota m0'>Diferença de cada turno no Registo diário (negativo = faltou dinheiro). As sobras compensam as falhas. Um acerto soma-se à diferença e leva sempre o motivo; nada se apaga.</p></section>";
  if (!L.length) h += "<section class='card'><p class='mut m0'>Sem turnos com colaborador neste mês.</p></section>";
  L.forEach(function (c, i) { h += fcxCartao(c, i); });
  box.innerHTML = h;
  document.getElementById("fcxAnt").onclick = function () { FCX.mes = addMes(FCX.mes, -1); carregarFalhasCaixa(); };
  document.getElementById("fcxSeg").onclick = function () { FCX.mes = addMes(FCX.mes, 1); carregarFalhasCaixa(); };
  box.querySelectorAll("[data-ms]").forEach(function (sel) { sel.addEventListener("change", function () { var i = sel.parentNode.querySelector("[data-m]"); i.hidden = sel.value !== "Outro"; if (!i.hidden) i.focus(); }); });
  box.querySelectorAll(".fcx-c").forEach(function (card) { card.addEventListener("input", function () { fcxRecalc(card); }); card.addEventListener("change", function () { fcxRecalc(card); }); });
  var pt = document.getElementById("fcxPdfTodos"); if (pt) pt.onclick = function () { fcxPdf(FCX.L, pt); };
  box.querySelectorAll("[data-fcx]").forEach(function (b) {
    var c = FCX.L[+b.dataset.i], a = b.dataset.fcx;
    b.onclick = function () {
      if (a === "selar") fcxSelar(c, b); else if (a === "reabrir") fcxReabrir(c, b); else if (a === "pdf") fcxPdf([c], b);
      else if (a === "ver") { FCX.abertos[c.colaborador] = !FCX.abertos[c.colaborador]; fcxDesenhar(); }
      else if (a === "gravarTodos") fcxGravarTodos(c, b);
      else if (a === "solto") fcxSolto(c, b);
      else if (a === "anular") fcxAnular(+b.dataset.id, b);
    };
  });
}

function fcxCartao(c, i) {
  var sel = !!c.selo, ver = !!FCX.abertos[c.colaborador];
  var comDif = c.turnos.filter(function (t) { return t.dif_c || t.acerto_c; }), semDif = c.turnos.length - comDif.length;
  var h = "<section class='card fcx-c" + (sel ? " selado" : "") + "'><div class='fcx-cab'><b>" + esc(c.colaborador) + "</b><span>" + c.n + " turno" + (c.n === 1 ? "" : "s") + " · a imputar <b class='" + fcxCor(c.imputar_c) + "'>" + fcxEur(c.imputar_c) + "</b></span></div>";
  h += "<div class='mut f12'>Falhas " + fcxEur(c.falhas_c) + " · sobras " + fcxEur(c.sobras_c) + " · acertos " + fcxEur(c.acertos_c) + "</div>";
  if (sel) {
    h += "<div class='fcx-selinfo'>🔒 Selado a " + esc(new Date(c.selo.selado_em).toLocaleString("pt-PT", {day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"})) + " por " + esc(c.selo.selado_por) + (c.selo.total_c !== c.imputar_c ? " · ⚠ ao selar era " + fcxEur(c.selo.total_c) + " (os turnos mudaram depois)" : "") + "</div>";
  }
  if (ver || !sel) {
    h += "<div class='sc'><table class='fcx-t'><thead><tr><th class='l'>Dia</th><th class='l'>Turno</th><th>Diferença</th><th class='l'>Acerto e motivo</th><th>A imputar</th></tr></thead><tbody>";
    comDif.forEach(function (t) {
      var ac = t.acertos, mot = ac.map(function (a) { return a.motivo; }).join("; ");
      var mo = ac.length === 1 ? ac[0].motivo : mot;
      h += "<tr" + (sel ? "" : " class='fcx-lin' data-dia='" + t.dia + "' data-t='" + t.turno + "' data-dif='" + t.dif_c + "' data-ac='" + t.acerto_c + "' data-mot='" + esc(mo) + "'") + "><td class='l'>" + dmy(t.dia).slice(0, 5) + "</td><td class='l'>" + (t.turno === "t1" ? "T1" : "T2") + "</td><td class='n " + fcxCor(t.dif_c) + "'>" + sinal(t.dif_c) + "</td><td class='l'>" +
        (sel ? (t.acerto_c ? sinal(t.acerto_c) + " · " + esc(mot) : "<span class='mut'>—</span>")
          : "<span class='fcx-ed'><input inputmode='decimal' placeholder='0,00' value='" + (t.acerto_c ? fmt(t.acerto_c) : "") + "' data-v>" + fcxMotivoHtml(mo) + "</span>") +
        "</td><td class='n " + fcxCor(t.imputar_c) + "' data-imp><b>" + sinal(t.imputar_c) + "</b></td></tr>";
    });
    c.soltos.forEach(function (a) {
      h += "<tr><td class='l' colspan='2'>Acerto do mês</td><td class='n mut'>—</td><td class='l'>" + sinal(a.valor_c) + " · " + esc(a.motivo) + (sel ? "" : " <button class='lk' data-fcx='anular' data-i='" + i + "' data-id='" + a.id + "'>anular</button>") + "</td><td class='n " + fcxCor(a.valor_c) + "'><b>" + sinal(a.valor_c) + "</b></td></tr>";
    });
    h += "</tbody><tfoot><tr class='fcx-res'><td class='l' colspan='4'><b>Resultado do caixa</b> <span class='mut f12' data-pend></span></td><td class='n " + fcxCor(c.imputar_c) + "' data-tot><b>" + fcxEur(c.imputar_c) + "</b></td></tr></tfoot></table></div>";
    if (!sel) h += "<div class='fcx-gravar'><button class='btn p' data-fcx='gravarTodos' data-i='" + i + "' disabled>Gravar alterações</button></div>";
    if (semDif) h += "<div class='mut f12'>+ " + semDif + " turno" + (semDif === 1 ? "" : "s") + " sem diferença</div>";
    if (!sel) h += "<div class='fcx-ed fcx-solto'><input inputmode='decimal' placeholder='Acerto do mês (ex.: -5,00)' data-v>" + fcxMotivoHtml("") + "<button class='mini' data-fcx='solto' data-i='" + i + "'>+ Acerto manual</button></div>";
  }
  h += "<div class='fcx-acoes'>" + (sel ? "<button class='mini' data-fcx='ver' data-i='" + i + "'>" + (ver ? "Esconder turnos" : "Ver turnos") + "</button>" : "") +
    "<button class='mini' data-fcx='pdf' data-i='" + i + "'>PDF</button>" +
    (sel ? "<button class='mini' data-fcx='reabrir' data-i='" + i + "'>🔓 Reabrir</button>" : "<button class='btn p' data-fcx='selar' data-i='" + i + "'>🔒 Selar mês de " + esc(c.colaborador.split(" ")[0]) + "</button>") + "</div>";
  if (sel) h += "<div class='fcx-marca' aria-hidden='true'>SELADO</div>";
  return h + "</section>";
}

// Motivos do acerto (dono, 06/12/2026): Cafetaria, Duplicação de cobrança ou Outro (com texto). Grava-se «Outro: texto».
var FCX_MOTIVOS = ["Cafetaria", "Duplicação de cobrança", "Outro"];
function fcxMotivoHtml(m) {
  m = m || ""; var esc0 = FCX_MOTIVOS.indexOf(m) >= 0 && m !== "Outro" ? m : m ? "Outro" : "", livre = esc0 === "Outro" ? m.replace(/^Outro:\s*/, "") : "";
  return "<select data-ms><option value=''>Motivo…</option>" + FCX_MOTIVOS.map(function (o) { return "<option" + (o === esc0 ? " selected" : "") + ">" + o + "</option>"; }).join("") + "</select>" +
    "<input placeholder='Qual?' value='" + esc(livre) + "' data-m" + (esc0 === "Outro" ? "" : " hidden") + ">";
}
function fcxMotivo(linha) {
  var o = linha.querySelector("[data-ms]").value, t = linha.querySelector("[data-m]").value.trim();
  return o === "Outro" ? (t ? "Outro: " + t : "") : o;
}
function fcxValor(s) { var v = String(s || "").trim(); if (!v) return 0; var n = num(v); return isNaN(n) ? NaN : Math.round(n * 100); }

// Edita-se tudo e grava-se de uma vez (dono, 06/12/2026). O resultado do caixa, em baixo, acompanha o que se escreve.
function fcxMudancas(card) {
  var M = [];
  card.querySelectorAll("tr.fcx-lin").forEach(function (tr) {
    var v = fcxValor(tr.querySelector("[data-v]").value), mot = fcxMotivo(tr), ac = +tr.dataset.ac, mo = tr.dataset.mot;
    if (v === ac && (v === 0 || mot === mo || mot === "Outro: " + mo)) return;
    M.push({tr: tr, dia: tr.dataset.dia, turno: tr.dataset.t, v: v, mot: mot});
  });
  return M;
}
function fcxRecalc(card) {
  var tot = 0, n = 0;
  card.querySelectorAll("tr.fcx-lin").forEach(function (tr) {
    var v = fcxValor(tr.querySelector("[data-v]").value), imp = +tr.dataset.dif + (isNaN(v) ? 0 : v), td = tr.querySelector("[data-imp]");
    td.className = "n " + fcxCor(imp); td.innerHTML = "<b>" + sinal(imp) + "</b>"; tot += imp;
  });
  var i = +card.querySelector("[data-fcx='gravarTodos']").dataset.i, c = FCX.L[i];
  c.soltos.forEach(function (a) { tot += a.valor_c; });
  var M = fcxMudancas(card), td = card.querySelector("[data-tot]"), pe = card.querySelector("[data-pend]"), b = card.querySelector("[data-fcx='gravarTodos']");
  td.className = "n " + fcxCor(tot); td.innerHTML = "<b>" + fcxEur(tot) + "</b>";
  pe.textContent = M.length ? "· " + M.length + " alteraç" + (M.length === 1 ? "ão" : "ões") + " por gravar" : "";
  b.disabled = !M.length; b.textContent = M.length ? "Gravar alterações (" + M.length + ")" : "Gravar alterações";
}
async function fcxGravarTodos(c, b) {
  var card = b.closest(".fcx-c"), M = fcxMudancas(card);
  if (!M.length) return status(true, "Sem alterações.");
  for (var k = 0; k < M.length; k++) {
    if (isNaN(M[k].v)) return status(false, "⚠ Valor inválido no dia " + dmy(M[k].dia).slice(0, 5) + ".");
    if (M[k].v && M[k].mot.length < 3) return status(false, "⚠ Falta o motivo no dia " + dmy(M[k].dia).slice(0, 5) + " (em «Outro», escreva qual).");
  }
  b.disabled = true; b.textContent = "A gravar…";
  try {
    for (k = 0; k < M.length; k++) {
      var m = M[k], tt = c.turnos.find(function (x) { return x.dia === m.dia && x.turno === m.turno; });
      for (var j = 0; j < tt.acertos.length; j++) { var u = await sb.from("msb_falhas_acertos").update({anulado_em: new Date().toISOString()}).eq("id", tt.acertos[j].id); if (u.error) throw u.error; }
      if (m.v) { var r = await sb.from("msb_falhas_acertos").insert({estacao: EST, mes: FCX.mes, colaborador: c.colaborador, dia: m.dia, turno: m.turno, valor_c: m.v, motivo: m.mot}); if (r.error) throw r.error; }
    }
    status(true, M.length + " alteraç" + (M.length === 1 ? "ão gravada" : "ões gravadas") + " ✓");
  } catch (e) { status(false, "⚠ " + falhou(e) + " (parte pode ter ficado gravada; veja a lista)"); }
  carregarFalhasCaixa();
}

async function fcxSolto(c, b) {
  var linha = b.closest(".fcx-ed"), v = fcxValor(linha.querySelector("[data-v]").value), mot = fcxMotivo(linha);
  if (!v || isNaN(v)) return status(false, "⚠ Escreva o valor do acerto (negativo se é falta).");
  if (mot.length < 3) return status(false, "⚠ Escolha o motivo do acerto (em «Outro», escreva qual).");
  b.disabled = true;
  var r = await sb.from("msb_falhas_acertos").insert({estacao: EST, mes: FCX.mes, colaborador: c.colaborador, valor_c: v, motivo: mot});
  if (r.error) { b.disabled = false; return status(false, "⚠ " + falhou(r.error)); }
  status(true, "Acerto gravado ✓"); carregarFalhasCaixa();
}

async function fcxAnular(id, b) {
  if (!(await msbConfirma("Anular este acerto? Fica no registo como anulado.", "Anular"))) return;
  b.disabled = true;
  var r = await sb.from("msb_falhas_acertos").update({anulado_em: new Date().toISOString()}).eq("id", id);
  if (r.error) { b.disabled = false; return status(false, "⚠ " + falhou(r.error)); }
  status(true, "Acerto anulado ✓"); carregarFalhasCaixa();
}

async function fcxSelar(c, b) {
  var card = b.closest(".fcx-c"); if (card.querySelector("tr.fcx-lin") && fcxMudancas(card).length) return status(false, "⚠ Grave primeiro as alterações e depois sele.");
  if (!(await msbConfirma("Selar o mês de " + c.colaborador + " com " + fcxEur(c.imputar_c) + " a imputar? Os acertos ficam bloqueados até reabrir.", "Selar"))) return;
  b.disabled = true;
  var r = await sb.from("msb_falhas_selos").insert({estacao: EST, mes: FCX.mes, colaborador: c.colaborador, total_c: c.imputar_c, resumo: FALHAS.resumo(c)});
  if (r.error) { b.disabled = false; return status(false, "⚠ " + falhou(r.error)); }
  status(true, "Mês de " + c.colaborador + " selado 🔒"); carregarFalhasCaixa();
}

async function fcxReabrir(c, b) {
  if (!(await msbConfirma("Reabrir o mês de " + c.colaborador + "? Volta a poder mexer nos acertos.", "Reabrir"))) return;
  b.disabled = true;
  var r = await sb.from("msb_falhas_selos").update({reaberto_em: new Date().toISOString()}).eq("id", c.selo.id);
  if (r.error) { b.disabled = false; return status(false, "⚠ " + falhou(r.error)); }
  status(true, "Mês reaberto ✓"); carregarFalhasCaixa();
}

/* PDF: uma folha A4 por colaborador, com os turnos com diferença ou acerto, os acertos do mês, o total e as assinaturas. */
async function fcxPdf(L, b) {
  if (b) b.disabled = true;
  try {
    await carregarPdfLib();
    var P = window.PDFLib, doc = await P.PDFDocument.create(), F = await doc.embedFont(P.StandardFonts.Helvetica), B = await doc.embedFont(P.StandardFonts.HelveticaBold);
    var mm = function (v) { return v * 72 / 25.4; }, W = 210, H = 297;
    var azul = P.rgb(0.043, 0.239, 0.569), cinz = P.rgb(0.42, 0.45, 0.5), escuro = P.rgb(0.1, 0.13, 0.17), verm = P.rgb(0.64, 0.18, 0.18), verde = P.rgb(0.23, 0.43, 0.07), claro = P.rgb(0.95, 0.96, 0.97);
    var limpa = function (s) { return String(s).replace(/[  ]/g, " ").replace(/−/g, "-").replace(/[^\x20-\x7E\xA0-\xFF€]/g, ""); };
    var eu = function (c) { return limpa(sinal(c)) + " €"; };
    L.forEach(function (c) {
      var pg = doc.addPage([mm(W), mm(H)]), y = 0;
      var txt = function (s, x, yy, o) { o = o || {}; var f = o.b ? B : F, sz = o.t || 9, t = limpa(s), w = f.widthOfTextAtSize(t, sz); pg.drawText(t, {x: mm(x) - (o.dir ? w : 0), y: mm(H - yy), size: sz, font: f, color: o.c || escuro}); };
      var ret = function (x, yy, w, h, cor) { pg.drawRectangle({x: mm(x), y: mm(H - yy - h), width: mm(w), height: mm(h), color: cor}); };
      var cor = function (v) { return v < 0 ? verm : v > 0 ? verde : cinz; };
      ret(0, 0, W, 22, azul);
      txt("Falhas de caixa", 14, 10, {b: 1, t: 16, c: P.rgb(1, 1, 1)}); txt(fcxMesNome(FCX.mes) + " · " + (FCX_EST[EST] || EST), 14, 17, {t: 10, c: P.rgb(0.85, 0.9, 1)});
      txt(c.colaborador, W - 14, 10, {b: 1, t: 13, c: P.rgb(1, 1, 1), dir: 1}); txt(c.n + " turnos no mês", W - 14, 17, {t: 9, c: P.rgb(0.85, 0.9, 1), dir: 1});
      y = 34;
      ret(14, y - 5, 182, 7, claro);
      [["Dia", 16], ["Turno", 50], ["Valor", 194, 1]].forEach(function (k) { txt(k[0], k[1], y, {b: 1, t: 8.5, c: cinz, dir: k[2]}); });
      y += 7;
      // Folha do colaborador (dono, 06/12/2026): só as contas finais de cada turno, depois do acerto do dono. Sem acertos nem falhas/sobras.
      var linhas = c.turnos.filter(function (t) { return t.imputar_c; });
      linhas.forEach(function (t) {
        txt(dmy(t.dia), 16, y, {t: 9.5}); txt(t.turno === "t1" ? "Turno 1" : "Turno 2", 50, y, {t: 9.5}); txt(eu(t.imputar_c), 194, y, {dir: 1, b: 1, t: 9.5, c: cor(t.imputar_c)});
        pg.drawLine({start: {x: mm(14), y: mm(H - y - 2)}, end: {x: mm(196), y: mm(H - y - 2)}, thickness: 0.3, color: P.rgb(0.85, 0.87, 0.9)}); y += 7;
      });
      c.soltos.forEach(function (a) { txt(a.motivo.slice(0, 70), 16, y, {t: 9.5}); txt(eu(a.valor_c), 194, y, {dir: 1, b: 1, t: 9.5, c: cor(a.valor_c)}); y += 7; });
      var certos = c.n - linhas.length;
      if (certos) { txt(certos + " turno" + (certos === 1 ? "" : "s") + " certo" + (certos === 1 ? "" : "s") + " (sem diferença).", 16, y, {t: 8.5, c: cinz}); y += 7; }
      y += 4; ret(110, y - 6, 86, 11, claro);
      txt("Total do mês", 114, y + 0.5, {b: 1, t: 11}); txt(eu(c.imputar_c), 192, y + 0.5, {b: 1, t: 12, dir: 1, c: cor(c.imputar_c)}); y += 14;
      txt("Valor negativo = faltou dinheiro na caixa.", 14, y, {t: 8, c: cinz}); y += 5;
      if (c.selo) txt("Selado a " + new Date(c.selo.selado_em).toLocaleString("pt-PT") + ".", 14, y, {t: 8, c: cinz});
      y = Math.max(y + 20, 240);
      pg.drawLine({start: {x: mm(14), y: mm(H - y)}, end: {x: mm(94), y: mm(H - y)}, thickness: 0.6, color: escuro});
      pg.drawLine({start: {x: mm(116), y: mm(H - y)}, end: {x: mm(196), y: mm(H - y)}, thickness: 0.6, color: escuro});
      txt("O colaborador", 14, y + 5, {t: 8, c: cinz}); txt("A gerência", 116, y + 5, {t: 8, c: cinz}); txt("Data: ____/____/________", 14, y + 14, {t: 8, c: cinz});
      if (c.selo) pg.drawText("SELADO", {x: mm(60), y: mm(110), size: 64, font: B, color: P.rgb(0.08, 0.5, 0.24), opacity: 0.12, rotate: P.degrees(22)});
      txt("mystationbox · gerado a " + new Date().toLocaleString("pt-PT"), 14, 290, {t: 7, c: cinz});
    });
    var bytes = await doc.save(), url = URL.createObjectURL(new Blob([bytes], {type: "application/pdf"})), a = document.createElement("a");
    a.href = url; a.download = "Falhas_caixa_" + EST + "_" + FCX.mes + (L.length === 1 ? "_" + L[0].colaborador.replace(/\W+/g, "_") : "") + ".pdf";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  } catch (e) { status(false, "⚠ " + falhou(e)); }
  if (b) b.disabled = false;
}
