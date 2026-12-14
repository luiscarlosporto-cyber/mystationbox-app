/* mystationbox · Comunicações Repsol: regras puras (14/12/2026). Testes em app/testes/repsol_com.js. */
"use strict";
var RCOM = {
  SECCOES: {flashrede: "FlashRede", noticias: "Notícias"},
  seccao: function (s) { return RCOM.SECCOES[s] || s || ""; },
  // ids lidos por esta pessoa → {id: lido_em}
  mapaLidos: function (L) { var m = {}; (L || []).forEach(function (x) { m[x.com_id] = x.lido_em; }); return m; },
  // por ler: obrigatórios ainda sem leitura
  porLer: function (C, lidos) { return (C || []).filter(function (c) { return c.obrigatorio && !lidos[c.id]; }); },
  // filtro da lista do colaborador: «porler», «todos», «flashrede», «noticias»
  filtrar: function (C, lidos, f) {
    if (f === "porler") return RCOM.porLer(C, lidos);
    if (f === "flashrede" || f === "noticias") return (C || []).filter(function (c) { return c.seccao === f; });
    return (C || []).slice();
  },
  estado: function (c, lidos) { return lidos[c.id] ? "lido" : c.obrigatorio ? "porler" : "consulta"; },
  // quadro do administrador: uma linha por comunicado obrigatório, uma coluna por pessoa da estação
  quadro: function (C, pessoas, L) {
    var m = {}; (L || []).forEach(function (x) { m[x.com_id + "|" + x.user_id] = x.lido_em; });
    return (C || []).filter(function (c) { return c.obrigatorio; }).map(function (c) {
      var cel = (pessoas || []).map(function (p) { return m[c.id + "|" + p.user_id] || null; });
      return {com: c, cel: cel, faltam: cel.filter(function (x) { return !x; }).length};
    });
  },
  totalEmFalta: function (Q) { return (Q || []).reduce(function (a, r) { return a + r.faltam; }, 0); },
  // primeira parte do texto, para o cartão
  resumo: function (t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); n = n || 160; return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; },
  dataPt: function (d) { return d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "—"; }
};
if (typeof module !== "undefined") module.exports = RCOM;
