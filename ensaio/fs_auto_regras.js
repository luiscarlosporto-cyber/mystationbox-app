/* mystationbox · Formação: regras puras do quadro da equipa e da atribuição automática (dono, 15/12/2026). Testes em app/testes/fs_auto.js.
 * Prazo pelo tamanho (igual a msb_fs_prazo_dias): até 30 min → curto; até 90 min → médio; maior → longo.
 * Casa do quadro (colaborador × curso ou percurso), por esta ordem:
 *   bloqueado → «bloq»; em curso com prazo passado → «fora»; em curso → «curso» (uma renovação pedida com a formação ainda válida → «termina»);
 *   feito: sem validade ou a mais de 60 dias → «ok»; a 60 dias ou menos → «termina»; validade passada → «fora»; nada → «nao». */
"use strict";
var FSAUTO = (function () {
  var ABERTOS = ["por_comecar", "em_curso", "teste", "aguarda"];
  function prazoDias(min, cf) { min = +min || 0; return min <= 30 ? cf.prazo_curto : min <= 90 ? cf.prazo_medio : cf.prazo_longo; }
  function minTxt(min) {
    min = Math.round(+min || 0); if (min < 60) return min + " min";
    var h = Math.floor(min / 60), m = min % 60; return h + " h" + (m ? " " + (m < 10 ? "0" : "") + m : "");
  }
  function dPT(d) { if (!d) return ""; var p = String(d).slice(0, 10).split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function mesPT(d) { if (!d) return ""; var p = String(d).slice(0, 10).split("-"); return p[1] + "/" + p[0]; }
  function dias(a, b) { return Math.round((Date.parse(String(a).slice(0, 10) + "T12:00:00Z") - Date.parse(String(b).slice(0, 10) + "T12:00:00Z")) / 864e5); }
  var NOMES = {por_comecar: "Por começar", em_curso: "Em curso", teste: "No teste", aguarda: "À espera"};

  /* estado de um registo feito (com validade) */
  function porValidade(reg, hoje, t1) {
    if (!reg.validade) return {estado: "ok", t1: t1, t2: dPT(reg.data) + " · sem validade"};
    var falta = dias(reg.validade, hoje);
    if (falta < 0) return {estado: "fora", t1: "❌ Expirou", t2: "a " + dPT(reg.validade)};
    if (falta <= 60) return {estado: "termina", t1: "⚠️ Termina " + dPT(reg.validade), t2: "feito " + dPT(reg.data)};
    return {estado: "ok", t1: t1, t2: dPT(reg.data) + " · até " + mesPT(reg.validade)};
  }
  /* item = {curso} ou {percurso}; Q = resposta de msb_fs_quadro */
  function celula(Q, colab, item) {
    var hoje = Q.hoje, A, reg = null, R = Q.registos.filter(function (r) { return r.colab === colab; });
    var maisRecente = function (L) { return L.slice().sort(function (a, b) { return a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id; })[0] || null; };
    if (item.curso) {
      A = Q.atribuicoes.filter(function (a) { return a.colab === colab && a.curso === item.curso && !a.percurso; }).sort(function (a, b) { return a.id - b.id; });
      var ids = A.map(function (a) { return a.id; }), tipo = Q.tipos_cursos[item.curso];
      reg = maisRecente(R.filter(function (r) { return ids.indexOf(r.atribuicao_id) >= 0 || (tipo && r.tipo_id === tipo); }));
      var ult = A[A.length - 1] || null, base = {atrib: ult, registo: reg};
      if (ult && ult.estado === "bloqueado") return Object.assign(base, {estado: "bloq", t1: "🔒 Bloqueado", t2: ult.tentativas + " tentativas sem passar"});
      if (ult && ABERTOS.indexOf(ult.estado) >= 0) {
        if (reg && reg.validade && dias(reg.validade, hoje) >= 0 && ult.origem === "renovacao")
          return Object.assign(base, {estado: "termina", t1: "⚠️ Termina " + dPT(reg.validade), t2: "renovação pedida · " + NOMES[ult.estado].toLowerCase()});
        if (ult.prazo && ult.prazo < hoje) return Object.assign(base, {estado: "fora", t1: "❌ Fora do prazo", t2: "era " + dPT(ult.prazo).slice(0, 5) + " · " + NOMES[ult.estado].toLowerCase()});
        return Object.assign(base, {estado: "curso", t1: "⏳ " + NOMES[ult.estado], t2: ult.prazo ? "prazo " + dPT(ult.prazo).slice(0, 5) : "sem prazo"});
      }
      if (reg) return Object.assign(base, porValidade(reg, hoje, "✅ Feito" + (reg.nota != null ? " · " + reg.nota + " %" : "")));
      return Object.assign(base, {estado: "nao", t1: "— Não atribuído", t2: ""});
    }
    // percurso: o grupo mais recente
    A = Q.atribuicoes.filter(function (a) { return a.colab === colab && a.percurso === item.percurso; });
    var grupos = {}; A.forEach(function (a) { (grupos[a.percurso_atrib] = grupos[a.percurso_atrib] || []).push(a); });
    var g = Object.keys(grupos).map(function (k) { return grupos[k]; }).sort(function (x, y) {
      return Math.max.apply(null, y.map(function (a) { return a.id; })) - Math.max.apply(null, x.map(function (a) { return a.id; })); })[0] || [];
    g.sort(function (a, b) { return a.ordem - b.ordem; });
    var tipoP = Q.tipos_percursos[item.percurso], chaves = Object.keys(grupos);
    reg = maisRecente(R.filter(function (r) { return (!r.atribuicao_id && r.percurso_atrib && chaves.indexOf(r.percurso_atrib) >= 0) || (tipoP && r.tipo_id === tipoP); }));
    var feitos = g.filter(function (a) { return a.estado === "concluido"; }).length, total = g.length;
    var atual = g.filter(function (a) { return a.estado !== "concluido"; })[0] || null, b2 = {atrib: atual, registo: reg, grupo: g};
    if (atual && atual.estado === "bloqueado") return Object.assign(b2, {estado: "bloq", t1: "🔒 Bloqueado", t2: "módulo " + (feitos + 1) + " de " + total});
    if (atual) {
      if (atual.prazo && atual.prazo < hoje && atual.estado !== "aguarda") return Object.assign(b2, {estado: "fora", t1: "❌ Fora do prazo", t2: "módulo " + (feitos + 1) + " · era " + dPT(atual.prazo).slice(0, 5)});
      return Object.assign(b2, {estado: "curso", t1: "⏳ Módulo " + (feitos + 1) + " de " + total, t2: atual.prazo ? "prazo " + dPT(atual.prazo).slice(0, 5) : ""});
    }
    if (reg) return Object.assign(b2, porValidade(reg, hoje, "✅ Percurso feito" + (total ? " · " + feitos + " de " + total : "")));
    return Object.assign(b2, {estado: "nao", t1: "— Não atribuído", t2: ""});
  }
  /* colunas do quadro: cursos soltos e percursos (os módulos de um percurso ficam numa só coluna) */
  function colunas(Q) {
    return Q.cursos.map(function (c) { return {curso: c.id, titulo: c.titulo, min: c.horas * 60}; })
      .concat(Q.percursos.filter(function (p) { return p.publicado; }).map(function (p) { return {percurso: p.id, titulo: p.titulo, min: p.horas * 60, modulos: p.modulos}; }));
  }
  function resumo(Q) {
    var r = {ok: 0, termina: 0, curso: 0, fora: 0, bloq: 0, nao: 0}, cols = colunas(Q), horas = 0, n = 0;
    Q.colaboradores.forEach(function (c) {
      cols.forEach(function (it) { r[celula(Q, c.id, it).estado]++; });
      horas += +c.horas || 0; n++;
    });
    var atrib = r.ok + r.termina + r.curso + r.fora + r.bloq;
    r.emDia = atrib ? Math.round((r.ok + r.termina + r.curso) * 100 / atrib) : null;
    r.horasMedia = n ? horas / n : 0;
    return r;
  }
  /* minutos de um item no mês em que entra: num percurso só o 1.º módulo (os outros abrem um a um, nos meses seguintes) */
  function minutosItem(it, cursos, percursos) {
    if (it.c) { var c = cursos.find(function (x) { return x.id === it.c; }); return c ? c.horas * 60 : 0; }
    var p = percursos.find(function (x) { return x.id === it.p; }); return p && p.cursos && p.cursos[0] ? p.cursos[0].horas * 60 : 0;
  }
  function minutosMes(lista, cursos, percursos) { return (lista || []).reduce(function (s, it) { return s + minutosItem(it, cursos, percursos); }, 0); }
  return {prazoDias: prazoDias, minTxt: minTxt, celula: celula, colunas: colunas, resumo: resumo, minutosItem: minutosItem, minutosMes: minutosMes, dPT: dPT};
})();
if (typeof module !== "undefined") module.exports = FSAUTO;
