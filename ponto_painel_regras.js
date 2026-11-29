/* Contas do Painel do Ponto (administrador) e de «O meu ponto» (colaborador), fases C e D do Ponto Digital (29/11/2026).
 * Recebem linhas como as da Gestão de Picagens: {cid, nome, est, dia, cod, R: PONTO.dia(...), st: PONTO.estadoDia(...), porDecidir}.
 * Só contam; não decidem nada. O tempo a mais é o calculado: só conta depois de aprovado no Fecho do mês (regra do dono, 26/11/2026).
 * Testes: node app/testes/ponto_painel.js */
"use strict";
var PONTO_PAINEL = (function () {
  function aberto(R) { return R.pares.some(function (p) { return p.s == null; }) && !R.sem_saida.length; }
  function porEntrar(R) { return !aberto(R) && R.partes.some(function (p) { return p.estado === "por_entrar"; }) && !R.faltas.length; }
  function porNome(a, b) { return a.nome.localeCompare(b.nome, "pt"); }

  /* o dia de hoje: quem está, quem falta, quem ainda vai entrar */
  function hoje(L) {
    var o = {presentes: [], ausentes: [], porEntrar: [], sairam: [], incompletas: [], atrasos: [], porValidar: [], ocorrencias: 0};
    L.slice().sort(porNome).forEach(function (x) {
      var R = x.R;
      if (aberto(R)) o.presentes.push(x);
      else if (R.sem_saida.length) o.incompletas.push(x);
      else if (R.faltas.length) o.ausentes.push(x);
      else if (porEntrar(R)) o.porEntrar.push(x);
      else if (R.pares.length) o.sairam.push(x);
      if (R.atraso) o.atrasos.push(x);
      if (x.st === "pendente") o.porValidar.push(x);
      o.ocorrencias += x.porDecidir || 0;
    });
    return o;
  }

  /* o mês por pessoa e o total */
  function mes(L) {
    var P = {}, T = {trabalhado: 0, extra: 0, atrasos: 0, atrasoMin: 0, faltas: 0, porValidar: 0, ocorrencias: 0, dias: 0};
    L.forEach(function (x) {
      var p = P[x.cid] = P[x.cid] || {cid: x.cid, nome: x.nome, trabalhado: 0, extra: 0, atrasos: 0, atrasoMin: 0, faltas: 0, porValidar: 0, ocorrencias: 0, dias: 0};
      var R = x.R, s = {trabalhado: R.trabalhado, extra: R.extra, atrasos: R.atraso ? 1 : 0, atrasoMin: R.atraso, faltas: R.faltas.length ? 1 : 0,
        porValidar: x.st === "pendente" ? 1 : 0, ocorrencias: x.porDecidir || 0, dias: R.pares.length ? 1 : 0};
      Object.keys(s).forEach(function (k) { p[k] += s[k]; T[k] += s[k]; });
    });
    return {pessoas: Object.keys(P).map(function (k) { return P[k]; }).sort(porNome), total: T};
  }

  /* dias do mês «AAAA-MM» até hoje (inclusive); mês passado = todos */
  function diasAte(mes, hojeISO) {
    var p = mes.split("-"), n = new Date(Date.UTC(+p[0], +p[1], 0)).getUTCDate(), L = [];
    for (var d = 1; d <= n; d++) { var k = mes + "-" + String(d).padStart(2, "0"); if (k > hojeISO) break; L.push(k); }
    return L;
  }

  return {hoje: hoje, mes: mes, diasAte: diasAte};
})();
if (typeof module !== "undefined") module.exports = PONTO_PAINEL;
