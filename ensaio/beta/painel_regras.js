/* mystationbox · contas do Painel, sem ecrã: testes em node app/testes/painel.js.
 * Vendas por dia: vêm do campo `dias` dos pedidos PAINEL, {"2026-11-05": [total €, combustível €, litros]}, lidos no CBOS pelo OCTAN AI. */
"use strict";
(function (raiz) {
  function diasMes(m) { return new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(); }
  function ultimoDia(m) { return m + "-" + String(diasMes(m)).padStart(2, "0"); }
  /* Só os pedidos do mês desde o dia 1 (os que o Painel faz). Um pedido de outro período na pasta PAINEL (ex.: teste ao CBOS de 13/12/2026,
     só do dia 12) não pode passar pelo mês inteiro: fazia cair as vendas ~90 % no Painel. */
  function doMesInteiro(q, id, m) { return q.estacao === id && q.de === m + "-01" && q.estado === "feito"; }
  function doMes(P, id, m) {   // o pedido mais recente vem primeiro
    return (P || []).find(function (q) { return doMesInteiro(q, id, m) && q.dias && Object.keys(q.dias).length; }) || null;
  }
  /* Soma das lojas pedidas, em euros, um valor por dia do mês; null nos dias sem leitura. Sem todas as lojas não há série: nunca mostrar um total só com parte */
  function serie(P, m, ids) {
    var L = ids.map(function (id) { return doMes(P, id, m); }); if (!L.length || L.some(function (p) { return !p; })) return null;
    var v = [];
    for (var i = 1; i <= diasMes(m); i++) {
      var d = m + "-" + String(i).padStart(2, "0"), s = null;
      L.forEach(function (p) { if (p.dias[d]) s = (s || 0) + p.dias[d][0]; });
      v.push(s === null ? null : Math.round(s * 100) / 100);
    }
    return v;
  }
  /* Vendas por família, lidas no campo `familias`: {dia: {família: [quantidade, €]}}. Sem todas as lojas, nada. */
  function doMesFam(P, id, m) { return (P || []).find(function (q) { return doMesInteiro(q, id, m) && q.familias && Object.keys(q.familias).length; }) || null; }
  function totaisFam(P, m, ids) {
    var L = ids.map(function (id) { return doMesFam(P, id, m); }); if (!L.length || L.some(function (p) { return !p; })) return null;
    var r = {}; L.forEach(function (p) { Object.keys(p.familias).forEach(function (d) { Object.keys(p.familias[d]).forEach(function (f) { var v = p.familias[d][f]; r[f] = r[f] || [0, 0]; r[f][0] += v[0]; r[f][1] += v[1]; }); }); });
    Object.keys(r).forEach(function (f) { r[f] = [Math.round(r[f][0] * 100) / 100, Math.round(r[f][1] * 100) / 100]; });
    return r;
  }
  /* Um valor por dia: COMBUSTIVEIS em litros; TODAS, RESTO (tudo menos combustíveis) e cada família em €. null nos dias sem leitura. */
  function serieFam(P, m, ids, fam) {
    if (fam === "TODAS") return serie(P, m, ids);
    var L = ids.map(function (id) { return doMesFam(P, id, m); }); if (!L.length || L.some(function (p) { return !p; })) return null;
    var v = [];
    for (var i = 1; i <= diasMes(m); i++) {
      var d = m + "-" + String(i).padStart(2, "0"), s = null;
      L.forEach(function (p) { var F = p.familias[d]; if (!F) return; s = s || 0;
        Object.keys(F).forEach(function (f) { if (fam === "RESTO" ? f !== "COMBUSTIVEIS" : f === fam) s += fam === "COMBUSTIVEIS" ? F[f][0] : F[f][1]; }); });
      v.push(s === null ? null : Math.round(s * 100) / 100);
    }
    return v;
  }
  /* Leitura do mês sem combustíveis (dono, 09/12/2026): desde 07/12 o CBOS devolveu só a pasta TABACO. Uma leitura assim fica
     marcada «incompleto»: não entra nas contas (usa-se a anterior, completa) e não se volta a pedir o mesmo período. */
  function completa(q) { return !(q && q.estado === "feito" && Array.isArray(q.linhas) && q.linhas.length && !q.linhas.some(function (l) { return /^\d{1,2}$/.test(String(l[0])); })); }
  function marcar(P) { return (P || []).map(function (q) { return completa(q) ? q : Object.assign({}, q, {estado: "incompleto"}); }); }
  /* Ainda há leitura a caminho? Um pedido feito com `dias` vazio não conta: já foi lido */
  function aLer(P, m, ids) { return ids.some(function (id) { return (P || []).some(function (q) { return q.estacao === id && q.de.slice(0, 7) === m && (q.estado === "pendente" || q.estado === "a_ler"); }); }); }
  /* Falta pedir este período? Um pedido antigo, feito sem `dias`, volta a pedir-se; um erro também */
  function pedir(P, id, m, ate) { return !(P || []).some(function (q) { return q.estacao === id && q.de.slice(0, 7) === m && q.ate === ate && q.estado !== "erro" && (q.estado !== "feito" || (q.dias != null && q.familias != null)); }); }
  /* Topo redondo do eixo, dividido em 3 */
  function escala(max) {
    var b = Math.pow(10, Math.floor(Math.log10(Math.max(max, 3) / 3))), p = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(function (x) { return x * b * 3 >= max; });
    return p * b * 3;
  }
  /* Variação do valor por dia, em %. null se não há com que comparar */
  function ritmo(v, d, v0, d0) { return v == null || v0 == null || !d || !d0 || !v0 ? null : (v / d) / (v0 / d0) * 100 - 100; }
  /* Multibanco, Solred, Numerário, Crédito e Outros, somados das lojas (cêntimos) */
  function formas(FF) {
    var G = {MB: ["CARTAO BANCARIO", "BANCARIO OFFLINE"], SOL: ["SOLRED", "SOLRED OFFLINE"], NUM: ["NUMERARIO"], CRE: ["CREDITO"]}, r = {MB: 0, SOL: 0, NUM: 0, CRE: 0, OUT: 0};
    FF.forEach(function (F) { Object.keys(F || {}).forEach(function (k) { var g = Object.keys(G).find(function (x) { return G[x].indexOf(k) >= 0; }) || "OUT"; r[g] += F[k] || 0; }); });
    return r;
  }
  /* Preços ENSE de uma estação (07/11/2026): verde só quando a tabela mais recente já está na ENSE; tudo o resto é laranja e diz porquê */
  function hora(iso) { var d = new Date(iso), f = function (o) { return d.toLocaleString("pt-PT", Object.assign({timeZone: "Europe/Lisbon"}, o)); }; return f({day: "2-digit", month: "2-digit"}) + " às " + f({hour: "2-digit", minute: "2-digit", hour12: false}); }
  function ense(P, id) {
    var u = (P || []).filter(function (x) { return x.estacao === id; }).sort(function (a, b) { return a.dia < b.dia ? 1 : -1; })[0];
    if (!u) return {tom: "at", t: "Sem tabela", s: "Ainda não há tabela de preços desta estação."};
    var dia = u.dia.slice(8, 10) + "/" + u.dia.slice(5, 7);
    if (u.estado === "comunicado") return {tom: "ok", t: "Publicados", s: "Tabela em vigor a " + dia + (u.comunicado_em ? ", publicada na ENSE a " + hora(u.comunicado_em) : ", publicada na ENSE") + "."};
    if (u.ense_erro) return {tom: "at", t: "Erro ao publicar", s: "Tabela em vigor a " + dia + ". " + u.ense_erro};
    if (!u.aprovado_em) return {tom: "at", t: "Por aprovar", s: "Tabela em vigor a " + dia + ": falta a tua aprovação."};
    return {tom: "at", t: "Por publicar", s: "Tabela em vigor a " + dia + " aprovada a " + hora(u.aprovado_em) + ". O OCTAN AI grava-a na ENSE dentro de minutos (de dia; à noite às 00:30), com o PC ligado."};
  }
  /* Aviso do OCTAN AI «Novos preços em vigor a dd/mm/aaaa: falta a tua aprovação» que já foi aprovado: deixa de estar por decidir */
  function avisoAprovado(a, P) {
    var m = a && a.tipo === "ense" && /em vigor a (\d{2})\/(\d{2})\/(\d{4}): falta a tua aprovação/.exec(a.titulo || ""); if (!m) return false;
    var dia = m[3] + "-" + m[2] + "-" + m[1];
    return (P || []).some(function (x) { return x.estacao === a.estacao && x.dia === dia && (x.aprovado_em || x.estado === "comunicado"); });
  }
  /* Cópia de segurança diária: msb-copia-pc regista cada cópia em msb_copias (desde 15/11/2026; a primeira corre a 16/11 às 03:30).
   * Mais de 36 horas sem cópia = o PC esteve desligado ou a tarefa não correu. Sem registo nenhum, só avisa 36 horas depois do arranque. */
  var COPIA_ARRANQUE = Date.parse("2026-11-16T03:30:00Z"), COPIA_HORAS = 36;
  function copiaAtrasada(feito, agora) {
    var desde = feito ? Date.parse(feito) : COPIA_ARRANQUE, horas = Math.floor((agora - desde) / 3600000);
    if (agora - desde <= COPIA_HORAS * 3600000) return null;
    return {horas: feito ? horas : null};
  }
  /* Sinal de vida do OCTAN AI (dono, 20/11/2026): uma só linha, discreta, e só quando há problema. Por ordem de gravidade:
   * 1) sem sinal do PC há mais de 24 h (sinal = contacto com a msb-ense, anotado de hora a hora);
   * 2) a sessão do CBOS caiu (o OCTAN AI disse que não conseguiu entrar);
   * 3) a corrida das compras (01:00) não deixou aviso há mais de 26 h (a regra que já existia).
   * sinais null ou sem nenhum sinal anotado = ainda não se sabe (tabela por criar ou função por atualizar): sem aviso falso. */
  var OCTAN_SINAL_HORAS = 24, OCTAN_CORRIDA_HORAS = 26;
  function octan(sinais, compras, agora) {
    var t = (sinais || []).map(function (x) { return x.sinal_em ? Date.parse(x.sinal_em) : 0; }), ult = t.length ? Math.max.apply(null, t) : 0;
    if (!ult) return null;
    if (agora - ult > OCTAN_SINAL_HORAS * 3600000) return {tipo: "sinal", desde: new Date(ult).toISOString()};
    var c = (sinais || []).filter(function (x) { return x.cbos_ok === false; }).sort(function (a, b) { return a.cbos_desde < b.cbos_desde ? -1 : 1; })[0];
    if (c) return {tipo: "cbos", desde: c.cbos_desde, detalhe: c.cbos_detalhe || ""};
    if (compras && agora - Date.parse(compras) > OCTAN_CORRIDA_HORAS * 3600000) return {tipo: "compras", desde: compras};
    return null;
  }
  /* Pendências de outros módulos no «Por decidir» (auditoria de 28/11/2026, «siga» do dono): o Painel passa a mostrar também
     o que antes só estava no sino ou na página de cada módulo. Cada fonte é a lista já lida da base de dados (null = não se conseguiu ler:
     não se inventa nada). o = ordem (0 primeiro). Avarias críticas e urgentes uma a uma; o resto junta-se por estação. */
  var AV = typeof AVARIAS !== "undefined" ? AVARIAS : typeof require === "function" ? require("../avarias_regras.js") : null;
  function avariaNumero(a) { return AV ? AV.numeroTxt(a.estacao, a.numero, a.ano) : String(a.numero); }
  function pendencias(F, hoje, loja) {
    var L = [], conta = function (lista, filtro) { var n = {}; (lista || []).filter(filtro).forEach(function (x) { n[x.estacao] = (n[x.estacao] || 0) + 1; }); return n; };
    var junta = function (lista, filtro, o, um, varios, p, u) {
      var n = conta(lista, filtro); Object.keys(n).sort().forEach(function (e) { L.push({o: o, u: u || 0, t: n[e] + " " + (n[e] === 1 ? um : varios), s: loja(e), e: e, p: p, b: "Ver"}); });
    };
    (F.av || []).filter(function (a) { return a.estado !== "concluida" && (a.prioridade === "critica" || a.prioridade === "alta"); }).forEach(function (a) {
      L.push({o: a.prioridade === "critica" ? 0 : 1, t: "Avaria " + (a.prioridade === "critica" ? "crítica" : "urgente") + ": " + a.titulo, s: loja(a.estacao) + " · " + avariaNumero(a), e: a.estacao, p: "avg", b: "Ver", avaria: avariaNumero(a), d: a.criado_em || null});   // avaria: abre a ficha (29/11/2026)
    });
    junta(F.av, function (a) { return a.estado !== "concluida" && a.prioridade !== "critica" && a.prioridade !== "alta"; }, 3, "avaria aberta", "avarias abertas", "avg");
    junta(F.oc, function (x) { return x.estado === "justificada"; }, 1, "ocorrência do ponto por validar", "ocorrências do ponto por validar", "ptg", 1);
    junta(F.oc, function (x) { return x.estado === "aberta" && x.dia < hoje; }, 3, "ocorrência do ponto sem justificação", "ocorrências do ponto sem justificação", "ptg");
    junta(F.fat, function (x) { return x.estado === "com_diferencas"; }, 1, "fatura com diferenças", "faturas com diferenças", "fad", 1);
    junta(F.fat, function (x) { return x.estado === "por_ler" || x.estado === "por_confirmar"; }, 2, "fatura por conferir", "faturas por conferir", "fad");
    junta(F.dsp, function (x) { return x.estado === "por_confirmar"; }, 2, "despesa por confirmar", "despesas por confirmar", "dsp");
    junta(F.dsp, function (x) { return x.estado === "por_preencher"; }, 3, "despesa por preencher", "despesas por preencher", "dsp");
    junta(F.fl, function (x) { return x.estado === "enviada"; }, 2, "lista em falta por ver", "listas em falta por ver", "sug");
    junta(F.tag, function (x) { return x.estado === "por_validar"; }, 2, "ação de tabaqueira por validar", "ações de tabaqueiras por validar", "tag");   // 10/12/2026
    return L;
  }
  /* Zona «Hoje» do Painel (layout aprovado a 28/11/2026). Caixas: os dois turnos de cada dia pedido; null = turno sem registo.
     falta = diferença abaixo de −0,50 €, a mesma regra da Caixa (cls em index.html). dif vem de index.html (inclui clientes a dever). */
  var FALTA_C = -50;
  function caixaDias(tur, est, dias, dif) {
    return dias.map(function (d) {
      return {dia: d, turnos: ["t1", "t2"].map(function (t) {
        var r = (tur || []).find(function (x) { return x.estacao === est && x.dia === d && x.turno === t; }); if (!r) return null;
        var df = dif(r); return {turno: t, vendas_c: r.vendas_c, dif_c: df, selado: !!r.selado_em, falta: df != null && df < FALTA_C};
      })};
    });
  }
  /* Equipa do dia: quem está no horário com um turno com horas (folgas, férias e baixas ficam fora) e o que o Ponto Digital diz.
     Só contam picagens aceites e não anuladas. «Ainda não picou» só 10 minutos depois da hora de entrar. agora = minutos desde a meia-noite;
     hh = função que dá «HH:MM» (hora de Portugal) de uma hora gravada. */
  var TOLERANCIA_MIN = 10;
  function equipaDia(dias, horas, regs, colabs, est, agora, hh) {
    var hm = function (t) { return String(t).slice(0, 5); }, min = function (t) { return +t.slice(0, 2) * 60 + +t.slice(3, 5); };
    var nome = function (id) { var c = (colabs || []).find(function (x) { return x.id === id; }); return c ? c.curto || c.nome : "Colaborador " + id; };
    var pic = function (id) { return (regs || []).filter(function (r) { return r.estacao === est && r.colaborador_id === id && r.estado === "aceite" && !r.anulado_por; }).sort(function (a, b) { return a.hora < b.hora ? -1 : 1; }); };
    var vistos = {}, L = [];
    (dias || []).filter(function (d) { return d.estacao === est; }).forEach(function (d) {
      var P = (horas || []).filter(function (h) { return h.estacao === est && h.codigo === d.codigo; }).sort(function (a, b) { return a.parte - b.parte; }); if (!P.length) return;
      vistos[d.colaborador_id] = 1;
      var R = pic(d.colaborador_id), u = R[R.length - 1], ini = hm(P[0].inicio), x;
      if (u) x = u.tipo === "saida" ? {tom: "ok", txt: "Saiu às " + hh(u.hora)} : {tom: "ok", txt: "Entrou às " + hh(u.hora)};
      else x = agora >= min(ini) + TOLERANCIA_MIN ? {tom: "at", txt: "Ainda não picou"} : {tom: "", txt: "Entra às " + ini};
      L.push({k: min(ini), nome: nome(d.colaborador_id), turno: d.codigo, horas: P.map(function (h) { return hm(h.inicio) + "–" + hm(h.fim); }).join(" · "), tom: x.tom, txt: x.txt});
    });
    L.sort(function (a, b) { return a.k - b.k; });
    var fora = {}; (regs || []).forEach(function (r) { if (r.estacao === est && r.colaborador_id && !vistos[r.colaborador_id] && !fora[r.colaborador_id] && pic(r.colaborador_id).length) fora[r.colaborador_id] = pic(r.colaborador_id)[0]; });
    Object.keys(fora).forEach(function (id) { L.push({k: 9999, nome: nome(+id), turno: "", horas: "", tom: "az", txt: "Picou sem estar no horário · " + (fora[id].tipo === "saida" ? "saída" : "entrada") + " às " + hh(fora[id].hora)}); });
    return L.map(function (x) { return {nome: x.nome, turno: x.turno, horas: x.horas, tom: x.tom, txt: x.txt}; });
  }
  /* Sino e Painel com lógica (dono, 29/11/2026, «publica»). Três tipos: tarefa (resolve-se na página dela e só aí sai),
     aviso (o OCTAN AI informa; sai quando se lê) e técnico (erros da app, sinal do PC: não contam). O sino conta as NOVIDADES:
     tarefas e avisos cuja chave ainda não foi vista ao abrir o sino; o número do Painel conta as tarefas por resolver (vermelho só
     se houver urgentes). Adiar: a tarefa sai das contas até ao dia escolhido (não se apaga). vistos = [chaves]; adiadas = {chave: "AAAA-MM-DD"}. */
  function tipoPend(x) { return x.tec ? "tecnico" : x.arq ? "aviso" : "tarefa"; }
  function urgente(x) { return !!x.u || x.o < 1; }
  function chavePend(x) { return [x.p || "", x.e || "", x.t || ""].join("|"); }
  function adiada(x, adiadas, hoje) { var d = (adiadas || {})[chavePend(x)]; return !!d && d > hoje; }
  /* Eliminar do Painel (dono, 14/12/2026): o aviso sai do Painel e do sino em todos os aparelhos (msb_pend_eliminadas), sem mexer
     nos dados. A chave tem o texto («13 despesas…»), por isso uma tarefa nova do mesmo tipo muda a chave e volta a aparecer. eliminadas = {chave: 1}. */
  function eliminada(x, eliminadas) { return !!(eliminadas && eliminadas[chavePend(x)]); }
  function contarPend(L, vistos, adiadas, hoje, eliminadas) {
    var V = {}; (vistos || []).forEach(function (k) { V[k] = 1; });
    var c = {sino: 0, painel: 0, urgentes: 0, adiadas: 0, eliminadas: 0};
    (L || []).forEach(function (x) {
      var t = tipoPend(x);
      if (t === "tecnico") return;
      if (eliminada(x, eliminadas)) { c.eliminadas++; return; }
      if (adiada(x, adiadas, hoje)) { c.adiadas++; return; }
      if (!V[chavePend(x)]) c.sino++;
      if (t === "tarefa") { c.painel++; if (urgente(x)) c.urgentes++; }
    });
    return c;
  }
  function idade(iso, agora) {
    if (!iso) return "";
    var dia = function (t) { return new Date(t).toLocaleDateString("sv-SE", {timeZone: "Europe/Lisbon"}); };
    var n = Math.round((Date.parse(dia(agora)) - Date.parse(dia(Date.parse(iso)))) / 864e5);
    return n <= 0 ? "hoje" : n === 1 ? "ontem" : "há " + n + " dias";
  }
  var PN = {tipoPend: tipoPend, urgente: urgente, chavePend: chavePend, adiada: adiada, eliminada: eliminada, contarPend: contarPend, idade: idade, caixaDias: caixaDias, equipaDia: equipaDia, pendencias: pendencias, avariaNumero: avariaNumero, octan: octan, copiaAtrasada: copiaAtrasada, ense: ense, avisoAprovado: avisoAprovado, totaisFam: totaisFam, serieFam: serieFam, diasMes: diasMes, ultimoDia: ultimoDia, serie: serie, aLer: aLer, pedir: pedir, completa: completa, marcar: marcar, escala: escala, ritmo: ritmo, formas: formas};
  if (typeof module !== "undefined" && module.exports) module.exports = PN; else raiz.PN = PN;
})(this);
