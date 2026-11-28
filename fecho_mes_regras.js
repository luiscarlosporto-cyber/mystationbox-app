/* mystationbox · Fechar o mês (Fase 3 da auditoria de 28/11/2026, «siga» do dono): o que falta em cada estação para dar o mês por fechado.
 * Só lê o estado que cada módulo já guarda; não fecha nada sozinho. Cada linha abre a página onde se resolve. Testes: node app/testes/fecho_mes.js
 * D (uma estação): turnos [{dia, turno, selado_em}] do mês · saidas [{dia}] por entregar · folha, vendasMes, vendasArt, tms (já carregados?) ·
 * extratoAte (último dia do extrato) · porClassificar (movimentos do banco do mês sem classificação) · despesas [{estado}] do mês ·
 * ense (n.º de valores do reporte) · ponto (estado do fecho do ponto) · periodo (estado do livro de movimentos).
 * Não se conseguiu ler: null nas listas e nos sim/não, undefined em extratoAte, ponto e periodo (aí null quer dizer «ainda não existe»).
 * O que não se leu fica azul («Não consegui ler»), nunca verde nem falta. */
"use strict";
(function (raiz) {
  function diasMes(m) { return new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(); }
  function plural(n, um, varios) { return n + " " + (n === 1 ? um : varios); }
  function lista(D, mes, hoje) {
    var fim = mes + "-" + String(diasMes(mes)).padStart(2, "0"), aDecorrer = hoje <= fim;
    var ultimo = aDecorrer ? (+hoje.slice(8, 10) - 1) : diasMes(mes);   // mês em curso: até ontem
    var L = [], ok = function (txt) { return {tom: "ok", txt: txt || "Feito"}; }, at = function (txt) { return {tom: "at", txt: txt}; }, az = function (txt) { return {tom: "az", txt: txt}; };
    var depois = az("Chega depois do fim do mês"), semLer = az("Não consegui ler");
    function linha(k, nome, p, e) { L.push({k: k, nome: nome, tom: e.tom, txt: e.txt, p: p}); }
    var T = D.turnos, tem = {};
    if (T) T.forEach(function (r) { tem[r.dia + r.turno] = r; });
    var falta = 0, porSelar = 0;
    if (T) for (var i = 1; i <= ultimo; i++) ["t1", "t2"].forEach(function (t) { var r = tem[mes + "-" + String(i).padStart(2, "0") + t]; if (!r) falta++; else if (!r.selado_em) porSelar++; });
    linha("turnos", "Turnos registados", "mes", !T ? semLer : falta ? at(plural(falta, "turno por registar", "turnos por registar")) : ok());
    linha("selados", "Turnos selados", "mes", !T ? semLer : porSelar ? at(plural(porSelar, "turno por selar", "turnos por selar")) : ok());
    var S = D.saidas ? D.saidas.filter(function (x) { return x.dia >= mes + "-01" && x.dia <= fim; }).length : null;
    linha("saidas", "Saídas de caixa entregues", "sai", S == null ? semLer : S ? at(plural(S, "saída de caixa por entregar", "saídas de caixa por entregar")) : ok());
    var doc = function (v) { return v == null ? semLer : v ? ok("Carregado") : aDecorrer ? depois : at("Por carregar"); };
    linha("folha", "Folha de fecho do CBOS", "car", doc(D.folha));
    linha("formas", "Turno por formas de cobrança", "car", doc(D.vendasMes));
    linha("artigos", "Vendas por artigo", "va", doc(D.vendasArt));
    linha("tms", "Fecho mensal TMS", "tms", doc(D.tms));
    var b = D.extratoAte === undefined ? null : D.extratoAte, nb = D.porClassificar || 0, ban;
    if (b === null && D.extratoAte === null) ban = at("Nenhum extrato carregado");
    else if (b == null) ban = semLer;
    else { var p = []; if (b < fim && !aDecorrer) p.push("Extrato só até " + b.slice(8, 10) + "/" + b.slice(5, 7)); if (nb) p.push(plural(nb, "movimento por classificar", "movimentos por classificar")); ban = p.length ? at(p.join(" · ")) : aDecorrer ? az("Mês a decorrer") : ok(); }
    linha("banco", "Extrato do banco", "ban", ban);
    var Dp = D.despesas, pc = Dp ? Dp.filter(function (x) { return x.estado === "por_confirmar"; }).length : 0, pp = Dp ? Dp.filter(function (x) { return x.estado === "por_preencher"; }).length : 0;
    linha("despesas", "Despesas confirmadas", "dsp", !Dp ? semLer : pc || pp ? at([pc ? pc + " por confirmar" : "", pp ? pp + " por preencher" : ""].filter(Boolean).join(" · ")) : ok());
    linha("ense", "Reporte mensal ENSE", "ense", D.ense == null ? semLer : D.ense ? ok("Preenchido") : aDecorrer ? depois : at("Por preencher"));
    linha("ponto", "Fecho do ponto validado", "ptf", D.ponto === undefined ? semLer : D.ponto === "validado" ? ok("Validado") : aDecorrer ? depois : at("Por validar"));
    linha("livro", "Livro de movimentos fechado", "liv", D.periodo === undefined ? semLer : D.periodo === "fechado" ? ok("Fechado") : aDecorrer ? az("Fecha-se no fim, com tudo o resto feito") : at("Aberto"));
    return L;
  }
  function resumo(L) { var f = L.filter(function (x) { return x.tom === "ok"; }).length; return {feitos: f, total: L.length, fechado: f === L.length}; }
  var FECHO = {lista: lista, resumo: resumo};
  if (typeof module !== "undefined" && module.exports) module.exports = FECHO; else raiz.FECHO = FECHO;
})(this);
