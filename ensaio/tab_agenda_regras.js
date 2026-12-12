/* mystationbox · Agenda das tabaqueiras: regras puras (dono, 10/12/2026).
 * As marcas pedem um dia inteiro para a ação de venda; só uma marca por dia em cada estação (igual ao índice único da base
 * de dados: os recusados não ocupam o dia). Cada pedido fica «por validar» até o dono decidir. */
"use strict";
var TAGENDA = (function () {
  var MARCAS = ["JTI", "Tabaqueira", "BAT"];   // «GLO» passou a «BAT» (dono, 10/12/2026)
  function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function ocupa(m) { return m.estado !== "recusada"; }
  // Quem já ocupa esse dia na estação (ou null).
  function ocupado(L, estacao, dia) { return (L || []).find(function (m) { return m.estacao === estacao && m.dia === dia && ocupa(m); }) || null; }
  // Os n dias livres mais próximos a partir de `dia` (inclusive), para sugerir quando há choque.
  function livres(L, estacao, dia, n) {
    var d = new Date(dia + "T12:00:00"), R = [];
    for (var i = 0; i < 120 && R.length < (n || 3); i++) { var k = iso(d); if (!ocupado(L, estacao, k)) R.push(k); d.setDate(d.getDate() + 1); }
    return R;
  }
  // Semanas do mês (segunda a domingo) com as marcações de cada dia: [[{dia, doMes, m}|null x7]].
  function mes(L, estacao, m) {
    var p = m.split("-"), d1 = new Date(+p[0], +p[1] - 1, 1, 12), dias = new Date(+p[0], +p[1], 0).getDate();
    var S = [], sem = new Array((d1.getDay() + 6) % 7).fill(null);
    for (var i = 1; i <= dias; i++) {
      var k = m + "-" + String(i).padStart(2, "0");
      sem.push({dia: k, n: i, m: (L || []).filter(function (x) { return x.estacao === estacao && x.dia === k; })
        .sort(function (a, b) { return ocupa(a) === ocupa(b) ? 0 : ocupa(a) ? -1 : 1; })});
      if (sem.length === 7) { S.push(sem); sem = []; }
    }
    if (sem.length) { while (sem.length < 7) sem.push(null); S.push(sem); }
    return S;
  }
  function porValidar(L) { return (L || []).filter(function (m) { return m.estado === "por_validar"; }).sort(function (a, b) { return a.dia < b.dia ? -1 : 1; }); }
  function deHoje(L, estacao, hoje) { var o = ocupado(L, estacao, hoje); return o && o.estado === "aprovada" ? o : null; }
  return {MARCAS: MARCAS, iso: iso, ocupado: ocupado, livres: livres, mes: mes, porValidar: porValidar, deHoje: deHoje};
})();
if (typeof module !== "undefined") module.exports = TAGENDA;
if (typeof globalThis !== "undefined") globalThis.TAGENDA = TAGENDA;
