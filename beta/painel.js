/* mystationbox beta · Etapa 3: Painel de Gestão do administrador (desenho aprovado a 06/11/2026): loja e mês, cartões, vendas por dia, Por decidir, combustível e loja, como recebeste, Por fechar.
 * Cada linha abre a página onde a coisa se resolve, já na loja certa. Abre no mês em curso até ontem, lido no CBOS pelo OCTAN AI
 * (pedido automático, pasta PAINEL, um por dia e por loja); ‹ › mudam para meses inteiros: Folha de fecho do CBOS ou, se não houver, leitura pedida ao OCTAN AI. */
"use strict";
(function () {
  var IND = [   // indicadores que se podem escolher e ordenar: id, nome, de início?, valor por loja a partir de D (número ou null), formato
    ["vend", "Vendas com IVA", 1, function (D) { return D.c ? D.c.total : D.f ? D.f.dados.totais.formas : null; }, "eur"],
    ["lit", "Litros vendidos", 1, function (D) { return D.c ? D.c.litros : D.f && D.f.dados.totais.comb ? D.f.dados.totais.comb[1] / 100 : null; }, "lit"],
    ["comb", "Combustível com IVA", 1, function (D) { return D.c ? D.c.comb : D.f && D.f.dados.totais.comb ? D.f.dados.totais.comb[5] : null; }, "eur"],
    ["loja", "Loja com IVA", 1, function (D) { return D.c ? D.c.total - D.c.comb : D.f && D.f.dados.totais.loja ? D.f.dados.totais.loja[5] : null; }, "eur"],
    ["mb", "Multibanco", 0, function (D) { return forma(D, ["CARTAO BANCARIO", "BANCARIO OFFLINE"]); }, "eur"],
    ["sol", "Solred", 0, function (D) { return forma(D, ["SOLRED", "SOLRED OFFLINE"]); }, "eur"],
    ["num", "Numerário", 0, function (D) { return forma(D, ["NUMERARIO"]); }, "eur"],
    ["tur", "Mês em curso · vendas", 0, function (D) { return D.mes.length ? D.mes.reduce(function (s, r) { return s + r.vendas_c; }, 0) : null; }, "eur"],
    ["dif", "Mês em curso · diferença de caixa", 1, function (D) { return D.mes.length ? D.mes.reduce(function (s, r) { return s + (dif(r) || 0); }, 0) : null; }, "dif"],
    ["ont", "Ontem · vendas", 0, function (D) { var v = D.mes.concat(D.ant).filter(function (r) { return r.dia === hojeISO(-1); }); return v.length ? v.reduce(function (s, r) { return s + r.vendas_c; }, 0) : null; }, "eur"]
  ];
  var RITMO = {vend: 1, lit: 1, comb: 1, loja: 1};   // somam dia a dia: dá para comparar o valor por dia com o mês anterior
  function num(n, c) { return FORMATOS.numero(n, c); }
  function eur(c) { return num(c / 100, 2) + " €"; }
  function eur0(c) { return num(Math.round(c / 100), 0) + " €"; }
  function formato(n, t) { return t === "eur" ? eur(n) : t === "lit" ? num(Math.round(n), 0) + " L" : sinal(Math.round(n)) + " €"; }
  function forma(D, ks) { if (!D.f || !D.f.dados.formas) return null; var F = D.f.dados.formas; return ks.reduce(function (s, k) { return s + (F[k] || 0); }, 0); }
  function Maius(t) { return t.replace(/^./, function (l) { return l.toUpperCase(); }); }
  function nomeMes(m) { return new Date(m + "-15").toLocaleDateString("pt-PT", {month: "long"}); }
  function nomeLoja(e) { return e.short_name || e.name; }
  function ler(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function gravar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* vale só nesta sessão */ } }
  function indAtivos() {
    var s = ler("msb_ind"), base = IND.filter(function (x) { return x[2]; }).map(function (x) { return x[0]; });
    /* auditoria de 28/11/2026 (sim do dono): a diferença de caixa passa a vir ligada. Quem já tinha escolhido os indicadores
       recebe-a uma vez, em segundo lugar; se depois a desligar, fica desligada (msb_ind_dif marca que já foi acrescentada). */
    if (s && s.length && s.indexOf("dif") < 0 && !ler("msb_ind_dif")) { s.splice(Math.min(1, s.length), 0, "dif"); gravar("msb_ind", s); }
    if (!ler("msb_ind_dif")) gravar("msb_ind_dif", 1);
    return s && s.length ? s.filter(function (k) { return IND.some(function (x) { return x[0] === k; }); }) : base;
  }
  function tag(t, tom) { return "<span class='tag t-" + tom + "'>" + esc(t) + "</span>"; }

  async function ler2(p) { var r = await p; if (r.error) throw r.error; return r.data || []; }
  async function dados() {
    var hoje = hojeISO(0), mes = hoje.slice(0, 7), ant = addMes(mes, -1), f = [], guarda = function (nome, p) { return ler2(p).catch(function (e) { f.push(nome); console.warn(nome, e); return null; }); };
    var R = await Promise.all([
      guarda("turnos", sb.from("msb_turnos").select("estacao,dia,turno,vendas_c,mb_c,solred_c,pres_c,num_c,forn_c,chq_c,cred_c,dever_c,pagou_c,selado_em").gte("dia", ant + "-01").not("vendas_c", "is", null)),
      guarda("folha de fecho", sb.from("msb_folha_fecho").select("estacao,mes,dados").order("mes", {ascending: false}).limit(8)),
      guarda("saídas", sb.from("msb_saidas").select("estacao,valor_c").is("recebido", null)),
      guarda("encomendas", sb.from("orders").select("id,company_id,lines,created_at").eq("status", "pendente")),
      guarda("preços", sb.from("msb_precos").select("estacao,dia,estado,aprovado_em,ense_erro,comunicado_em").order("dia", {ascending: false}).limit(12)),
      guarda("TMS", sb.from("msb_tms").select("estacao").eq("mes", ant)),
      guarda("relatórios", sb.from("msb_vendas_mes").select("estacao").eq("mes", ant)),
      guarda("vendas por artigo", sb.from("msb_vendas_artigos").select("estacao,de,ate").lte("de", ant + "-01").gte("ate", ant + "-28")),
      guarda("pedidos", sb.from("msb_pedidos").select("id,estacao,estado,de,ate,visto_em,pasta").eq("estado", "feito").is("visto_em", null).neq("pasta", "PAINEL")),
      guarda("documentos", sb.from("msb_docs").select("estacao,emissao").order("emissao", {ascending: false}).limit(40)),
      guarda("avisos", avisosRecentes(60).then(function (x) { return {data: x}; })),
      guarda("mês em curso", pedidosMes(mes)),
      guarda("mês anterior", pedidosMes(ant)),
      guarda("erros da app", errosPorVer(7).then(function (x) { return {data: x}; })),
      guarda("cópias", sb.from("msb_copias").select("feito").order("feito", {ascending: false}).limit(1)),
      guarda("dívidas", (window.dividasEmAtraso ? dividasEmAtraso() : Promise.resolve([])).then(function (x) { return {data: x}; })),
      // Sinal de vida do OCTAN AI (20/11/2026). Sem a tabela ainda criada fica null, sem aviso de leitura falhada.
      ler2(sb.from("msb_octan_sinal").select("estacao,sinal_em,cbos_ok,cbos_desde,cbos_detalhe")).catch(function () { return null; }),
      ler2(sb.from("msb_avisos").select("criado").eq("tipo", "compras").order("criado", {ascending: false}).limit(1)).catch(function () { return null; }),
      // pendências de outros módulos (auditoria de 28/11/2026): o que antes só estava no sino ou na página de cada módulo
      guarda("avarias", sb.from("msb_avarias").select("estacao,numero,ano,titulo,prioridade,estado").neq("estado", "concluida")),
      guarda("ocorrências do ponto", sb.from("msb_ponto_ocorrencias").select("estacao,estado,dia").in("estado", ["aberta", "justificada"])),
      guarda("listas em falta", sb.from("msb_faltas_listas").select("estacao,estado").eq("estado", "enviada")),
      guarda("despesas", sb.from("msb_despesas").select("estacao,estado").in("estado", ["por_confirmar", "por_preencher"])),
      guarda("faturas", sb.from("msb_faturas_fornecedor").select("estacao,estado").in("estado", ["por_ler", "por_confirmar", "com_diferencas"])),
      // equipa de hoje (horário + Ponto Digital)
      guarda("horário de hoje", sb.from("msb_horario_dias").select("estacao,colaborador_id,codigo").eq("dia", hoje)),
      guarda("horas dos turnos", sb.from("msb_ponto_horas").select("estacao,codigo,parte,inicio,fim")),
      guarda("picagens de hoje", sb.from("msb_ponto_registos").select("estacao,colaborador_id,tipo,hora,estado,anulado_por").eq("dia", hoje).eq("teste", false)),
      guarda("colaboradores", sb.from("msb_colaboradores").select("id,nome,curto")),
      // Agenda das tabaqueiras (10/12/2026): por validar (pendência) e a de hoje (zona Hoje)
      guarda("agenda das tabaqueiras", sb.from("msb_tab_agenda").select("estacao,dia,marca,promotor,estado").gte("dia", hoje).neq("estado", "recusada")),
      // avisos eliminados do Painel (14/12/2026); sem leitura fica o que já se sabia, sem aviso de falha
      ler2(lerTudo(function () { return sb.from("msb_pend_eliminadas").select("id,estacao,chave").is("reposto_em", null); }, ["id"])).catch(function (e) { console.warn("eliminadas", e); return null; })
    ]);
    if (R[28]) { ELIM = {}; R[28].forEach(function (r) { ELIM[r.chave] = r.id; }); }
    return {cur: PN.marcar((R[11] || []).concat(R[12] || [])), hoje: hoje, mes: mes, ant: ant, tur: R[0], fol: R[1], sai: R[2], enc: R[3], pre: R[4], tms: R[5], vm: R[6], va: R[7], ped: R[8], doc: R[9], avi: R[10], err: R[13], cop: R[14], div: R[15], sin: R[16], cmp: R[17],
      pend: {av: R[18], oc: R[19], fl: R[20], dsp: R[21], fat: R[22], tag: R[27]}, tag: R[27], eq: {dias: R[23], horas: R[24], regs: R[25], colabs: R[26]}, falhas: f};
  }

  function pedidosMes(m) { return sb.from("msb_pedidos").select("id,estacao,estado,de,ate,linhas,dias,familias").eq("pasta", "PAINEL").gte("de", m + "-01").lt("de", addMes(m, 1) + "-01").order("id", {ascending: false}).limit(40); }
  /* Mês em curso: uma leitura por dia e por loja, até ontem; no dia 1 ainda não há nada. Mês fechado: uma leitura do mês inteiro. Traz também as vendas por dia. */
  async function pedir(X, m) {
    var ontem = hojeISO(-1), ate = m === X.mes ? ontem : PN.ultimoDia(m); if (!ADMIN || !X.cur || ate.slice(0, 7) !== m) return;
    var falta = ESTS.filter(function (e) { return PN.pedir(X.cur, e.id, m, ate); }); if (!falta.length) return;
    var L = falta.map(function (e) { return {estacao: e.id, de: m + "-01", ate: ate, pasta: "PAINEL", artigo: "", pedido_por: "Painel", visto_em: new Date().toISOString()}; });
    var r = await sb.from("msb_pedidos").insert(L); if (r.error) throw r.error;
    X.cur = L.map(function (q) { return Object.assign({estado: "pendente"}, q); }).concat(X.cur);
  }
  function mesCurso(X, id, M) {   // códigos de 1 ou 2 algarismos = combustíveis, como na família do CBOS
    var p = (X.cur || []).find(function (q) { return q.estacao === id && q.de === M + "-01" && q.estado === "feito" && q.linhas; }); if (!p) return null;
    var c = {ate: p.ate, total: 0, comb: 0, litros: 0};
    p.linhas.forEach(function (l) { var v = Math.round(l[3] * 100); c.total += v; if (/^\d{1,2}$/.test(l[0])) { c.comb += v; c.litros += l[2]; } });
    return c;
  }
  var MES_V = null, NR_V = 0, LOJA_V = "todas";   // mês e loja escolhidos; null = mês em curso
  function idsVer() { return LOJA_V === "todas" ? ESTS.map(function (e) { return e.id; }) : [LOJA_V]; }
  function lojasVer() { return ESTS.filter(function (e) { return LOJA_V === "todas" || e.id === LOJA_V; }); }
  async function lerMes(X, m) {
    var a = await sb.from("msb_folha_fecho").select("estacao,mes,dados").eq("mes", m), b = await pedidosMes(m);
    if (a.error || b.error) throw a.error || b.error;
    X.fol = (X.fol || []).filter(function (x) { return x.mes !== m; }).concat(a.data || []);
    X.cur = PN.marcar(b.data || []).concat((X.cur || []).filter(function (x) { return x.de.slice(0, 7) !== m; }));
  }
  /* Enquanto o OCTAN AI lê, volta a ver de 30 em 30 segundos, no máximo 4 minutos */
  async function aguardar(X, nr) {
    var M = MES_V || X.mes, A = addMes(M, -1), ids = ESTS.map(function (e) { return e.id; });
    for (var i = 0; i < 8 && (PN.aLer(X.cur, M, ids) || PN.aLer(X.cur, A, ids)); i++) {
      await new Promise(function (ok) { setTimeout(ok, 30000); });
      if (nr !== NR_V || PAGINA !== "ini") return;
      await lerMes(X, M); await lerMes(X, A); desenhar(X);
    }
  }
  async function verMes(X, m) {
    var nr = ++NR_V; MES_V = m === X.mes ? null : m;
    try {
      await lerMes(X, m); await lerMes(X, addMes(m, -1));
      await pedir(X, m); await pedir(X, addMes(m, -1));
      if (nr !== NR_V || PAGINA !== "ini") return;
      desenhar(X); await aguardar(X, nr);
    } catch (e) { msbAviso("Erro: " + falhou(e)); }
  }
  function porDecidir(X) {
    var L = [], loja = function (id) { var e = ESTS.find(function (x) { return x.id === id; }); return e ? nomeLoja(e) : id; };
    (X.avi || []).filter(function (a) { return !a.lido_em && (a.nivel === "erro" || a.nivel === "atencao") && !PN.avisoAprovado(a, X.pre); }).forEach(function (a) {
      var ense = a.tipo === "ense" && /preç|ENSE/i.test(a.titulo || "");   // ENSE é o único crítico: só sai depois de tratado
      L.push({o: a.nivel === "erro" ? 0 : 2, t: a.titulo, s: loja(a.estacao) + " · OCTAN AI", e: a.estacao, p: "avi", b: "Ver", arq: ense ? "" : "a" + a.id, d: a.criado || null});
    });
    if (X.err && X.err.length) L.push({o: 4, tec: 1, t: X.err.length === 1 ? "1 erro da app por ver" : X.err.length + " erros da app por ver", s: "Técnico · telemóveis e computadores · últimos 7 dias", p: "avi", b: "Ver"});
    (X.div || []).forEach(function (d) { L.push({o: 1, t: d.n === 1 ? "Prestação em atraso: " + d.devedor : d.n + " prestações em atraso: " + d.devedor, s: loja(d.estacao) + " · " + fmt(d.valor_c) + " € · Acordos de dívida", e: d.estacao, p: "div", b: "Ver"}); });
    var cop = X.cop && PN.copiaAtrasada(X.cop.length ? X.cop[0].feito : null, Date.now());   // X.cop null = não se conseguiu ler: sem aviso falso
    if (cop) L.push({o: 4, tec: 1, t: cop.horas ? "Cópia de segurança com " + cop.horas + " horas" : "Nenhuma cópia de segurança registada", s: "Confirma se o PC do escritório esteve ligado esta noite", p: "avi", b: "Ver"});
    var oc = X.sin ? PN.octan(X.sin, X.cmp && X.cmp[0] && X.cmp[0].criado, Date.now()) : null, par = !X.sin && X.avi && aviParado(X.avi);
    if (oc && oc.tipo === "sinal") L.push({o: 4, tec: 1, t: "OCTAN AI sem sinal desde " + aviDataHora(oc.desde), s: "Confirma se o PC do escritório está ligado (ENSE às 00:30, compras à 01:00)", p: "avi", b: "Ver"});
    else if (oc && oc.tipo === "cbos") L.push({o: 4, tec: 1, t: "Sessão do CBOS em baixo desde " + aviDataHora(oc.desde), s: "No PC, entra outra vez com o atalho compras ENTRAR_CBOS", p: "avi", b: "Ver"});
    else if (oc && oc.tipo === "compras") L.push({o: 4, tec: 1, t: "As compras do OCTAN AI não correm desde " + aviDataHora(oc.desde), s: "Confirma se o PC está ligado à 01:00", p: "avi", b: "Ver"});
    else if (par) L.push({o: 4, tec: 1, t: "O OCTAN AI não corre desde " + aviDataHora(par.criado), s: "Confirma se o PC está ligado", p: "avi", b: "Ver"});   // antes da tabela do sinal
    (X.pre || []).filter(function (x) { return x.estado === "lido" && (!x.aprovado_em || x.ense_erro); }).forEach(function (x) {
      L.push({o: 1, u: 1, d: x.dia, t: x.ense_erro ? "Preços ENSE por gravar" : "Preços ENSE por aprovar", s: loja(x.estacao) + " · em vigor a " + dmy(x.dia), e: x.estacao, p: "pre", b: "Ver"});
    });
    (X.enc || []).forEach(function (o) {
      L.push({o: 1, t: "Encomenda por aprovar", s: loja(o.company_id) + " · " + (o.lines || []).length + " artigos", e: o.company_id, p: "enc", b: "Ver"});
    });
    (X.ped || []).forEach(function (p) { L.push({o: 3, t: "Vendas pedidas prontas", s: loja(p.estacao) + " · " + dmy(p.de) + " a " + dmy(p.ate), e: p.estacao, p: "avi", b: "Ver", arq: "p" + p.id}); });
    var S = {}; (X.sai || []).forEach(function (s) { var a = S[s.estacao] = S[s.estacao] || {n: 0, v: 0}; a.n++; a.v += s.valor_c || 0; });
    Object.keys(S).forEach(function (e) { L.push({o: 3, t: S[e].n === 1 ? "Saída de caixa por entregar" : S[e].n + " saídas de caixa por entregar", s: loja(e) + " · " + eur(S[e].v), e: e, p: "sai", b: "Ver"}); });
    if (X.pend) PN.pendencias(X.pend, X.hoje, loja).forEach(function (x) { L.push(x); });   // avarias, ponto, faturas, despesas, listas em falta
    /* diferenças de caixa de ontem e de hoje abaixo de −0,50 € (a regra da Caixa) */
    ESTS.forEach(function (e) { PN.caixaDias(X.tur, e.id, [hojeISO(-1), X.hoje], dif).forEach(function (d) { d.turnos.forEach(function (t) {
      if (t && t.falta) L.push({o: 0.5, d: d.dia, t: "Diferença de caixa de " + fmt(t.dif_c) + " €", s: loja(e.id) + " · Turno " + t.turno.slice(1) + " de " + (d.dia === X.hoje ? "hoje" : "ontem"), e: e.id, p: "reg", b: "Ver", dia: d.dia}); }); }); });
    return L.filter(function (x) { return LOJA_V === "todas" || !x.e || x.e === LOJA_V; }).sort(function (a, b) { return a.o - b.o; });
  }

  function dadosLoja(X, e, M) {
    M = M || MES_V || X.mes;
    var f = (X.fol || []).find(function (x) { return x.estacao === e.id && x.mes === M; }) || null, T = (X.tur || []).filter(function (r) { return r.estacao === e.id; });
    var c = f ? null : mesCurso(X, e.id, M);
    return {c: c, f: f, mes: T.filter(function (r) { return r.dia.slice(0, 7) === X.mes; }), ant: T.filter(function (r) { return r.dia.slice(0, 7) !== X.mes; }), T: T};
  }
  function soma(X, I, M) {   // soma das lojas escolhidas; só se todas tiverem valor
    var v = lojasVer().map(function (e) { return I[3](dadosLoja(X, e, M)); });
    return v.some(function (x) { return x == null; }) ? null : v.reduce(function (a, b) { return a + b; }, 0);
  }
  function tituloMes(X) {
    var M = MES_V || X.mes, ates = lojasVer().map(function (e) { var c = dadosLoja(X, e).c; return c ? c.ate : ""; }).filter(Boolean).sort();
    return Maius(nomeMes(M)) + (M.slice(0, 4) !== X.mes.slice(0, 4) ? " " + M.slice(0, 4) : "") + (M === X.mes && ates.length ? " até " + dmy(ates[0]).slice(0, 5) : "");
  }
  function diasVistos(X, M) {   // dias que o valor do mês cobre
    var ates = ESTS.map(function (e) { var c = dadosLoja(X, e, M).c; return c ? c.ate : ""; }).filter(Boolean).sort();
    return ates.length ? +ates[0].slice(8) : PN.diasMes(M);
  }
  /* Ícone redondo de cada indicador (tema azul, 15/11/2026): só enfeite, o texto do cartão diz tudo */
  var ICO = {
    vend: ["#3B8BFF,#1A55D6", "<path d='M17 6.5A6.5 6.5 0 1 0 17 17.5'/><path d='M5 10.5h8M5 13.5h8'/>"],
    lit: ["#FFB547,#F57C00", "<path d='M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z'/>"], comb: ["#FFB547,#F57C00", "<path d='M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z'/>"],
    loja: ["#A78BFA,#7C3AED", "<path d='M5 8h14l-1 12H6z'/><path d='M9 8a3 3 0 0 1 6 0'/>"],
    mb: ["#3B8BFF,#1A55D6", "<rect x='3' y='6' width='18' height='12' rx='2'/><path d='M3 10h18'/>"], sol: ["#34D399,#059669", "<rect x='3' y='6' width='18' height='12' rx='2'/><path d='M3 10h18'/>"],
    num: ["#34D399,#059669", "<rect x='3' y='6' width='18' height='12' rx='2'/><circle cx='12' cy='12' r='2.5'/>"],
    tur: ["#3B8BFF,#1A55D6", "<path d='M4 20V10M10 20V4M16 20v-7M22 20H2'/>"], dif: ["#94A3B8,#64748B", "<path d='M12 4v16M5 8h14M7 8l-3 7h6zM17 8l-3 7h6z'/>"],
    ont: ["#3B8BFF,#1A55D6", "<rect x='4' y='5' width='16' height='15' rx='2'/><path d='M4 10h16M9 3v4M15 3v4'/>"]
  };
  function icone(k) { var c = ICO[k]; return c ? "<span class='pnIco' aria-hidden='true' style='background:linear-gradient(135deg," + c[0] + ")'><svg viewBox='0 0 24 24'>" + c[1] + "</svg></span>" : ""; }
  function cartoes(X) {
    var M = MES_V || X.mes, A = addMes(M, -1), d = diasVistos(X, M), d0 = PN.diasMes(A), lista = indAtivos();
    return "<div class='pnKs' style='--k:" + Math.max(5, lista.length + 1) + "'>" + lista.map(function (k, i) {
      var I = IND.find(function (x) { return x[0] === k; }), v = soma(X, I, M), rit = RITMO[k] ? PN.ritmo(v, d, soma(X, I, A), d0) : null, sub = "";
      if (rit != null) sub = "<span class='pn" + (rit >= 0 ? "Sobe" : "Desce") + "'>" + (rit >= 0 ? "▲ " : "▼ ") + num(Math.abs(rit), 1) + " %</span> por dia face a " + nomeMes(A);
      if (i === 0 && k === "vend" && v != null) sub += M === X.mes && d < PN.diasMes(M) ? " · a este ritmo, cerca de " + eur0(v / d * PN.diasMes(M)) + " no fim do mês" : (sub ? " · " : "") + eur0(v / d) + " por dia";
      var porLoja = LOJA_V === "todas" && ESTS.length > 1 ? "<small>" + ESTS.map(function (e) { var x = I[3](dadosLoja(X, e, M)); return esc(nomeLoja(e)) + " " + (x == null ? "—" : k === "lit" ? formato(x, "lit") : I[4] === "eur" ? eur0(x) : formato(x, I[4])); }).join(" · ") + "</small>" : "";
      return "<div class='pnK" + (i ? "" : " hero") + "'>" + (i ? icone(k) : "") + "<span class='rt'>" + I[1] + "</span><strong" + (v == null ? ">—" : " data-n='ind-" + k + "' data-v='" + v + "' data-t='" + I[4] + "'>" + formato(v, I[4])) + "</strong><p>" + sub + "</p>" + porLoja + "</div>";
    }).join("") + "</div>";
  }
  var GR = null, FAM_V = "TODAS";   // dados do gráfico que está no ecrã; família escolhida
  var NOMES_FAM = {TODAS: "Todas", COMBUSTIVEIS: "Combustíveis", RESTO: "Loja e restantes", TABACO: "Tabaco", LOJA: "Loja", CAFETARIA: "Cafetaria", GAS: "Gás", LAVAGEM: "Lavagem", IMPRENSA: "Imprensa", LUBRIFICANTES: "Lubrificantes", "ADBLUE EMBALADO": "AdBlue embalado", "PROMOCOES REPSOL": "Promoções Repsol", "SEM FAMÍLIA": "Sem família"};
  function nomeFam(f) { return NOMES_FAM[f] || Maius(f.toLowerCase()); }
  function somaSerie(v) { return v ? v.reduce(function (s, x) { return s + (x || 0); }, 0) : null; }
  /* Vendas por família e por dia (aprovado a 06/11/2026): combustíveis em litros, o resto em dinheiro, o mês contra o anterior */
  function grafico(X) {
    var M = MES_V || X.mes, A = addMes(M, -1), ids = idsVer(), TF = PN.totaisFam(X.cur, A, ids) || PN.totaisFam(X.cur, M, ids) || {};
    var lista = ["TODAS", "COMBUSTIVEIS", "RESTO"].concat(Object.keys(TF).filter(function (f) { return f !== "COMBUSTIVEIS"; }).sort(function (x, y) { return TF[y][1] - TF[x][1]; }).slice(0, 6));
    if (lista.indexOf(FAM_V) < 0) lista.push(FAM_V);
    var lit = FAM_V === "COMBUSTIVEIS", a = PN.serieFam(X.cur, M, ids, FAM_V), b = PN.serieFam(X.cur, A, ids, FAM_V), nome = LOJA_V === "todas" ? "as duas estações" : nomeLoja(ESTS.find(function (e) { return e.id === LOJA_V; }));
    var fv = function (v) { return v == null ? "—" : lit ? num(Math.round(v), 0) + " L" : eur(v * 100); };
    var d = diasVistos(X, M), d0 = PN.diasMes(A), sa = somaSerie(a), sb2 = somaSerie(b), r = PN.ritmo(sa, d, sb2, d0);
    var h = "<section class='bl pnC8'><h3>Vendas por dia · " + esc(nomeFam(FAM_V)) + " · " + esc(nome) + "</h3><p class='pnSub'>" + (FAM_V === "TODAS" && Object.keys(TF).length ? "Combustíveis em litros, as outras famílias em € com IVA, lidas no CBOS pelo OCTAN AI. Toca numa família para a ver dia a dia." : (lit ? "Litros vendidos" : "Vendas com IVA") + ", lidas no CBOS pelo OCTAN AI. Passa o rato ou o dedo para ver cada dia.") + "</p>" +
      "<div class='pnChips'>" + lista.map(function (f) { return "<button data-fam='" + esc(f) + "' class='" + (f === FAM_V ? "on" : "") + "' aria-pressed='" + (f === FAM_V) + "'>" + esc(nomeFam(f)) + "</button>"; }).join("") + "</div>" +
      "<div class='pnKp'><div><small>" + esc(tituloMes(X)) + "</small><b>" + fv(sa) + "</b></div><div><small>" + esc(Maius(nomeMes(A))) + "</small><b>" + fv(sb2) + "</b></div><div><small>Por dia, face a " + esc(nomeMes(A)) + "</small><b class='" + (r == null ? "" : r >= 0 ? "pnSobe" : "pnDesce") + "'>" + (r == null ? "—" : (r >= 0 ? "▲ " : "▼ ") + num(Math.abs(r), 1) + " %") + "</b></div></div>";
    GR = null;
    if (FAM_V === "TODAS" && Object.keys(TF).length) return h.replace(/<div class='pnKp'>[\s\S]*$/, "") + quadros(X, M, A, ids, TF) + "</section>";
    if (!a && !b) return h + "<div class='pnVaz'>" + (PN.aLer(X.cur, M, ids) || PN.aLer(X.cur, A, ids) ? "<b>A ler as vendas por dia no CBOS</b>Aparecem aqui daqui a uns minutos, com o PC ligado." : "<b>Sem vendas por dia para mostrar</b>O OCTAN AI ainda não leu este mês no CBOS. Volto a pedir quando abrires o Painel.") + "</div></section>";
    var N = Math.max(PN.diasMes(M), PN.diasMes(A)), S = function (l) { var r = (l || []).slice(); while (r.length < N) r.push(null); return r; };
    var A1 = S(a), B1 = S(b), top = PN.escala(Math.max.apply(null, A1.concat(B1).map(function (x) { return x || 0; })));
    GR = {a: A1, b: B1, top: top, n: N, ma: nomeMes(M), mb: nomeMes(A), lit: lit};
    var rot = function (v) { return lit ? num(v, 0) + " L" : v >= 1000 ? num(v / 1000, v % 1000 ? 1 : 0) + " mil €" : num(v, 0) + " €"; }, xs = [1, 5, 10, 15, 20, 25, N];
    return h + "<div class='pnLeg'><span><i></i>" + Maius(GR.ma) + "</span>" + (b ? "<span><i class='b'></i>" + Maius(GR.mb) + "</span>" : "") + "</div>" +
      "<div class='pnGraf' id='pnGraf'><svg viewBox='0 0 700 230' preserveAspectRatio='none' role='img' aria-label='Vendas por dia de " + esc(GR.ma) + (b ? " comparadas com " + esc(GR.mb) : "") + "'>" +
      [0, 1, 2, 3].map(function (i) { var y = i * 230 / 3; return "<line class='gl' x1='0' x2='700' y1='" + y + "' y2='" + y + "'></line>"; }).join("") +
      "<path class='l2' id='pnL2'></path><path class='ar' id='pnAr'></path><path class='l1' id='pnL1'></path></svg>" +
      [0, 1, 2, 3].map(function (i) { return "<span class='yl' style='top:" + (i * 100 / 3) + "%'>" + rot(top * (3 - i) / 3) + "</span>"; }).join("") +
      "<span class='gu' id='pnGu' hidden></span><span class='pt' id='pnPt' hidden></span><div class='di' id='pnDi' hidden></div></div>" +
      "<div class='pnX'>" + xs.map(function (x) { return "<span style='left:" + ((x - 1) / (N - 1) * 100) + "%'>" + x + "</span>"; }).join("") + "</div></section>";
  }
  /* «Todas» (aprovado a 07/11/2026): um quadro por família, porque litros e euros não se somam. Combustíveis em litros e em grande; o resto em € com IVA */
  function quadros(X, M, A, ids, TF) {
    var FN = PN.totaisFam(X.cur, M, ids) || {}, d = diasVistos(X, M), d0 = PN.diasMes(A), N = Math.max(PN.diasMes(M), PN.diasMes(A));
    var ks = Object.keys(TF).concat(Object.keys(FN).filter(function (k) { return !TF[k]; })).filter(function (k) { return k !== "COMBUSTIVEIS"; })
      .sort(function (x, y) { return ((TF[y] || FN[y])[1]) - ((TF[x] || FN[x])[1]); });
    if (TF.COMBUSTIVEIS || FN.COMBUSTIVEIS) ks.unshift("COMBUSTIVEIS");
    var linha = function (v, top, H) { var r = ""; (v || []).forEach(function (x, i) { if (x == null) return; r += (r ? "L" : "M") + (i * 300 / (N - 1)).toFixed(1) + " " + (H - x / top * H).toFixed(1); }); return r; };
    return "<div class='pnLeg'><span><i></i>" + Maius(nomeMes(M)) + "</span><span><i class='b'></i>" + Maius(nomeMes(A)) + "</span></div><div class='pnQds'>" + ks.map(function (f) {
      var lit = f === "COMBUSTIVEIS", a = PN.serieFam(X.cur, M, ids, f), b = PN.serieFam(X.cur, A, ids, f), sa = somaSerie(a), sb = somaSerie(b), r = PN.ritmo(sa, d, sb, d0), H = lit ? 120 : 64;
      var fv = function (v) { return v == null ? "—" : lit ? num(Math.round(v), 0) + " L" : eur(v * 100); };
      var top = Math.max.apply(null, (a || []).concat(b || []).map(function (x) { return x || 0; })) * 1.1 || 1, l1 = linha(a, top, H), ult = -1, pri = -1;
      (a || []).forEach(function (x, i) { if (x != null) { ult = i; if (pri < 0) pri = i; } });
      var ar = l1 ? l1 + "L" + (ult * 300 / (N - 1)).toFixed(1) + " " + H + "L" + (pri * 300 / (N - 1)).toFixed(1) + " " + H + "Z" : "";
      return "<button class='pnQd" + (lit ? " gr" : "") + "' data-fam='" + esc(f) + "' title='Ver " + esc(nomeFam(f)) + " dia a dia'><span class='cb'><b>" + esc(nomeFam(f)) + "</b><span class='un'>" + (lit ? "litros" : "€ com IVA") + "</span></span>" +
        "<span class='ns'><strong>" + fv(sa) + "</strong><small>" + esc(nomeMes(A)) + " " + fv(sb) + "</small>" + (r == null ? "" : "<em class='" + (r >= 0 ? "pnSobe" : "pnDesce") + "'>" + (r >= 0 ? "▲ " : "▼ ") + num(Math.abs(r), 1) + " % por dia</em>") + "</span>" +
        "<svg viewBox='0 0 300 " + H + "' preserveAspectRatio='none' aria-hidden='true' style='height:" + H + "px'><path class='ar' d='" + ar + "'></path><path class='l2' d='" + linha(b, top, H) + "'></path><path class='l1' d='" + l1 + "'></path></svg>" +
        "<span class='ex'><span>1</span><span>15</span><span>" + N + "</span></span></button>";
    }).join("") + "</div>";
  }
  function caminho(v) {
    var d = "", n = GR.n - 1;
    v.forEach(function (x, i) { if (x == null) return; d += (d ? "L" : "M") + (i * 700 / n).toFixed(1) + " " + (230 - x / GR.top * 230).toFixed(1); });
    return d;
  }
  function pintarLinhas(a, b) {
    var l1 = $("#pnL1"); if (!l1) return;
    var d = caminho(a), n = GR.n - 1, ult = -1, pri = -1; a.forEach(function (x, i) { if (x != null) { ult = i; if (pri < 0) pri = i; } });
    l1.setAttribute("d", d); $("#pnL2").setAttribute("d", caminho(b));
    $("#pnAr").setAttribute("d", d ? d + "L" + (ult * 700 / n).toFixed(1) + " 230L" + (pri * 700 / n).toFixed(1) + " 230Z" : "");
  }
  function ligarGrafico() {
    var g = $("#pnGraf"); if (!g || !GR) return;
    var gu = $("#pnGu"), pt = $("#pnPt"), di = $("#pnDi"), G = GR;
    function sai() { gu.hidden = pt.hidden = di.hidden = true; }
    g.onpointerleave = sai;
    g.onpointermove = function (e) {
      var r = g.getBoundingClientRect(), i = Math.max(0, Math.min(G.n - 1, Math.round((e.clientX - r.left) / r.width * (G.n - 1)))), x = i / (G.n - 1) * 100, a = G.a[i], b = G.b[i];
      if (a == null && b == null) return sai();
      gu.hidden = di.hidden = false; gu.style.left = x + "%";
      pt.hidden = a == null; if (a != null) { pt.style.left = x + "%"; pt.style.top = (100 - a / G.top * 100) + "%"; }
      di.style.left = Math.min(82, Math.max(18, x)) + "%";
      di.innerHTML = "<b>Dia " + (i + 1) + "</b><br>" + Maius(G.ma) + ": " + (a == null ? "sem leitura" : G.lit ? num(Math.round(a), 0) + " L" : eur(a * 100)) + "<br>" + Maius(G.mb) + ": " + (b == null ? "sem leitura" : G.lit ? num(Math.round(b), 0) + " L" : eur(b * 100));
    };
  }
  /* Todas as famílias: quantidade e dinheiro do mês contra o anterior; tocar numa família mostra os dias */
  function tabelaFam(X) {
    var M = MES_V || X.mes, A = addMes(M, -1), ids = idsVer(), FN = PN.totaisFam(X.cur, M, ids), FO = PN.totaisFam(X.cur, A, ids);
    var h = "<section class='bl pnC12'><h3>Vendas por família</h3><p class='pnSub'>Quantidade e dinheiro com IVA. Litros nos combustíveis, unidades nas outras famílias. «Por dia» compara a média diária.</p>";
    if (!FN && !FO) return h + "<p class='vz'>" + (PN.aLer(X.cur, M, ids) || PN.aLer(X.cur, A, ids) ? "A ler as famílias no CBOS: aparecem daqui a uns minutos, com o PC ligado." : "Ainda não há vendas por família deste mês.") + "</p></section>";
    FN = FN || {}; FO = FO || {};
    var d = diasVistos(X, M), d0 = PN.diasMes(A), ks = Object.keys(FO).concat(Object.keys(FN).filter(function (k) { return !FO[k]; })).sort(function (x, y) { return (FO[y] || [0, 0])[1] - (FO[x] || [0, 0])[1] || (FN[y] || [0, 0])[1] - (FN[x] || [0, 0])[1]; });
    return h + "<div class='sc'><table class='pnFam'><thead><tr><th class='l'>Família</th><th>" + esc(Maius(nomeMes(M))) + " €</th><th>" + esc(Maius(nomeMes(A))) + " €</th><th>" + esc(Maius(nomeMes(M))) + " qtd.</th><th>" + esc(Maius(nomeMes(A))) + " qtd.</th><th>Por dia</th></tr></thead><tbody>" +
      ks.map(function (k) { var a = FN[k] || [0, 0], b = FO[k] || [0, 0], r = PN.ritmo(a[1], d, b[1], d0);
        return "<tr class='" + (FAM_V === k ? "sel" : "") + "'><td class='l'><button data-fam='" + esc(k) + "'>" + esc(nomeFam(k)) + "</button></td><td>" + eur(a[1] * 100) + "</td><td>" + eur(b[1] * 100) + "</td><td>" + num(Math.round(a[0]), 0) + "</td><td>" + num(Math.round(b[0]), 0) + "</td><td class='" + (r == null ? "" : r >= 0 ? "pnSobe" : "pnDesce") + "'>" + (r == null ? "—" : (r >= 0 ? "▲ " : "▼ ") + num(Math.abs(r), 1) + " %") + "</td></tr>"; }).join("") +
      "</tbody></table></div></section>";
  }
  function barras(X) {
    var I = function (k) { return IND.find(function (x) { return x[0] === k; }); }, L = ESTS.map(function (e) { var D = dadosLoja(X, e); return {e: e, c: I("comb")[3](D), l: I("loja")[3](D)}; });
    var top = Math.max.apply(null, L.map(function (x) { return (x.c || 0) + (x.l || 0); })) || 1;
    return "<section class='bl pnC4'><h3>Combustível e loja</h3><p class='pnSub'>" + esc(tituloMes(X)) + ", com IVA.</p>" + L.map(function (x) {
      if (x.c == null) return "<div class='pnBar'><div class='ln'><span>" + esc(nomeLoja(x.e)) + "</span><span>—</span></div></div>";
      var t = x.c + x.l;
      return "<div class='pnBar" + (LOJA_V === "todas" || LOJA_V === x.e.id ? "" : " fora") + "'><div class='ln'><span>" + esc(nomeLoja(x.e)) + "</span><span>" + eur0(t) + "</span></div>" +
        "<div class='tr' role='img' aria-label='" + esc(nomeLoja(x.e)) + ": combustível " + eur0(x.c) + ", loja " + eur0(x.l) + "'><span class='az' data-w='" + (x.c / top * 100) + "' data-n='bc-" + x.e.id + "'></span><span class='lj' data-w='" + (x.l / top * 100) + "' data-n='bl-" + x.e.id + "'></span></div>" +
        "<small>Loja " + eur0(x.l) + " · " + num(x.l / t * 100, 1) + " % do total</small></div>";
    }).join("") + "<div class='pnCh'><span><i></i>Combustível</span><span><i class='lj'></i>Loja</span></div></section>";
  }
  var FATIAS = [["MB", "Multibanco", "--pn1"], ["SOL", "Solred", "--pn2"], ["NUM", "Numerário", "--pn3"], ["CRE", "Crédito", "--pn4"], ["OUT", "Outros", "--pn5"]];
  function recebido_(X) {
    var M = MES_V || X.mes, ms = (X.fol || []).filter(function (f) { return f.mes <= M && f.dados && f.dados.formas; }).map(function (f) { return f.mes; }).sort(), ult = ms.filter(function (m) { return !idsVer().some(function (id) { return !(X.fol || []).some(function (f) { return f.mes === m && f.estacao === id; }); }); }).pop();
    if (!ult) return "<section class='bl pnC4'><h3>Como recebeste</h3><p class='vz'>Ainda não há Folha de fecho deste mês nem de um mês anterior.</p></section>";
    var R = PN.formas((X.fol || []).filter(function (f) { return f.mes === ult && idsVer().indexOf(f.estacao) >= 0; }).map(function (f) { return f.dados.formas; }));
    var T = Object.keys(R).reduce(function (s, k) { return s + R[k]; }, 0) || 1, C = 339.292, ac = 0, L = FATIAS.filter(function (f) { return R[f[0]] > 0; });
    return "<section class='bl pnC4'><h3>Como recebeste</h3><p class='pnSub'>" + Maius(nomeMes(ult)) + (ult === (MES_V || X.mes) ? "" : ", último mês fechado") + ".</p><div class='pnDon'><div class='an'><svg viewBox='0 0 132 132' role='img' aria-label='" + L.map(function (f) { return f[1] + " " + num(R[f[0]] / T * 100, 1) + " %"; }).join(", ") + "'>" +
      L.map(function (f) { var p = R[f[0]] / T * 100, of = ac; ac += p; return "<circle cx='66' cy='66' r='54' style='stroke:var(" + f[2] + ")' data-dv='" + (p / 100 * C) + "' data-do='" + (-of / 100 * C) + "' data-n='fa-" + f[0] + "'></circle>"; }).join("") +
      "</svg><div class='ce'><b>" + eur0(T) + "</b>recebido</div></div><div class='dl'>" + L.map(function (f) { return "<div><i style='background:var(" + f[2] + ")'></i><span>" + f[1] + "</span><b>" + num(R[f[0]] / T * 100, 1) + " %</b></div>"; }).join("") + "</div></div></section>";
  }
  var TW = 0, ANTES = {};   // animação em curso e valores que estavam no ecrã
  function animar(box) {
    var tw = ++TW, nums = box.querySelectorAll("[data-t]"), bars = box.querySelectorAll("[data-w]"), don = box.querySelectorAll("[data-dv]"), G = GR;
    var val = function (x) { return ANTES[x.dataset.n] || 0; }, serA = G && ANTES.a && ANTES.a.length === G.n ? ANTES.a : G && G.a.map(function (v) { return v == null ? null : 0; }), serB = G && ANTES.b && ANTES.b.length === G.n ? ANTES.b : G && G.b.map(function (v) { return v == null ? null : 0; });
    function mistura(a, b, k) { return b.map(function (v, i) { return v == null ? null : (a[i] || 0) + (v - (a[i] || 0)) * k; }); }
    function passo(k) {
      nums.forEach(function (x) { var a = val(x), v = +x.dataset.v; x.textContent = formato(a + (v - a) * k, x.dataset.t); });
      bars.forEach(function (x) { var a = val(x), v = +x.dataset.w; x.style.width = (a + (v - a) * k) + "%"; });
      don.forEach(function (x) { var a = val(x), v = +x.dataset.dv, p = a + (v - a) * k; x.style.strokeDasharray = p + " 339.292"; x.style.strokeDashoffset = x.dataset.do * k; });
      if (G) pintarLinhas(mistura(serA, G.a, k), mistura(serB, G.b, k));
    }
    function guarda() {
      ANTES = {}; nums.forEach(function (x) { ANTES[x.dataset.n] = +x.dataset.v; }); bars.forEach(function (x) { ANTES[x.dataset.n] = +x.dataset.w; }); don.forEach(function (x) { ANTES[x.dataset.n] = +x.dataset.dv; });
      if (G) { ANTES.a = G.a; ANTES.b = G.b; }
    }
    var quieto = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (quieto || document.hidden) { passo(1); guarda(); return; }
    var t0 = performance.now(), dur = 800;
    (function vai() {
      if (tw !== TW) return;
      var k = Math.min(1, (performance.now() - t0) / dur);
      passo(1 - Math.pow(1 - k, 3));
      if (k < 1) requestAnimationFrame(vai); else guarda();
    })();
  }
  function porFechar(X) {
    var ontem = new Date().getDate() - 1;
    function turnos(e) {
      var D = dadosLoja(X, e), ult = D.T.map(function (r) { return r.dia; }).sort().pop();
      if (!D.ant.length && !D.mes.length) return ["Sem turnos", "az", "reg"];
      var tem = {}; D.mes.forEach(function (r) { tem[r.dia + r.turno] = 1; }); var fal = 0;
      for (var i = 1; i <= ontem; i++) { var k = X.mes + "-" + String(i).padStart(2, "0"); if (!tem[k + "t1"]) fal++; if (!tem[k + "t2"]) fal++; }
      return fal ? [fal + " em falta · último " + dmy(ult).slice(0, 5), "at", "reg"] : ["Em dia", "ok", "reg"];
    }
    function tem(L, e) { return (L || []).some(function (x) { return x.estacao === e; }); }
    function rel(e) {
      var n = (tem(X.fol && X.fol.filter(function (x) { return x.mes === X.ant; }), e) ? 1 : 0) + (tem(X.vm, e) ? 1 : 0) + (tem(X.va, e) ? 1 : 0);
      return n === 3 ? ["Completos", "ok", "ense"] : [n + " de 3", "at", n ? "ense" : "ense"];
    }
    function preco(e) {
      var u = PN.ense(X.pre, e), d = (X.pre || []).filter(function (x) { return x.estacao === e; }).map(function (x) { return x.dia; }).sort().pop();
      return [u.t + (d ? " · " + dmy(d).slice(0, 5) : ""), u.tom, "pre"];
    }
    function doc(e) { var d = (X.doc || []).find(function (x) { return x.estacao === e; }); return d ? [dmy(d.emissao).slice(0, 5), "az", "rep"] : ["Nenhum", "at", "rep"]; }
    var L = [
      ["Turnos do mês", function (e) { return turnos(e); }],
      ["Fecho TMS de " + nomeMes(X.ant), function (e) { return X.tms ? (tem(X.tms, e.id) ? ["Carregado", "ok", "tms"] : ["Por carregar", "at", "tms"]) : null; }],
      ["Relatórios CBOS de " + nomeMes(X.ant), function (e) { return rel(e.id); }],
      ["Preços ENSE", function (e) { return X.pre ? preco(e.id) : null; }],
      ["Último documento Repsol", function (e) { return X.doc ? doc(e.id) : null; }]
    ];
    return "<section class='bl pnC4'><h3>Por fechar</h3><div class='pnT pnF' style='--n:" + lojasVer().length + "'><span class='cab'></span>" + lojasVer().map(function (e) { return "<span class='cab'>" + esc(nomeLoja(e)) + "</span>"; }).join("") +
      L.map(function (l) {
        return "<span class='rot'>" + l[0] + "</span>" + lojasVer().map(function (e) { var r = l[1](e); return r ? "<button data-e='" + e.id + "' data-p='" + r[2] + "'>" + tag(r[0], r[1]) + "</button>" : "<b class='sem'>—</b>"; }).join("");
      }).join("") + "</div></section>";
  }
  /* Zona 1 do Painel (layout aprovado a 28/11/2026): «Precisa de ti agora», à largura toda, a mais urgente primeiro.
     Mostra 6 linhas; «Ver todas» abre o resto. Junta o antigo «Por decidir» com as pendências dos outros módulos. */
  /* Eliminar (dono, 14/12/2026): o × de cada linha tira-a do Painel e do sino em todos os aparelhos (msb_pend_eliminadas), sem mexer
     nos dados; «Eliminadas» no fim do cartão mostra-as com «Repor». Nos avisos do OCTAN AI o × é o «Lido» (vão para o Arquivo). */
  var DEC_MAX = 6, DEC_TODAS = false, DEC_ADIADAS = false, DEC_ELIM = false;
  function pintarDecidir(X) {
    var T = porDecidir(X), AD = pendAdiadas(), hoje = X.hoje, C = PN.contarPend(T, [], AD, hoje, ELIM);
    var L = T.filter(function (x) { var el = PN.eliminada(x, ELIM), ad = PN.adiada(x, AD, hoje); return DEC_ELIM ? el : !el && (DEC_ADIADAS ? ad : !ad); }), V = DEC_TODAS ? L : L.slice(0, DEC_MAX);
    var arq = DEC_ELIM ? [] : L.filter(function (x) { return x.arq; }).map(function (x) { return x.arq; });
    return "<section class='bl pnC12 pnDec'><h3>" + (DEC_ELIM ? "Eliminadas" : DEC_ADIADAS ? "Adiadas" : "Precisa de ti agora") + " <span class='nr" + (C.urgentes && !DEC_ADIADAS && !DEC_ELIM ? " urg" : "") + "' title='" + (DEC_ELIM ? "Avisos eliminados" : "Tarefas por resolver") + "'>" + (DEC_ELIM ? C.eliminadas : DEC_ADIADAS ? C.adiadas : C.painel) + "</span>" +
      (arq.length > 1 ? "<button class='btn pnArqT' data-arq='" + arq.join(",") + "'>Marcar avisos como lidos (" + arq.length + ")</button>" : "") + "</h3>" +
      "<p class='mut nota pnDecLeg'>" + (DEC_ELIM ? "Avisos que tirou do Painel. As tarefas continuam por resolver nas páginas delas; «Repor» volta a mostrá-los." :
        "O número conta as tarefas por resolver" + (C.urgentes ? " (" + C.urgentes + " urgente" + (C.urgentes > 1 ? "s" : "") + ")" : "") + ". O × tira um aviso do Painel sem apagar nada; volta se surgir algo novo do mesmo tipo.") + "</p>" + (L.length ? V.map(function (x) {
      var tp = PN.tipoPend(x), ida = PN.idade(x.d, Date.now()), urg = PN.urgente(x) && tp === "tarefa" && !DEC_ELIM, ch = esc(PN.chavePend(x));
      var xis = DEC_ELIM || tp === "tecnico" ? "" : tp === "aviso" ? "<button class='pnX' data-arq='" + x.arq + "' title='Eliminar do Painel (fica no Arquivo do OCTAN AI)' aria-label='" + esc("Eliminar do Painel: " + x.t) + "'>×</button>" :
        x.e ? "<button class='pnX' data-elim='" + ch + "' data-ee='" + x.e + "' title='Eliminar do Painel' aria-label='" + esc("Eliminar do Painel: " + x.t) + "'>×</button>" : "";
      return "<div class='fila" + (urg ? " urg" : "") + (tp !== "tarefa" ? " " + tp : "") + "'><div>" + (x.o === 0 && tp === "tarefa" ? "<b class='pnUrg'>Crítico</b> " : tp === "aviso" ? "<b class='pnTipo'>Aviso</b> " : tp === "tecnico" ? "<b class='pnTipo'>Técnico</b> " : "") + esc(x.t) +
        "<small>" + esc(x.s) + (ida ? " · " + ida : "") + "</small></div><span class='pnBt'>" +
        (DEC_ELIM ? "<button class='lk' data-repor='" + ch + "'>Repor</button>" : tp === "tarefa" ? "<button class='lk' data-adiar='" + ch + "'>" + (DEC_ADIADAS ? "Repor" : "Amanhã") + "</button>" : "") + "<button class='btn' data-e='" + (x.e || "") + "' data-p='" + x.p + "'" + (x.dia ? " data-dia='" + x.dia + "'" : "") + (x.avaria ? " data-av='" + x.avaria + "'" : "") + " aria-label='" + esc(x.b + ": " + x.t) + "'>" + x.b + "</button>" + xis + "</span></div>";
    }).join("") + (L.length > DEC_MAX ? "<button class='lk pnDecMais' id='pnDecMais'>" + (DEC_TODAS ? "Mostrar só as " + DEC_MAX + " primeiras" : "Ver todas (" + L.length + ")") + "</button>" : "") : "<p class='vz'>" + (DEC_ELIM ? "Nenhum aviso eliminado." : "✔ Nada à espera da tua decisão.") + "</p>") +
      "<div class='pnDecRod'>" + (!DEC_ELIM && (C.adiadas || DEC_ADIADAS) ? "<button class='lk' id='pnAdiadas'>" + (DEC_ADIADAS ? "← Voltar ao que precisa de ti" : "Adiadas para amanhã (" + C.adiadas + ")") + "</button>" : "") +
      (!DEC_ADIADAS && (C.eliminadas || DEC_ELIM) ? "<button class='lk' id='pnElim'>" + (DEC_ELIM ? "← Voltar ao que precisa de ti" : "Eliminadas (" + C.eliminadas + ")") + "</button>" : "") + "</div></section>";
  }
  async function pendEliminar(X, chave, e) {
    ELIM[chave] = -1; pendGuardar(pendTodas(X)); desenhar(X);
    pnDesfazer("Eliminado do Painel", function () { pendRepor(X, chave); });
    var r = await sb.from("msb_pend_eliminadas").insert({estacao: e, chave: chave}).select("id");
    if (r.error && r.error.code !== "23505") { delete ELIM[chave]; pendGuardar(pendTodas(X)); desenhar(X); return msbAviso("Erro: " + falhou(r.error)); }   // 23505: outro aparelho já eliminou
    if (r.data && r.data[0] && ELIM[chave]) ELIM[chave] = r.data[0].id;
  }
  async function pendRepor(X, chave) {
    var tinha = ELIM[chave]; delete ELIM[chave]; pendGuardar(pendTodas(X)); desenhar(X);
    var u = await sb.auth.getUser(), quem = (u.data && u.data.user && u.data.user.email) || "";
    var r = await sb.from("msb_pend_eliminadas").update({reposto_em: new Date().toISOString(), reposto_por: quem}).eq("chave", chave).is("reposto_em", null);
    if (r.error) { ELIM[chave] = tinha; pendGuardar(pendTodas(X)); desenhar(X); msbAviso("Erro: " + falhou(r.error)); }
  }
  function pnDesfazer(txt, fn) {   // faixa em baixo com «Desfazer», 8 segundos
    var d = $("#pnDesf"); if (d) d.remove();
    d = document.createElement("div"); d.id = "pnDesf"; d.className = "pnDesf"; d.setAttribute("role", "status");
    d.innerHTML = "<span>" + esc(txt) + "</span><button class='lk'>Desfazer</button>"; document.body.appendChild(d);
    d.querySelector("button").onclick = function () { d.remove(); fn(); };
    clearTimeout(pnDesfazer.t); pnDesfazer.t = setTimeout(function () { d.remove(); }, 8000);
  }
  /* Zona 3 (nova): Hoje, por estação — os turnos de ontem e de hoje na Caixa e a equipa do dia (horário + Ponto Digital) */
  function horaPt(h) { return new Date(h).toLocaleTimeString("pt-PT", {hour: "2-digit", minute: "2-digit", timeZone: "Europe/Lisbon"}); }
  function minAgora() { var t = new Date().toLocaleTimeString("pt-PT", {hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Lisbon"}); return +t.slice(0, 2) * 60 + +t.slice(3, 5); }
  function tagHoje(X, est) {   // ação de venda de uma tabaqueira aprovada para hoje (10/12/2026)
    var t = (X.tag || []).find(function (x) { return x.estacao === est && x.dia === X.hoje && x.estado === "aprovada"; });
    return t ? "<div class='pnPes'><span><b>🚬 Hoje: " + esc(t.marca) + "</b>" + (t.promotor ? "<small>" + esc(t.promotor) + "</small>" : "") + "</span><span class='mut'>ação de venda</span></div>" : "";
  }
  function zonaHoje(X) {
    var ontem = hojeISO(-1);
    return "<div class='pnHoje'>" + lojasVer().map(function (e) {
      var i = MSB_NAV.estInfo(e.id), C = PN.caixaDias(X.tur, e.id, [ontem, X.hoje], dif);
      var cx = C.map(function (d) {
        return "<div class='pnDia'><span class='rot'>" + (d.dia === X.hoje ? "Hoje" : "Ontem") + "</span>" + d.turnos.map(function (t, k) {
          var nome = "T" + (k + 1);
          if (!t) return "<button class='pnTur' data-e='" + e.id + "' data-p='reg' data-dia='" + d.dia + "' aria-label='" + esc(nome + " de " + (d.dia === X.hoje ? "hoje" : "ontem") + ": por registar") + "'><b>" + nome + "</b><span class='mut'>Por registar</span></button>";
          var tom = t.dif_c == null ? "az" : t.falta ? "at" : "ok";
          return "<button class='pnTur' data-e='" + e.id + "' data-p='reg' data-dia='" + d.dia + "'><b>" + nome + "</b><span>" + eur0(t.vendas_c) + "</span>" + tag(t.dif_c == null ? "Sem fecho" : (t.falta ? "⚠ " : "✔ ") + sinal(t.dif_c) + " €", tom) + (t.selado ? "<small>Selado</small>" : "") + "</button>";
        }).join("") + "</div>";
      }).join("");
      var EQ = X.eq && X.eq.dias && X.eq.horas ? PN.equipaDia(X.eq.dias, X.eq.horas, X.eq.regs || [], X.eq.colabs || [], e.id, minAgora(), horaPt) : null;
      var eq = EQ == null ? "<p class='vz'>Não consegui ler o horário de hoje.</p>" : EQ.length ? EQ.map(function (p) {
        return "<div class='pnPes'><span><b>" + esc(p.nome) + "</b>" + (p.turno ? "<small>" + esc(p.turno) + " · " + esc(p.horas) + "</small>" : "") + "</span>" + (p.tom ? tag(p.txt, p.tom) : "<span class='mut'>" + esc(p.txt) + "</span>") + "</div>";
      }).join("") : "<p class='vz'>Ninguém no horário de hoje.</p>";
      return "<section class='pnEst pnHj' style='--ec:" + i.c + "'><header><b>" + i.s + "</b>" + esc(i.n) + "</header>" +
        "<div class='pnHjB'><h4>Caixa</h4>" + cx + "</div><div class='pnHjB'><h4>Equipa de hoje</h4>" + eq + tagHoje(X, e.id) + "<button class='mini' data-e='" + e.id + "' data-p='ptg'>Ver picagens</button></div>" +
        "<button class='btn' data-e='" + e.id + "' data-p='reg'>Entrar na Caixa de " + esc(i.n) + " ›</button></section>";
    }).join("") + "</div>";
  }
  async function arquivar(X, chaves) {   // avisos e vendas pedidas ficam no Arquivo da página OCTAN AI
    var u = await sb.auth.getUser(), quem = (u.data && u.data.user && u.data.user.email) || "", agora = new Date().toISOString();
    var av = [], pe = []; chaves.forEach(function (k) { (k[0] === "a" ? av : pe).push(k.slice(1)); });
    var r1 = av.length ? await sb.from("msb_avisos").update({lido_em: agora, lido_por: quem}).in("id", av) : {};
    var r2 = pe.length ? await sb.from("msb_pedidos").update({visto_em: agora}).in("id", pe.map(Number)) : {};
    if (r1.error || r2.error) return msbAviso("Erro: " + falhou(r1.error || r2.error));
    (X.avi || []).forEach(function (a) { if (av.indexOf(String(a.id)) >= 0) a.lido_em = agora; });
    X.ped = (X.ped || []).filter(function (p) { return pe.indexOf(String(p.id)) < 0; });
    desenhar(X); if (window.aviSelo) aviSelo();
  }
  function irLoja(e, pg) {
    if (e && e !== EST) { var s = $("#selEst"); s.value = e; PAGINA = pg; s.onchange(); }
    else ir(pg);
  }
  function editarInd(X) {
    var box = $("#pnEdit"), A = indAtivos();
    function pinta() {
      var fora = IND.filter(function (x) { return A.indexOf(x[0]) < 0; }).map(function (x) { return x[0]; });
      box.innerHTML = A.concat(fora).map(function (k, i) {
        var I = IND.find(function (x) { return x[0] === k; }), on = A.indexOf(k) >= 0;
        return "<div class='ed'><label><input type='checkbox' data-k='" + k + "'" + (on ? " checked" : "") + ">" + I[1] + "</label>" + (on ? "<button class='mini' data-m='-1' data-k='" + k + "' aria-label='Subir " + I[1] + "'" + (i ? "" : " disabled") + ">Subir</button><button class='mini' data-m='1' data-k='" + k + "' aria-label='Descer " + I[1] + "'" + (i < A.length - 1 ? "" : " disabled") + ">Descer</button>" : "") + "</div>";
      }).join("") + "<div class='bar mt6'><button class='btn' id='pnFim'>Fechar</button></div>";
      box.querySelectorAll("input").forEach(function (c) { c.onchange = function () { var k = c.dataset.k; if (c.checked) A.push(k); else A = A.filter(function (x) { return x !== k; }); guardar(); }; });
      box.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { var i = A.indexOf(b.dataset.k), j = i + (+b.dataset.m), t = A[i]; A[i] = A[j]; A[j] = t; guardar(); }; });
      $("#pnFim").onclick = function () { desenhar(X); };
    }
    function guardar() { gravar("msb_ind", A); pinta(); }
    box.hidden = false; pinta();
  }
  /* Preços ENSE no topo (aprovado a 07/11/2026): verde quando publicados, laranja quando não.
   * 10/11/2026: o verde («Publicados») pode arquivar-se e sai do Painel até chegar a tabela da semana seguinte.
   * Fica guardado neste aparelho (msb_ense_arq: «estação|dia em vigor»); o laranja nunca se arquiva. */
  function enseArq() { return ler("msb_ense_arq") || []; }
  function enseUlt(X, id) { return (X.pre || []).filter(function (x) { return x.estacao === id; }).map(function (x) { return x.dia; }).sort().pop() || ""; }
  function faixaEnse(X) {
    if (!X.pre) return "";
    var arq = enseArq(), F = lojasVer().map(function (e) { var u = PN.ense(X.pre, e.id), ch = e.id + "|" + enseUlt(X, e.id);
      if (u.tom === "ok" && arq.indexOf(ch) >= 0) return "";
      var tx = "<span class='ic' aria-hidden='true'>" + (u.tom === "ok" ? "✓" : "!") + "</span><span class='tx'><small>Preços ENSE · " + esc(nomeLoja(e)) + "</small><strong>" + esc(u.t) + "</strong><span class='ds'>" + esc(u.s) + "</span></span>";
      if (u.tom === "ok") return "<div class='pnEn ok'>" + tx + "<span class='pnEnB'><button class='mini' data-e='" + e.id + "' data-p='pre'>Ver preços</button><button class='mini' data-arqe='" + esc(ch) + "' aria-label='" + esc("Arquivar o aviso dos preços ENSE de " + nomeLoja(e)) + "'>Arquivar</button></span></div>";
      return "<button class='pnEn " + u.tom + "' data-e='" + e.id + "' data-p='pre' aria-label='" + esc("Preços ENSE de " + nomeLoja(e) + ": " + u.t) + "'>" + tx + "<span class='vai'>Ver preços</span></button>"; }).join("");
    return F ? "<div class='pnEnse'>" + F + "</div>" : "";
  }
  /* Entrada (dono, 10/11/2026): um cartão por estação, lado a lado, com a cor e a sigla dela; «Entrar» abre a Caixa dessa estação.
     Valores do mês em curso, com IVA; sem valor mostra «—», nunca um número aproximado. */
  function topo(X) {
    var atual = !MES_V || MES_V === X.mes;
    return "<div class='pnTopo'>" + (ESTS.length > 1 ? "<div class='pnSeg' role='group' aria-label='Escolher estação'>" + [{id: "todas", n: "Todas"}].concat(ESTS.map(function (e) { return {id: e.id, n: nomeLoja(e)}; })).map(function (l) { return "<button data-ver='" + l.id + "' aria-pressed='" + (LOJA_V === l.id) + "' class='" + (LOJA_V === l.id ? "on" : "") + "'>" + esc(l.n) + "</button>"; }).join("") + "</div>" : "") +
      "<div class='pnMes'><button id='pnAnt' aria-label='Mês anterior'>‹</button><b>" + esc(tituloMes(X)) + "</b><button id='pnSeg' aria-label='Mês seguinte'" + (atual ? " disabled" : "") + ">›</button></div>" +
      "<button class='mini' id='pnPers'>Personalizar</button></div><div id='pnEdit' hidden></div>";
  }
  function desenhar(X) {
    var box = $("#iniCorpo");
    if (LOJA_V !== "todas" && !ESTS.some(function (e) { return e.id === LOJA_V; })) LOJA_V = "todas";
    var falta = ESTS.some(function (e) { var D = dadosLoja(X, e); return !D.c && !D.f; }), M = MES_V || X.mes;
    /* ordem por prioridade (layout aprovado a 28/11/2026): 1 o que precisa de ti agora · 2 indicadores do mês · 3 hoje (caixa e equipa)
       · 4 acompanhamento · 5 secundário, fechado. Os cartões de entrada por estação (10/11/2026) passaram para a zona 3, com o mesmo botão. */
    box.innerHTML = (X.falhas.length ? "<div class='aviso'><p>Não consegui ler: " + esc(X.falhas.join(", ")) + ". O que está em baixo pode estar incompleto.</p></div>" : "") + topo(X) +
      "<div class='pnGrade'>" + pintarDecidir(X) + "</div>" + faixaEnse(X) + cartoes(X) +
      "<h2 class='pnZona'>Hoje</h2>" + zonaHoje(X) +
      "<h2 class='pnZona'>Acompanhamento</h2><div class='pnGrade'>" + grafico(X) + recebido_(X) + tabelaFam(X).replace("bl pnC12", "bl pnC8") + barras(X) + "</div>" +
      "<details class='pnSec'><summary>Por fechar e preços ENSE</summary><div class='pnGrade'>" + porFechar(X).replace("bl pnC4", "bl pnC12") + "</div></details>" +
      "<p class='rod'>" + (falta ? "A ler no CBOS pelo OCTAN AI: os valores aparecem daqui a uns minutos, com o PC ligado." : M === X.mes ? "Vendas com IVA, lidas no CBOS pelo OCTAN AI, até ontem. O ritmo por dia e a estimativa do mês são contas simples, não são valores do CBOS." : "Vendas com IVA, do mês inteiro.") + "</p>";
    box.querySelectorAll("[data-p]").forEach(function (b) { b.onclick = function () { MSB_NAV.irPend({e: b.dataset.e, p: b.dataset.p, dia: b.dataset.dia, avaria: b.dataset.av}); }; });
    if ($("#pnDecMais")) $("#pnDecMais").onclick = function () { DEC_TODAS = !DEC_TODAS; desenhar(X); };
    if ($("#pnAdiadas")) $("#pnAdiadas").onclick = function () { DEC_ADIADAS = !DEC_ADIADAS; desenhar(X); };
    if ($("#pnElim")) $("#pnElim").onclick = function () { DEC_ELIM = !DEC_ELIM; desenhar(X); };
    box.querySelectorAll("[data-elim]").forEach(function (b) { b.onclick = function () { b.disabled = true; pendEliminar(X, b.dataset.elim, b.dataset.ee); }; });
    box.querySelectorAll("[data-repor]").forEach(function (b) { b.onclick = function () { b.disabled = true; pendRepor(X, b.dataset.repor); }; });
    box.querySelectorAll("[data-adiar]").forEach(function (b) { b.onclick = function () { pendAdiar(b.dataset.adiar, !DEC_ADIADAS); pendGuardar(pendTodas(X)); desenhar(X); }; });
    box.querySelectorAll("[data-arq]").forEach(function (b) { b.onclick = function () { b.disabled = true; arquivar(X, b.dataset.arq.split(",")); }; });
    box.querySelectorAll("[data-ver]").forEach(function (b) { b.onclick = function () { LOJA_V = b.dataset.ver; desenhar(X); }; });
    box.querySelectorAll("[data-arqe]").forEach(function (b) { b.onclick = function () {
      var ests = ESTS.map(function (e) { return e.id + "|" + enseUlt(X, e.id); });   // guarda só as tabelas atuais
      gravar("msb_ense_arq", enseArq().filter(function (k) { return ests.indexOf(k) >= 0; }).concat([b.dataset.arqe])); desenhar(X); }; });
    box.querySelectorAll("[data-fam]").forEach(function (b) { b.onclick = function () { FAM_V = b.dataset.fam; ANTES.a = ANTES.b = null; desenhar(X); if (b.closest(".pnFam")) $("#pnGraf") && box.querySelector(".pnChips").scrollIntoView({block: "nearest", behavior: "smooth"}); }; });
    $("#pnPers").onclick = function () { editarInd(X); };
    $("#pnAnt").onclick = function () { verMes(X, addMes(MES_V || X.mes, -1)); };
    $("#pnSeg").onclick = function () { verMes(X, addMes(MES_V || X.mes, 1)); };
    ligarGrafico(); animar(box);
  }
  /* Um só sítio para os avisos (Bloco 1, 29/11/2026, «Siga. Aprovo»): o sino e o número do Painel contam a mesma lista do
     «Precisa de ti agora», sempre das duas estações (o filtro de estação do Painel não muda o número). Guardada 2 minutos. */
  var PEND = {t: 0, L: null}, ELIM = {};   // ELIM: {chave: id} dos avisos eliminados do Painel (todos os aparelhos)
  /* Sino e Painel com lógica (29/11/2026): o que já se viu ao abrir o sino e as tarefas adiadas ficam neste aparelho */
  function hojeL() { return new Date().toLocaleDateString("sv-SE", {timeZone: "Europe/Lisbon"}); }
  function pendAdiadas() { var a = ler("msb_pend_adiadas") || {}, h = hojeL(), o = {}; Object.keys(a).forEach(function (k) { if (a[k] > h) o[k] = a[k]; }); return o; }
  function pendAdiar(k, sim) { var a = pendAdiadas(); if (sim) a[k] = hojeISO(1); else delete a[k]; gravar("msb_pend_adiadas", a); }
  function pendVistos() { return ler("msb_sino_vistos") || []; }
  function pendTodas(X) { var v = LOJA_V; LOJA_V = "todas"; try { return porDecidir(X); } finally { LOJA_V = v; } }
  function pendContas() { return PEND.L ? PN.contarPend(PEND.L, pendVistos(), pendAdiadas(), hojeL(), ELIM) : null; }
  function pendGuardar(L) { PEND.L = L; PEND.t = Date.now(); var c = pendContas(); MSB_NAV.selo(c.painel, c.urgentes > 0); if (window.notifContador) notifContador(); }
  MSB_NAV.pendContas = pendContas;
  MSB_NAV.pendAdiada = function (x) { return PN.adiada(x, pendAdiadas(), hojeL()) || PN.eliminada(x, ELIM); };   // o sino também esconde as eliminadas
  MSB_NAV.pendNova = function (x) { return pendVistos().indexOf(PN.chavePend(x)) < 0; };
  /* abrir o sino = ver as novidades: guarda as chaves atuais (só estas, para a lista não crescer) */
  MSB_NAV.pendVer = function () { if (!PEND.L) return; gravar("msb_sino_vistos", PEND.L.map(PN.chavePend)); if (window.notifContador) notifContador(); };
  MSB_NAV.arquivar = async function (chaves) { var X = await dados(); await arquivar(X, chaves); MSB_NAV.pendencias(true).catch(function () {}); };
  MSB_NAV.pendencias = async function (forcar) {
    if (!forcar && PEND.L && Date.now() - PEND.t < 120000) return PEND.L;
    var X = await dados(); pendGuardar(pendTodas(X)); return PEND.L;
  };
  MSB_NAV.pendCache = function () { return PEND.L; };
  MSB_NAV.irPend = function (x) {
    if (x.avaria && window.notifAbrirLink) return notifAbrirLink(location.pathname + "#avaria=" + x.avaria, x.e);   // abre a ficha da avaria
    if (x.dia && window.irDia) irDia(x.dia); irLoja(x.e, x.p);
  };
  MSB_NAV.painel = async function () {
    var box = $("#iniCorpo"); box.className = "painel";
    box.innerHTML = "<div class='pnKs'><div class='pnK hero bl ske' style='height:118px'></div><div class='pnK bl ske'></div><div class='pnK bl ske'></div><div class='pnK bl ske'></div></div><div class='pnGrade'><div class='bl ske pnC8' style='height:340px'></div><div class='bl ske pnC4' style='height:340px'></div></div>";
    var nr = ++NR_V;
    try {
      var X = await dados(); await pedir(X, X.mes); await pedir(X, X.ant);
      pendGuardar(pendTodas(X));
      if (nr === NR_V && PAGINA === "ini") { desenhar(X); aguardar(X, nr); }
    }
    catch (e) { box.innerHTML = "<div class='aviso'><p>" + esc(falhou(e)) + "</p></div>"; }
  };
})();
