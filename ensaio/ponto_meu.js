/* mystationbox · Ponto → «O meu ponto» (fase D do Ponto Digital, 29/11/2026, «segue» do dono).
 * O colaborador vê o seu mês na estação aberta: dia a dia (turno, entradas, saídas, horas, estado), horas trabalhadas,
 * tempo a mais (calculado; só conta depois de aprovado pela administração), atrasos, faltas e as suas ocorrências com a decisão.
 * Só lê o que já pode ler (as suas picagens e ocorrências, o horário e as horas dos turnos da estação). Não muda nada.
 * Aparece por baixo dos registos de hoje, no ecrã do Ponto (ponto.js); as contas são as do Painel do Ponto (ponto_painel_regras.js). */
"use strict";
var PTM = {mes: null, cid: null};

function ptmMesTxt(m) { var p = m.split("-"); return ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][+p[1] - 1] + " de " + p[0]; }
function ptmMover(m, n) { var p = m.split("-"), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return d.toISOString().slice(0, 7); }

async function ptoMeuMes(cid) {
  var box = $("#ptoMeu"); if (!box) return;
  var hoje = ptoHoje(), est = EST;
  if (PTM.cid !== cid || !PTM.mes) { PTM.cid = cid; PTM.mes = hoje.slice(0, 7); }
  var mes = PTM.mes, de = mes + "-01", dias = PONTO_PAINEL.diasAte(mes, hoje), ate = dias.length ? dias[dias.length - 1] : de;
  box.innerHTML = "<div class='card p14 mut'>A carregar o seu mês…</div>";
  try {
    var q = await Promise.all([
      sb.from("msb_horario_dias").select("dia,codigo").eq("estacao", est).eq("colaborador_id", cid).gte("dia", de).lte("dia", ate),
      sb.from("msb_ponto_horas").select("codigo,parte,inicio,fim").eq("estacao", est),
      sb.from("msb_ponto_locais").select("*").eq("estacao", est).maybeSingle(),
      sb.from("msb_ponto_registos").select("id,dia,tipo,hora,estado,anulado_por,origem").eq("user_id", EU.id).eq("estacao", est).eq("teste", false).gte("dia", de).lte("dia", ate).order("hora").order("id"),
      sb.from("msb_ponto_ocorrencias").select("*").eq("user_id", EU.id).eq("estacao", est).gte("dia", de).lte("dia", ate).order("dia", {ascending: false}),
      sb.from("msb_ponto_registos").select("dia").eq("user_id", EU.id).eq("estacao", est).eq("teste", false).eq("estado", "aceite").order("dia").limit(1)
    ]);
    var inicio = (q[5].data && q[5].data[0] && q[5].data[0].dia) || null;   // antes da 1.ª picagem a sério não há faltas a contar (como na Gestão de Picagens)
    q.slice(0, 4).forEach(function (r) { if (r.error) throw r.error; });
    if (est !== EST || mes !== PTM.mes) return;   // mudou entretanto
    var hor = {}, horas = {}, porDia = {}, oc = q[4].error ? [] : (q[4].data || []), ocDia = {}, cfg = q[2].data || {}, agora = ptoMin(new Date().toISOString());
    (q[0].data || []).forEach(function (h) { hor[h.dia] = h.codigo; });
    (q[1].data || []).forEach(function (h) { (horas[h.codigo] = horas[h.codigo] || []).push({inicio: ptgMinHora(h.inicio), fim: ptgMinHora(h.fim)}); });
    (q[3].data || []).forEach(function (r) { (porDia[r.dia] = porDia[r.dia] || []).push(r); });
    oc.forEach(function (o) { (ocDia[o.dia] = ocDia[o.dia] || []).push(o); });
    var L = [];
    dias.forEach(function (dia) {
      if (!inicio || dia < inicio) return;
      var cod = hor[dia] || "", partes = horas[cod] || [], R0 = porDia[dia] || [];
      var R = PONTO.dia(R0.map(function (r) { return {id: r.id, tipo: r.tipo, min: ptoMin(r.hora), estado: r.estado, anulado_por: r.anulado_por}; }), partes, cfg, dia === hoje ? agora : null);
      var st = PONTO.estadoDia(R, {corrigido: R0.some(function (r) { return r.origem && r.origem !== "gps"; }), recusadas: R0.filter(function (r) { return r.estado === "rejeitada"; }).length});
      if (!st) return;
      var od = ocDia[dia] || [];
      L.push({cid: cid, nome: "", est: est, dia: dia, cod: cod, R: R, st: st, porDecidir: od.filter(function (o) { return o.estado === "aberta" || o.estado === "justificada"; }).length});
    });
    ptmDesenhar(L.reverse(), oc, mes, hoje);
  } catch (e) { box.innerHTML = "<div class='card msgErr p12'>✖ " + esc(falhouPto(e)) + "</div>"; }
}

