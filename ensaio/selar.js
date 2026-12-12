/* mystationbox · Selar turno na Caixa (dono, 21/11/2026): bloqueia o turno para não se mexer sem querer; «Reabrir» volta a deixar mexer.
 * Guarda msb_turnos.selado_em/selado_por (histórico em msb_eventos). Um turno selado fica com a moldura verde e tudo o que se edita nele
 * desligado (campos, saídas, cofre, clientes, saídas TABACO). O quadro Faltas continua a poder dar uma saída como recebida.
 * Obrigatório para selar (dono, 06/12/2026): Vendas, MB, Solred €, Solred litros gravados (0 conta) e, em Santo Tirso, todas as saídas
 * de caixa do turno entregues. A diferença não impede (aviso). Selado: carimbo «SELADO» em marca de água sobre o turno.
 * Usa do index.html: sb, EST, DIA, ADMIN, PERFIL, LINHAS, guardar, desenharDia, status, falhou, esc. */
"use strict";
(function () {
  function selado(t) { return !!(LINHAS[t] && LINHAS[t].selado_em); }
  // «Visto» (dono, 12/12/2026): já revi este turno, mas ainda falta algo para selar. Fica azul, com quem viu, quando e o que falta.
  function visto(t) { return !selado(t) && !!(LINHAS[t] && LINHAS[t].visto_em); }
  window.turnoSelado = selado;

  var OBRIG = [["vendas_c", "Vendas"], ["mb_c", "MB"], ["solred_c", "Solred €"], ["lit_cl", "Solred litros"]];
  function hora(t) { return new Date(t).toLocaleString("pt-PT", {day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"}).replace(",", " ·"); }
  // O que falta para poder selar: [{ok, txt}] e se está tudo.
  function verificar(t) {
    var r = LINHAS[t] || {}, L = [];
    OBRIG.forEach(function (c) { L.push({ok: r[c[0]] != null, txt: c[1] + (r[c[0]] != null ? "" : ": falta")}); });
    if (EST !== "pnf") {
      var S = (SAIDAS || []).filter(function (x) { return x.turno === t; }), por = S.filter(function (x) { return !x.recebido; });
      L.push({ok: !por.length, txt: por.length ? "Saídas: " + por.length + " por entregar (" + eur(por.reduce(function (a, x) { return a + (x.valor_c || 0); }, 0)) + ")" : "Saídas: " + (S.length ? "todas entregues (" + S.length + ")" : "nenhuma")});
    }
    var d = typeof dif === "function" ? dif(r) : null;
    return {L: L, pronto: L.every(function (x) { return x.ok; }), dif: d};
  }
  function caixa(card, t, s) {
    var box = card.querySelector(".selChk");
    if (!ADMIN || s) { if (box) box.remove(); return; }
    var v = verificar(t), h = "<div class='selTit'>Para selar o turno</div>" +
      v.L.map(function (x) { return "<div class='" + (x.ok ? "sOk" : "sNo") + "'>" + (x.ok ? "✔ " : "✖ ") + esc(x.txt) + "</div>"; }).join("") +
      (v.dif ? "<div class='sAv'>⚠ Diferença " + (v.dif > 0 ? "+" : "") + eur(v.dif) + " (não impede de selar)</div>" : "") +
      "<button class='btn " + (v.pronto ? "p" : "") + " selBig' data-selbig='" + t + "'" + (v.pronto ? "" : " disabled") + ">🔒 Selar turno — nada mais a rever</button>" +
      (v.pronto ? "" : "<div class='mut f12'>Complete o que está a vermelho.</div>") +
      "<button class='btn selVisBtn' data-selvis='" + t + "'>" + (visto(t) ? "Desfazer visto" : "👁 Marcar como visto") + "</button>";
    if (!box) { box = document.createElement("div"); box.className = "selChk"; var cb = card.querySelector(".cb"); (cb || card).appendChild(box); }
    if (box.dataset.h !== h) { box.dataset.h = h; box.innerHTML = h; box.querySelector("[data-selbig]").onclick = function () { mudar(t); }; box.querySelector("[data-selvis]").onclick = function () { marcarVisto(t); }; }
  }
  function faixaVisto(card, t, s) {
    var f = card.querySelector(".visInfo"), hd = card.querySelector(".ch"), tag = hd && hd.querySelector(".visTag"), vv = visto(t), r = LINHAS[t] || {};
    card.classList.toggle("tVisto", vv);
    if (hd && vv && !tag) { tag = document.createElement("span"); tag.className = "visTag"; tag.textContent = "👁 Visto"; var b = hd.querySelector("[data-selar]"); hd.insertBefore(tag, b || null); }
    if (tag && !vv) tag.remove();
    // Carimbo «VISTO» desbotado (dono, 12/12/2026): azul, tracejado e mais leve que o SELADO; os números ficam nítidos.
    var mv = card.querySelector(".visMarca");
    if (vv && !mv) { mv = document.createElement("div"); mv.className = "visMarca"; mv.setAttribute("aria-hidden", "true"); mv.innerHTML = "<div class='visCarimbo'>VISTO</div>"; card.appendChild(mv); }
    if (!vv && mv) mv.remove();
    if (!vv) { if (f) f.remove(); return; }
    var falta = verificar(t).L.filter(function (x) { return !x.ok; }).map(function (x) { return x.txt; });
    var h = "Visto" + (r.visto_por && NOMES[r.visto_por] ? " por " + esc(NOMES[r.visto_por]) : "") + " · " + esc(hora(r.visto_em)) +
      (falta.length ? "<br><b>Falta: " + esc(falta.join("; ")) + "</b>" : "<br><b>Pronto a selar.</b>");
    if (!f) { f = document.createElement("div"); f.className = "visInfo"; hd ? hd.after(f) : card.prepend(f); }
    if (f.dataset.h !== h) { f.dataset.h = h; f.innerHTML = h; }
  }
  // Junto à data: estado dos dois turnos do dia (🔒 selado · 👁 visto · por ver).
  function faixaDia() {
    var d = document.getElementById("dDia"); if (!d) return;
    var el = document.getElementById("selDia");
    if (!el) { el = document.createElement("span"); el.id = "selDia"; el.className = "selDia"; d.parentNode.insertBefore(el, document.getElementById("dHoje") ? document.getElementById("dHoje").nextSibling : null); }
    var h = ["t1", "t2"].filter(function (t) { return document.querySelector("#turnos .ch." + t); }).map(function (t) {
      var n = t === "t1" ? "T1" : "T2";
      return selado(t) ? "<span class='sdS'>🔒 " + n + "</span>" : visto(t) ? "<span class='sdV'>👁 " + n + "</span>" : "<span class='sdP'>" + n + " por ver</span>";
    }).join(" ");
    if (el.innerHTML !== h) el.innerHTML = h;
  }
  async function marcarVisto(t) {
    var v = visto(t), linha = {estacao: EST, dia: DIA, turno: t, visto_em: v ? null : new Date().toISOString(), visto_por: v ? null : (PERFIL && PERFIL.id) || null};
    try {
      var r = await sb.from("msb_turnos").upsert(linha, {onConflict: "estacao,dia,turno"}).select().single(); if (r.error) throw r.error;
      LINHAS[t] = r.data; aplicar(); status(true, v ? "Visto desfeito" : "Turno marcado como visto 👁");
    } catch (e) { status(false, "⚠ " + falhou(e)); }
  }
  function marca(card, t, s) {
    var m = card.querySelector(".selMarca"), r = LINHAS[t] || {};
    card.classList.toggle("selado", s);
    if (!s) { if (m) m.remove(); return; }
    var h = "<div class='selCarimbo'>SELADO</div><div class='selQuando'>" + esc(hora(r.selado_em)) + (r.selado_por && NOMES[r.selado_por] ? " · " + esc(NOMES[r.selado_por]) : "") + "</div>";
    if (!m) { m = document.createElement("div"); m.className = "selMarca"; m.setAttribute("aria-hidden", "true"); card.appendChild(m); }
    if (m.dataset.h !== h) { m.dataset.h = h; m.innerHTML = h; }
  }

  function aplicar() {
    ["t1", "t2"].forEach(function (t) {
      var h = document.querySelector("#turnos .ch." + t); if (!h) return;
      var card = h.closest(".card"), s = selado(t);
      var b = h.querySelector("[data-selar]");
      if (ADMIN && !b) { b = document.createElement("button"); b.className = "mini"; b.dataset.selar = t; b.style.marginLeft = "8px"; h.appendChild(b); b.onclick = function () { mudar(t); }; }
      var pronto = s || verificar(t).pronto;
      if (b) { var tx = s ? "🔓 Reabrir" : "🔒 Selar"; if (b.textContent !== tx) b.textContent = tx; b.title = s ? "Selado: carregue para voltar a poder mexer neste turno" : pronto ? "Nada mais a rever neste turno" : "Falta preencher o obrigatório (ver no fim do turno)"; if (b.disabled !== !pronto) b.disabled = !pronto; }
      card.style.outline = s ? "2px solid #15803D" : ""; card.style.outlineOffset = s ? "-2px" : "";
      caixa(card, t, s); marca(card, t, s); faixaVisto(card, t, s);
      // Casas obrigatórias: laranja enquanto vazias, verde depois de gravadas (dono, 06/12/2026).
      var r = LINHAS[t] || {};
      [["vendas", "vendas_c"], ["mb", "mb_c"], ["solred", "solred_c"], ["lit", "lit_cl"]].forEach(function (c) {
        var el = card.querySelector("input[data-k='" + c[0] + "']"), lb = el && el.closest("label"); if (!lb) return;
        var cheio = r[c[1]] != null;
        if (!lb.classList.contains("obr")) lb.classList.add("obr");
        lb.classList.toggle("obrOk", cheio); lb.classList.toggle("obrFalta", !cheio);
        var tx = lb.firstChild; if (tx && tx.nodeType === 3) { var nv = (cheio ? "✔ " : "✱ ") + tx.data.replace(/^(✔|✱) /, ""); if (tx.data !== nv) tx.data = nv; }
      });
      card.querySelectorAll("input,button,select,textarea").forEach(function (el) {
        if (el.dataset.selar || el.dataset.selbig || el.dataset.selvis) return;
        if (s) { if (!el.disabled) { el.disabled = true; el.dataset.seladoOff = "1"; } }
        else if (el.dataset.seladoOff) { el.disabled = false; delete el.dataset.seladoOff; }
      });
    });
    faixaDia();
  }

  async function mudar(t) {
    var s = selado(t);
    if (!s) { var v = verificar(t); if (!v.pronto) { status(false, "⚠ Para selar falta: " + v.L.filter(function (x) { return !x.ok; }).map(function (x) { return x.txt; }).join("; ")); aplicar(); return; } }
    if (s && !(await msbConfirma("Reabrir o " + (t === "t1" ? "Turno 1" : "Turno 2") + "? Fica outra vez editável.", "Reabrir"))) return;
    var linha = {estacao: EST, dia: DIA, turno: t, selado_em: s ? null : new Date().toISOString(), selado_por: s ? null : (PERFIL && PERFIL.id) || null};
    try {
      var r = await sb.from("msb_turnos").upsert(linha, {onConflict: "estacao,dia,turno"}).select().single(); if (r.error) throw r.error;
      LINHAS[t] = r.data; aplicar(); status(true, s ? "Turno reaberto ✓" : "Turno selado 🔒");
    } catch (e) { status(false, "⚠ " + falhou(e)); }
  }

  // Não gravar num turno selado, venha de onde vier (pré-preenchimento do CBOS incluído).
  var guardar0 = guardar;
  guardar = async function (el) { if (el && el.dataset && selado(el.dataset.t)) { status(false, "🔒 Turno selado: reabra-o para mexer"); return; } var r = await guardar0(el); agendar(); return r; };

  // Sempre que o turno é redesenhado (Caixa, saídas, cofre de Penafiel, saídas TABACO), volta a aplicar.
  var vez = null;
  function agendar() { if (vez) return; vez = setTimeout(function () { vez = null; aplicar(); }, 0); }
  var des0 = desenharDia;
  desenharDia = function (p) { var r = des0(p); aplicar(); return r; };
  var tt = document.getElementById("turnos"); if (tt) new MutationObserver(agendar).observe(tt, {childList: true, subtree: true});
  window.selarAplicar = aplicar;
})();
