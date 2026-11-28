/* mystationbox · Controlo e resultados → Fechar o mês (Fase 3 da auditoria de 28/11/2026, «siga» do dono). Só administrador.
 * Uma lista por estação com o que falta para o mês ficar fechado: Caixa, documentos do CBOS e da Repsol, banco, despesas, ENSE, ponto e livro.
 * Só lê; cada linha abre a página onde se resolve, já na estação certa. Regras em fecho_mes_regras.js. */
"use strict";
var FCM = {mes: null, nr: 0};
async function carregarFecho(M) {
  var box = $("#fcmCorpo"); if (!box) return;
  M = M || FCM.mes || addMes(hojeISO(0).slice(0, 7), -1); FCM.mes = M;
  var nr = ++FCM.nr, ini = M + "-01", fim = addMes(M, 1) + "-01", ult = addDia(fim, -1);
  var barra = "<div class='bar'><button class='btn' id='fcmAnt' aria-label='Mês anterior'>‹</button><input type='month' id='fcmMes' value='" + M + "'><button class='btn' id='fcmSeg' aria-label='Mês seguinte'>›</button></div>";
  box.innerHTML = barra + "<div class='mut'>A carregar…</div>"; ligar();
  function ligar() {
    $("#fcmAnt").onclick = function () { carregarFecho(addMes(FCM.mes, -1)); };
    $("#fcmSeg").onclick = function () { carregarFecho(addMes(FCM.mes, 1)); };
    $("#fcmMes").onchange = function () { if (this.value) carregarFecho(this.value); };
  }
  var ler = function (p) { return p.then(function (r) { if (r.error) throw r.error; return r.data; }).catch(function (e) { console.warn("Fechar o mês", e); return undefined; }); };
  var lista = function (p) { return ler(p).then(function (d) { return d === undefined ? null : d || []; }); };
  var existe = function (p) { return ler(p).then(function (d) { return d === undefined ? null : (d || []).length > 0; }); };
  var estado = function (p) { return ler(p).then(function (d) { return d === undefined ? undefined : d ? d.estado : null; }); };
  var dados = await Promise.all(ESTS.map(async function (e) {
    var id = e.id, R = await Promise.all([
      lista(sb.from("msb_turnos").select("dia,turno,selado_em").eq("estacao", id).gte("dia", ini).lt("dia", fim).not("vendas_c", "is", null)),
      lista(sb.from("msb_saidas").select("dia").eq("estacao", id).is("recebido", null).gte("dia", ini).lt("dia", fim)),
      existe(sb.from("msb_folha_fecho").select("mes").eq("estacao", id).eq("mes", M)),
      existe(sb.from("msb_vendas_mes").select("mes").eq("estacao", id).eq("mes", M)),
      existe(sb.from("msb_vendas_artigos").select("de").eq("estacao", id).lte("de", ini).gte("ate", ult).limit(1)),
      existe(sb.from("msb_tms").select("mes").eq("estacao", id).eq("mes", M).limit(1)),
      ler(sb.from("msb_extratos").select("dia").eq("estacao", id).order("dia", {ascending: false}).limit(1)),
      ler(sb.from("msb_extratos").select("id", {count: "exact", head: true}).eq("estacao", id).eq("tipo", "por_classificar").gte("dia", ini).lt("dia", fim).then(function (r) { return r.error ? r : {data: r.count || 0}; })),
      lista(sb.from("msb_despesas").select("estado").eq("estacao", id).eq("mes", M)),
      ler(sb.from("msb_ense").select("campo", {count: "exact", head: true}).eq("estacao", id).eq("mes", M).then(function (r) { return r.error ? r : {data: r.count || 0}; })),
      estado(sb.from("msb_ponto_fechos").select("estado").eq("estacao", id).eq("mes", M).maybeSingle()),
      estado(sb.from("msb_periodos").select("estado").eq("estacao", id).eq("mes", M).maybeSingle())
    ]);
    return {e: e, D: {turnos: R[0], saidas: R[1], folha: R[2], vendasMes: R[3], vendasArt: R[4], tms: R[5],
      extratoAte: R[6] === undefined ? undefined : R[6] && R[6][0] ? R[6][0].dia : null, porClassificar: R[7] || 0, despesas: R[8], ense: R[9] === undefined ? null : R[9], ponto: R[10], periodo: R[11]}};
  }));
  if (nr !== FCM.nr) return;
  var hoje = hojeISO(0), nomeMes = new Date(M + "-15").toLocaleDateString("pt-PT", {month: "long", year: "numeric"});
  var h = "<p class='rod'>O que falta para fechar " + esc(nomeMes) + " em cada estação. Carregar numa linha abre a página onde se resolve. Nada se fecha sozinho: o livro de movimentos fecha-se à mão, no fim.</p><div class='fcmGr'>" + dados.map(function (x) {
    var L = FECHO.lista(x.D, M, hoje), r = FECHO.resumo(L), i = window.MSB_NAV && MSB_NAV.estInfo ? MSB_NAV.estInfo(x.e.id) : {s: x.e.id, c: "#566878", n: x.e.short_name || x.e.name};
    return "<section class='pnEst fcmEst' style='--ec:" + i.c + "'><header><b>" + esc(i.s) + "</b>" + esc(i.n) + "<small>" + r.feitos + " de " + r.total + (r.fechado ? " · fechado" : "") + "</small></header>" +
      L.map(function (l) { return "<button class='fcmL' data-e='" + x.e.id + "' data-p='" + l.p + "'><span>" + esc(l.nome) + "</span><span class='tag t-" + l.tom + "'>" + (l.tom === "ok" ? "✔ " : l.tom === "at" ? "⚠ " : "") + esc(l.txt) + "</span></button>"; }).join("") + "</section>";
  }).join("") + "</div>";
  box.innerHTML = barra + h; ligar();
  $$("#fcmCorpo [data-p]").forEach(function (b) { b.onclick = function () {
    var e = b.dataset.e, pg = b.dataset.p;
    if (e && e !== EST) { var s = $("#selEst"); s.value = e; PAGINA = pg; s.onchange(); } else ir(pg);
  }; });
}