function ptmDesenhar(L, oc, mes, hoje) {
  var box = $("#ptoMeu"), E = PONTO.ESTADOS, T = PONTO_PAINEL.mes(L).total, hh = function (m) { return m ? PONTO.duracao(m) : "0 min"; };
  var tile = function (rot, v, nota) { return "<div class='ptm-t'><span>" + rot + "</span><b>" + v + "</b>" + (nota ? "<small>" + nota + "</small>" : "") + "</div>"; };
  var h = "<div class='card p14'><div class='ptm-cab'><h3 class='m0'>O meu ponto</h3><div class='bar'><button class='btn' id='ptmAnt' aria-label='Mês anterior'>‹</button><b class='ptm-mes'>" + ptmMesTxt(mes) + "</b>" +
    "<button class='btn' id='ptmSeg' aria-label='Mês seguinte'" + (mes >= hoje.slice(0, 7) ? " disabled" : "") + ">›</button></div></div>" +
    "<p class='mut nota'>" + esc(ptoNomeEst(EST)) + (mes === hoje.slice(0, 7) ? " · até hoje" : "") + ". Os números são calculados pelas suas picagens; quem fecha o mês é a administração.</p>" +
    "<div class='ptm-tiles'>" + tile("Horas trabalhadas", hh(T.trabalhado), T.dias + (T.dias === 1 ? " dia" : " dias")) +
    tile("Tempo a mais", hh(T.extra), "só conta depois de aprovado") + tile("Atrasos", T.atrasos ? T.atrasos + " (" + T.atrasoMin + " min)" : "0") +
    tile("Faltas", T.faltas) + tile("À espera", T.porValidar + T.ocorrencias, "dias por validar e ocorrências") + "</div></div>";
  h += oc.length ? "<div class='card p14'><h3 class='mb8'>Avisos e decisões</h3>" + oc.map(function (o) {
    var e = PTO_OC_EST[o.estado] || ["ℹ️ " + o.estado, "var(--fg)", "var(--soft)"], d = o.dia.split("-");
    return "<div class='ptm-oc'><div><b>" + (o.tipo === "sem_entrada" ? "Sem entrada" : "Sem saída") + " · " + d[2] + "/" + d[1] + "</b>" + (o.turno_codigo ? " <span class='mut'>turno " + esc(o.turno_codigo) + "</span>" : "") + "</div>" +
      "<span class='ptm-et' style='color:" + e[1] + ";background:" + e[2] + "'>" + e[0] + "</span>" +
      (o.justificacao ? "<div class='mut f13'>O seu motivo: «" + esc(o.justificacao) + "»</div>" : "") + (o.decisao_nota ? "<div class='mut f13'>Administração: «" + esc(o.decisao_nota) + "»</div>" : "") + "</div>";
  }).join("") + "</div>" : "";
  h += "<div class='card p14'><h3 class='mb8'>Dia a dia</h3>" + (L.length ? "<ul class='ptm-dias'>" + L.map(function (x) {
    var e = E[x.st], P = x.R.pares;
    return "<li><div class='ptm-d'><b>" + ptgSemana(x.dia) + " " + ptgDataPT(x.dia) + "</b><span class='mut'>" + esc(x.cod || "sem turno") + "</span></div>" +
      "<div class='ptm-h'>" + (P.length ? P.map(function (p) { return PONTO.hm(p.e) + " – " + (p.s == null ? "…" : PONTO.hm(p.s)); }).join(" · ") : "<span class='mut'>sem picagens</span>") + "</div>" +
      "<div class='ptm-r'><span>" + (x.R.trabalhado ? PONTO.duracao(x.R.trabalhado) : "—") + "</span><span class='ptg-st ptg-" + x.st + "'>" + e.ic + " " + e.txt + (x.R.atraso ? " +" + x.R.atraso + " min" : "") + "</span></div></li>";
  }).join("") + "</ul>" : "<p class='mut nota'>Sem turnos nem picagens neste mês.</p>") + "</div>";
  box.innerHTML = h;
  $("#ptmAnt").onclick = function () { PTM.mes = ptmMover(PTM.mes, -1); ptoMeuMes(PTM.cid); };
  $("#ptmSeg").onclick = function () { PTM.mes = ptmMover(PTM.mes, 1); ptoMeuMes(PTM.cid); };
}
