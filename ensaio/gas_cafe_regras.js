/* mystationbox · Gás e café por turno: regras puras (dono, 14/12/2026). Testes em app/testes/gas_cafe.js.
 * Gás, por garrafa: esperado = início + reposições − vendidas no CBOS; diferença = contado no fim − esperado (a menos = negativo).
 * Café: doses do moinho = Σ (numerador do fim − do início) × doses por clique; doses vendidas = Σ quantidade × doses do artigo
 * (descafeinado e carioca = 0, não passam pelo moinho). A mais = moinho − vendidas; acima da margem é alarme.
 * Passagem de turno: do fim de um turno ao início do seguinte nada deve mudar (salvo reposições registadas entre os dois). */
"use strict";
var GCR = (function () {
  function inteiro(v, max) {
    var s = String(v == null ? "" : v).replace(/[\s.]/g, "");
    if (!/^\d+$/.test(s)) return null;
    var n = +s; return n <= max ? n : null;
  }
  /* Valores escritos no ecrã → números. Todos obrigatórios. */
  function validarContagem(cfg, gar, num) {
    var g = {}, n = {};
    for (var i = 0; i < cfg.garrafas.length; i++) {
      var x = cfg.garrafas[i], v = inteiro(gar[x.cod], 500);
      if (v == null) return {ok: false, erro: "Falta a contagem de " + x.nome + "."};
      g[x.cod] = v;
    }
    for (var j = 0; j < cfg.numeradores.length; j++) {
      var m = cfg.numeradores[j], w = inteiro(num[m.id], 999999999);
      if (w == null) return {ok: false, erro: "Falta o numerador «" + m.nome + "»."};
      n[m.id] = w;
    }
    return {ok: true, garrafas: g, numeradores: n};
  }
  function validarReposicao(cfg, gar) {
    var g = {}, tot = 0;
    for (var i = 0; i < cfg.garrafas.length; i++) {
      var x = cfg.garrafas[i], s = String(gar[x.cod] == null ? "" : gar[x.cod]).trim();
      if (s === "") continue;
      var v = inteiro(s, 500);
      if (v == null) return {ok: false, erro: "Quantidade inválida em " + x.nome + "."};
      if (v > 0) { g[x.cod] = v; tot += v; }
    }
    if (!tot) return {ok: false, erro: "Indique pelo menos uma garrafa entregue."};
    return {ok: true, garrafas: g, total: tot};
  }
  function somaRep(reps, de, ate) {   // reposições não anuladas com de < hora <= ate (de/ate em texto ISO; null = sem limite)
    var s = {};
    (reps || []).forEach(function (r) {
      if (r.anulada_em) return;
      var t = new Date(r.hora).getTime();
      if ((de && t <= new Date(de).getTime()) || (ate && t > new Date(ate).getTime())) return;
      Object.keys(r.garrafas || {}).forEach(function (c) { s[c] = (s[c] || 0) + r.garrafas[c]; });
    });
    return s;
  }
  function doses(cfg, linhas) {   // doses vendidas e unidades de gás por código, a partir das linhas do CBOS
    var d = 0, gas = {}, dz = cfg.doses || {}, cods = {};
    cfg.garrafas.forEach(function (g) { cods[g.cod] = 1; });
    (linhas || []).forEach(function (l) {
      var c = String(l[0]), q = +l[2] || 0;
      if (dz[c]) d += q * dz[c];
      if (cods[c]) gas[c] = (gas[c] || 0) + q;
    });
    return {doses: Math.round(d * 100) / 100, gas: gas};
  }
  function moinho(cfg, E, S) {
    return cfg.numeradores.reduce(function (t, m) { return t + ((S.numeradores[m.id] || 0) - (E.numeradores[m.id] || 0)) * (m.doses || 1); }, 0);
  }
  /* Um turno: contagens (sem as de teste), reposições e vendas do CBOS desse turno. pvp = {código: cêntimos}. */
  function turno(cfg, dia, t, cont, reps, venda, pvp) {
    var Es = cont.filter(function (c) { return c.dia === dia && c.turno === t && c.momento === "entrada" && !c.teste; }).sort(porHora);
    var Ss = cont.filter(function (c) { return c.dia === dia && c.turno === t && c.momento === "saida" && !c.teste; }).sort(porHora);
    var E = Es[0] || null, S = Ss[Ss.length - 1] || null;
    var R = {dia: dia, turno: t, E: E, S: S, quem: nomes(Es.concat(Ss)), gas: [], cafe: null, estado: "completo", rep: {}};
    if (!E || !S) { R.estado = !E && !S ? "sem_contagens" : !E ? "sem_entrada" : "sem_saida"; return R; }
    R.rep = somaRep(reps, E.criado_em, S.criado_em);
    if (!venda) { R.estado = "sem_vendas"; return R; }
    var V = doses(cfg, venda.linhas);
    R.final = !!venda.final;
    R.gas = cfg.garrafas.map(function (g) {
      var ini = E.garrafas[g.cod] || 0, rp = R.rep[g.cod] || 0, vd = Math.round((V.gas[g.cod] || 0) * 100) / 100, esp = ini + rp - vd, ct = S.garrafas[g.cod] || 0;
      var dif = Math.round((ct - esp) * 100) / 100;
      return {cod: g.cod, nome: g.nome, ini: ini, rep: rp, vend: vd, esp: esp, cont: ct, dif: dif, valor_c: pvp && pvp[g.cod] != null ? Math.round(dif * pvp[g.cod]) : null};
    });
    var mo = moinho(cfg, E, S), aMais = Math.round((mo - V.doses) * 100) / 100, mg = cfg.margem_doses == null ? 1 : cfg.margem_doses;
    R.cafe = {moinho: mo, vendido: V.doses, aMais: aMais, margem: mg, estado: aMais > mg ? "alarme" : aMais < -mg ? "verificar" : "ok"};
    return R;
  }
  /* Do fim de um turno (A) ao início do seguinte (B): diferenças de garrafas e de doses (reposições entre os dois contam). */
  function passagem(cfg, A, B, reps) {
    if (!A || !B) return null;
    var rp = somaRep(reps, A.criado_em, B.criado_em), gas = [];
    cfg.garrafas.forEach(function (g) {
      var d = (B.garrafas[g.cod] || 0) - ((A.garrafas[g.cod] || 0) + (rp[g.cod] || 0));
      if (d) gas.push({cod: g.cod, nome: g.nome, dif: d});
    });
    var dz = moinho(cfg, A, B);
    return {de: A, ate: B, gas: gas, doses: dz, ok: !gas.length && !dz};
  }
  /* Dias de/ate (inclusive, mais recente primeiro): turnos t1 e t2 e as passagens. */
  function quadro(cfg, dias, cont, reps, vendas, pvp) {
    var vmap = {}; (vendas || []).forEach(function (v) { vmap[v.dia + "|" + v.turno] = v; });
    var out = [];
    dias.slice().sort().forEach(function (d) {
      ["t1", "t2"].forEach(function (t) { out.push(turno(cfg, d, t, cont, reps, vmap[d + "|" + t], pvp)); });
    });
    for (var i = 1; i < out.length; i++) out[i].passagem = passagem(cfg, out[i - 1].S, out[i].E, reps);
    return out.reverse();
  }
  /* Por colaborador (quem contou a saída responde pelo turno): turnos, garrafas a menos, euros e doses a mais acima da margem. */
  function resumo(Q) {
    var r = {};
    Q.forEach(function (q) {
      if (q.estado !== "completo" || !q.S) return;
      var x = (r[q.S.nome] = r[q.S.nome] || {nome: q.S.nome, turnos: 0, garrafas: 0, valor_c: 0, doses: 0, alarmes: 0});
      x.turnos++;
      q.gas.forEach(function (g) { if (g.dif < 0) { x.garrafas += -g.dif; x.valor_c += -(g.valor_c || 0); } });
      if (q.cafe && q.cafe.estado === "alarme") { x.doses += q.cafe.aMais - q.cafe.margem; x.alarmes++; }
      else if (q.gas.some(function (g) { return g.dif < 0; })) x.alarmes++;
    });
    return Object.keys(r).map(function (k) { return r[k]; }).sort(function (a, b) { return b.valor_c - a.valor_c || b.doses - a.doses; });
  }
  function porHora(a, b) { return a.criado_em < b.criado_em ? -1 : a.criado_em > b.criado_em ? 1 : 0; }
  function nomes(L) { var s = []; L.forEach(function (c) { if (s.indexOf(c.nome) < 0) s.push(c.nome); }); return s; }
  /* Artigos de café do catálogo (categorias 510101 e 510102) com as doses da configuração (0 se não estiver lá). */
  function artigosCafe(catalogo, cfg) {
    var dz = cfg.doses || {}, vistos = {};
    return (catalogo || []).filter(function (a) { return /^51010[12]$/.test(String(a.categoria)) && !vistos[a.poscode] && (vistos[a.poscode] = 1); })
      .map(function (a) { return {cod: a.poscode, nome: a.nome, doses: dz[a.poscode] || 0}; })
      .sort(function (a, b) { return b.doses - a.doses || (a.nome < b.nome ? -1 : 1); });
  }
  return {inteiro: inteiro, validarContagem: validarContagem, validarReposicao: validarReposicao, somaRep: somaRep, doses: doses, turno: turno,
    passagem: passagem, quadro: quadro, resumo: resumo, artigosCafe: artigosCafe};
})();
if (typeof module !== "undefined") module.exports = GCR;
