/* mystationbox · Receções de combustível: regras do relatório mensal (01/12/2026, pedido do dono).
 * Puras (sem página), para a app (app/combustivel.js) e para os testes (app/testes/rececoes.js).
 * Entradas: linhas de msb_comb_entradas (produto, qtd em centilitros, kg×100 no GPL, guia, nota, dia) e, para as vendas,
 * as linhas de combustível da FOLHA DE FECHO TURNO MENSAL (nome, …, volume em cl na posição 2). */
(function (raiz) {
  "use strict";
  /* Produto da app de um nome do CBOS (mesma regra do Reporte ENSE: o NEXA primeiro, porque também diz DIESEL). */
  function produtoDe(nome, produtos, PROD) {
    if (/NEXA/.test(nome)) return produtos.indexOf("nexa") >= 0 ? "nexa" : null;
    return produtos.find(function (k) { return k !== "nexa" && PROD[k] && PROD[k].cbos && PROD[k].cbos.test(nome); }) || null;
  }
  /* Totais por produto: centilitros, kg×100 (GPL), descargas (linhas) e guias diferentes. */
  function totais(L) {
    var t = {};
    (L || []).forEach(function (x) {
      var o = t[x.produto] || (t[x.produto] = {cl: 0, kg: 0, temKg: false, descargas: 0, guias: {}});
      o.cl += x.qtd; o.descargas++;
      if (x.kg != null) { o.kg += x.kg; o.temKg = true; }
      o.guias[x.guia || ("sem nº " + x.dia)] = 1;
    });
    return t;
  }
  /* Litros vendidos por produto (cl) a partir das linhas de combustível da folha de fecho mensal. null = sem folha. */
  function vendidos(comb, produtos, PROD) {
    if (!comb) return null;
    var v = {};
    comb.forEach(function (x) { var p = produtoDe(x[0], produtos, PROD); if (p) v[p] = (v[p] || 0) + x[2]; });
    return v;
  }
  /* Origem de uma linha: o que veio do CBOS (pelo OCTAN AI ou pelo Excel do histórico) diz «do sistema Repsol» na nota. */
  function origem(x) { return /do sistema Repsol/.test(x.nota || "") ? "cbos" : "mao"; }
  /* Linhas do resumo: um produto por linha, só os que têm receção, mês anterior ou venda. */
  function resumo(L, Lant, comb, produtos, PROD) {
    var t = totais(L), a = totais(Lant), v = vendidos(comb, produtos, PROD);
    return produtos.filter(function (p) { return PROD[p] && PROD[p].u === "L" && (t[p] || a[p] || (v && v[p])); }).map(function (p) {
      var o = t[p] || {cl: 0, kg: 0, temKg: false, descargas: 0, guias: {}};
      return {produto: p, cl: o.cl, kg: o.temKg ? o.kg : null, descargas: o.descargas, guias: Object.keys(o.guias).length,
        media: o.descargas ? Math.round(o.cl / o.descargas) : null, anterior: a[p] ? a[p].cl : 0,
        vendido: v ? (v[p] || 0) : null, diferenca: v ? o.cl - (v[p] || 0) : null};
    });
  }
  /* Descargas agrupadas por guia (mesmo dia e guia = uma descarga com vários produtos), mais recentes primeiro. */
  function guias(L) {
    var G = [], gi = {};
    (L || []).slice().sort(function (x, y) { return x.dia < y.dia ? 1 : x.dia > y.dia ? -1 : (y.id || 0) - (x.id || 0); }).forEach(function (x) {
      var k = x.dia + "|" + (x.guia || "") + "|" + (x.guia ? "" : String(x.criado || x.id).slice(0, 16));
      if (!gi[k]) { gi[k] = {dia: x.dia, guia: x.guia || "", it: [], origem: origem(x)}; G.push(gi[k]); }
      gi[k].it.push(x);
      if (origem(x) === "mao") gi[k].origem = "mao";
    });
    return G;
  }
  /* Tanque escrito na nota pelo CBOS («Tanque 3 · do sistema Repsol»). */
  function tanque(x) { var m = /Tanque\s*(\d+)/i.exec(x.nota || ""); return m ? m[1] : ""; }
  var api = {produtoDe: produtoDe, totais: totais, vendidos: vendidos, origem: origem, resumo: resumo, guias: guias, tanque: tanque};
  raiz.RECECOES = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
