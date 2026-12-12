/* mystationbox · Falhas de caixa por colaborador e mês: regras puras (dono, 06/12/2026).
 * A diferença de cada turno é a do Registo diário: recebido + clientes a dever − pagamentos de dívidas − vendas
 * (igual a dif() do index.html). As sobras compensam as falhas e conta-se tudo, mesmo cêntimos.
 * A imputar = soma das diferenças + soma dos acertos ativos (do turno ou soltos no mês). Negativo = falta dinheiro. */
"use strict";
var FALHAS = (function () {
  var RECEBIDO = ["mb_c", "solred_c", "pres_c", "num_c", "forn_c", "chq_c", "cred_c"];
  function dif(r) {
    if (!r || r.vendas_c == null) return null;
    return RECEBIDO.reduce(function (s, k) { return s + (r[k] || 0); }, 0) + (r.dever_c || 0) - (r.pagou_c || 0) - r.vendas_c;
  }
  function chave(dia, turno) { return dia + "|" + turno; }
  // O nome escrito na Caixa varia (ex.: só o primeiro nome, ou o nome completo sem acentos ou com espaços a mais). Junta-se ao colaborador da ficha
  // (msb_colaboradores da estação): nome completo, nome curto ou primeiro nome, se só houver um. Sem ficha, fica o nome escrito.
  function limpo(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim(); }
  function quem(func, colabs) {
    var k = limpo(func); if (!k) return "";
    var L = colabs || [], f = function (cond) { var r = L.filter(cond); return r.length === 1 ? r[0].nome : null; };
    var n = f(function (c) { return limpo(c.nome) === k; }) || f(function (c) { return limpo(c.curto) === k; }) ||
      f(function (c) { return limpo(c.nome).split(" ")[0] === k; });
    if (n) return n;
    return String(func).trim().replace(/\s+/g, " ").toLowerCase().replace(/(^|\s)\S/g, function (x) { return x.toUpperCase(); });
  }
  // turnos: linhas de msb_turnos do mês; acertos: linhas de msb_falhas_acertos do mês (ativas e anuladas); selos: ativos.
  function montar(turnos, acertos, selos, colabs) {
    var C = {}, porTurno = {};
    function col(n) { return C[n] = C[n] || {colaborador: n, turnos: [], soltos: [], n: 0, falhas_c: 0, sobras_c: 0, acertos_c: 0, imputar_c: 0, selo: null}; }
    (turnos || []).forEach(function (r) {
      var d = dif(r), nm = quem(r.func, colabs); if (d == null || !nm) return;
      var c = col(nm), t = {dia: r.dia, turno: r.turno, dif_c: d, acertos: [], acerto_c: 0, imputar_c: d};
      c.turnos.push(t); c.n++; if (d < 0) c.falhas_c += d; else c.sobras_c += d; c.imputar_c += d;
      porTurno[nm + "|" + chave(r.dia, r.turno)] = t;
    });
    (acertos || []).forEach(function (a) {
      if (a.anulado_em) return;
      var c = col(a.colaborador), t = a.dia ? porTurno[a.colaborador + "|" + chave(a.dia, a.turno)] : null;
      if (t) { t.acertos.push(a); t.acerto_c += a.valor_c; t.imputar_c += a.valor_c; } else c.soltos.push(a);
      c.acertos_c += a.valor_c; c.imputar_c += a.valor_c;
    });
    (selos || []).forEach(function (s) { if (!s.reaberto_em && C[s.colaborador]) C[s.colaborador].selo = s; });
    return Object.keys(C).sort(function (a, b) { return a.localeCompare(b, "pt"); }).map(function (k) {
      var c = C[k];
      c.turnos.sort(function (a, b) { return a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.turno < b.turno ? -1 : 1; });
      return c;
    });
  }
  function totais(L) {
    return L.reduce(function (t, c) { t.falhas_c += c.falhas_c; t.sobras_c += c.sobras_c; t.acertos_c += c.acertos_c; t.imputar_c += c.imputar_c; t.selados += c.selo ? 1 : 0; t.n++; return t; },
      {falhas_c: 0, sobras_c: 0, acertos_c: 0, imputar_c: 0, selados: 0, n: 0});
  }
  // O que fica guardado com a selagem: tal como estava nesse momento.
  function resumo(c) {
    return {n: c.n, falhas_c: c.falhas_c, sobras_c: c.sobras_c, acertos_c: c.acertos_c, imputar_c: c.imputar_c,
      turnos: c.turnos.filter(function (t) { return t.dif_c || t.acerto_c; }).map(function (t) { return {dia: t.dia, turno: t.turno, dif_c: t.dif_c, acerto_c: t.acerto_c, motivos: t.acertos.map(function (a) { return a.motivo; })}; }),
      soltos: c.soltos.map(function (a) { return {valor_c: a.valor_c, motivo: a.motivo}; })};
  }
  return {quem: quem, dif: dif, montar: montar, totais: totais, resumo: resumo};
})();
if (typeof module !== "undefined") module.exports = FALHAS;
if (typeof globalThis !== "undefined") globalThis.FALHAS = FALHAS;
