/* mystationbox · centro de notificações (25/11/2026; primeiro uso: Avarias). Spec em docs/superpowers/specs/2026-11-25-avarias-design.md.
 * Sino no topo com o número por ler, atualizado em tempo real (Supabase Realtime: cada pessoa só recebe as suas, pelo RLS).
 * As notificações nascem na base de dados (msb_av_notificar); aqui só se leem, se marcam como lidas e se abrem.
 * Push (app fechada): Web Push padrão, o MESMO do Ponto Digital (um telemóvel só tem uma subscrição por app): mesma chave
 * VAPID (msb_push_vapid_publica = PTO_VAPID de ponto.js) e mesma tabela msb_ponto_push. Quem envia as das avarias é a
 * Edge Function msb-avarias-push; as do Ponto, a msb-ponto-lembretes. Nada de Firebase nem de bibliotecas novas. */
"use strict";
var NOTIF = {lista: [], porLer: 0, canal: null, montado: false};
var NOTIF_TIPOS = [
  ["nova", "Nova avaria", "Quando alguém comunica uma avaria (administradores)"],
  ["critica", "Avaria crítica", "Alerta urgente, com som e vibração"],
  ["atribuida", "Avaria atribuída a mim", "Quando passa a ser o responsável"],
  ["estado", "Mudança de estado", "Avarias que comunicou ou de que é responsável"],
  ["concluida", "Avaria concluída", "Quando fica resolvida"],
  ["comentario", "Comentários", "Novos comentários nas avarias que comunicou ou trata"],
  ["ponto", "Ponto", "Picagens em falta, justificações e decisões"],
  ["compras", "Listas em falta", "Quando um colaborador envia uma lista de artigos em falta (administradores)"],
  ["farda", "Fardamento", "Pedidos de fardamento e respostas a esses pedidos"],
  ["tabaco", "Visitas das tabaqueiras", "Contar as máquinas antes da visita do promotor e as respostas"]
];
function notifEsc(s) { return window.esc ? esc(s) : String(s == null ? "" : s); }
function notifQuando(t) { return window.AVARIAS ? AVARIAS.idade(t) : new Date(t).toLocaleString("pt-PT"); }
function notifEuAdmin() { return !!(window.PERFIL && PERFIL.role === "admin"); }   // só dois perfis nas avarias: administrador e colaborador

/* ---------- sino ---------- */
function notifMontar() {
  if (NOTIF.montado || !window.EU) return; NOTIF.montado = true;
  var b = document.createElement("button"); b.id = "bSino"; b.type = "button"; b.setAttribute("aria-label", "Notificações");
  b.innerHTML = "<svg class='ic' viewBox='0 0 24 24' aria-hidden='true'><path d='M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9'/><path d='M10.3 21a1.94 1.94 0 0 0 3.4 0'/></svg><i id='bSinoN' hidden>0</i>";
  var topo = document.getElementById("bTopo"), sair = document.getElementById("bSair");
  if (topo && sair && sair.parentNode === topo) topo.insertBefore(b, sair); else if (topo) topo.appendChild(b);
  else { var hd = document.querySelector("header .hd-dir"); if (hd) hd.insertBefore(b, hd.firstChild); }
  b.onclick = function (e) { e.stopPropagation(); notifAlternar(); };
  document.addEventListener("click", function (e) { var p = document.getElementById("notifPainel"); if (p && !p.contains(e.target) && e.target.closest("#bSino") == null) p.remove(); });
  if (sair) sair.addEventListener("click", notifParar);
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", function (e) { if (e.data && e.data.msb === "avaria") notifAbrirLink(e.data.url); });
  notifCarregar(); notifLigar(); notifPushRenovar();
  setTimeout(function () { notifAbrirLink(location.href); }, 400);   // aberta a partir de uma notificação: …/#avaria=PN-0007
}
function notifParar() {
  if (NOTIF.canal) { try { sb.removeChannel(NOTIF.canal); } catch (e) { /* já fechado */ } }
  NOTIF.canal = null; NOTIF.montado = false; NOTIF.lista = []; NOTIF.porLer = 0;
  var b = document.getElementById("bSino"); if (b) b.remove();
}
async function notifCarregar() {
  try {
    var r = await sb.from("msb_notificacoes").select("id,tipo,prioridade,titulo,corpo,link,criado_em,lida_em,estacao").order("criado_em", {ascending: false}).limit(60);
    if (r.error) throw r.error;
    var c = await sb.from("msb_notificacoes").select("id", {count: "exact", head: true}).is("lida_em", null);
    NOTIF.lista = r.data || []; NOTIF.porLer = c.count || 0; notifContador();
  } catch (e) { /* tabela ainda não ativa ou sem rede: o sino fica a zero, a app continua */ }
}
/* Administrador (29/11/2026): o número do sino é o do Painel, «Precisa de ti agora» (que já inclui avarias, ponto e listas em falta).
   Os outros perfis continuam a contar as suas notificações por ler. */
function notifPend() { return notifEuAdmin() && window.MSB_NAV && MSB_NAV.pendCache ? MSB_NAV.pendCache() : null; }
/* 29/11/2026 (sino com lógica): o número do sino é o das NOVIDADES — tarefas e avisos que ainda não viu ao abrir o sino, mais
   as notificações por ler. Abrir o sino põe-no a zero; o que falta resolver continua no Painel. */
function notifContador() {
  var n = document.getElementById("bSinoN"); if (!n) return;
  var P = notifPend(), C = P && MSB_NAV.pendContas ? MSB_NAV.pendContas() : null, k = (C ? C.sino : 0) + NOTIF.porLer;
  n.hidden = !k; n.textContent = k > 99 ? "99+" : String(k);
  var b = document.getElementById("bSino"); if (b) b.setAttribute("aria-label", "Notificações" + (k ? ", " + k + " novidade" + (k > 1 ? "s" : "") : ""));
  try { if (navigator.setAppBadge) k ? navigator.setAppBadge(k) : navigator.clearAppBadge(); } catch (e) { /* sem emblema no ícone */ }
}
/* tempo real: a nova notificação aparece já, sem recarregar */
function notifLigar() {
  if (!sb.channel || NOTIF.canal) return;
  NOTIF.canal = sb.channel("notif-" + EU.id).on("postgres_changes", {event: "INSERT", schema: "public", table: "msb_notificacoes", filter: "user_id=eq." + EU.id}, function (p) {
    var x = p.new; if (!x || NOTIF.lista.some(function (y) { return y.id === x.id; })) return;
    NOTIF.lista.unshift(x); if (!x.lida_em) NOTIF.porLer++; notifContador(); notifAviso(x);
    if (document.getElementById("notifPainel")) notifDesenhar();
    if (window.avAtualizar) avAtualizar(x);
  }).subscribe();
}
/* aviso dentro da app; a crítica fica até ser vista */
function notifAviso(x) {
  if (x.lida_em) return;
  var t = document.createElement("div"), crit = x.tipo === "critica"; t.className = "notifToast" + (crit ? " crit" : ""); t.setAttribute("role", crit ? "alert" : "status");
  t.innerHTML = "<b>" + notifEsc(x.titulo) + "</b><span>" + notifEsc(x.corpo) + "</span><small>Tocar para abrir</small>";
  t.onclick = function () { t.remove(); notifClicar(x); };
  document.body.appendChild(t);
  if (crit) { try { navigator.vibrate && navigator.vibrate([300, 120, 300, 120, 300]); } catch (e) { /* sem vibração */ } }
  else setTimeout(function () { t.remove(); }, 7000);
}

/* ---------- painel ---------- */
function notifAlternar() {
  var p = document.getElementById("notifPainel"); if (p) return p.remove();
  NOTIF.verLidas = false; p = document.createElement("div"); p.id = "notifPainel"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Notificações");
  /* as novidades marcam-se com um ponto nesta abertura e, a seguir, ficam vistas (o número do sino vai a zero) */
  NOTIF.novas = {};
  var marcar = function () { (notifPend() || []).forEach(function (x, i) { if (MSB_NAV.pendNova && MSB_NAV.pendNova(x)) NOTIF.novas[PN.chavePend(x)] = 1; }); if (MSB_NAV.pendVer) MSB_NAV.pendVer(); };
  document.body.appendChild(p); marcar(); notifDesenhar(); notifCarregar().then(function () { if (document.getElementById("notifPainel")) notifDesenhar(); });
  if (notifEuAdmin() && window.MSB_NAV && MSB_NAV.pendencias) MSB_NAV.pendencias().then(function () { marcar(); if (document.getElementById("notifPainel")) notifDesenhar(); }).catch(function () { /* fica só a lista pessoal */ });
}
function notifDesenhar() {
  var p = document.getElementById("notifPainel"); if (!p) return;
  /* as lidas saem da lista e ficam guardadas em «Ver lidas» (dono, 28/11/2026) */
  var L = NOTIF.lista.filter(function (x) { return NOTIF.verLidas ? x.lida_em : !x.lida_em; }), nLidas = NOTIF.lista.filter(function (x) { return x.lida_em; }).length;
  var P0 = NOTIF.verLidas ? null : notifPend(), PM = 6, NV = NOTIF.novas || {};
  /* novidades primeiro; adiadas, eliminadas e técnicas não aparecem aqui (estão no Painel) */
  var P = P0 ? P0.filter(function (x) { return PN.tipoPend(x) !== "tecnico" && !(MSB_NAV.pendAdiada && MSB_NAV.pendAdiada(x)); })
    .map(function (x, i) { return {x: x, n: NV[PN.chavePend(x)] ? 1 : 0, i: i}; }).sort(function (a, b) { return b.n - a.n || a.i - b.i; }).map(function (y) { return y.x; }) : null;
  var pend = P ? "<div class='np-sec'><b>Precisa de ti agora</b>" + (P.length ? P.slice(0, PM).map(function (x, i) {
      var tp = PN.tipoPend(x), nova = NV[PN.chavePend(x)];
      return "<button class='np-item np-pend" + (PN.urgente(x) && tp === "tarefa" ? " crit" : "") + (nova ? " nova" : "") + "' data-pend='" + i + "'><b>" + (nova ? "<i class='np-ponto' aria-label='Novo'></i>" : "") + notifEsc(x.t) + "</b><span>" + (tp === "aviso" ? "Aviso · " : "") + notifEsc(x.s || "") + "</span></button>"; }).join("") +
      (P.length > PM ? "<button class='lk np-tudo' id='npPainel'>Ver todas (" + P.length + ") no Painel</button>" : "") : "<p class='mut np-vazio'>Nada à espera da tua decisão. ✅</p>") + "</div><div class='np-sec'><b>As suas notificações</b></div>" : "";
  p.innerHTML = "<div class='np-cab'><b>" + (NOTIF.verLidas ? "Notificações lidas" : "Notificações") + "</b>" + (NOTIF.porLer && !NOTIF.verLidas ? "<button class='lk' id='npTodas'>Marcar todas como lidas</button>" : "") + "<button class='np-x' aria-label='Fechar'>✕</button></div>" +
    pend + "<div class='np-lista'>" + (L.length ? L.map(function (x) {
      return "<button class='np-item" + (x.lida_em ? "" : " nova") + (x.tipo === "critica" ? " crit" : "") + "' data-id='" + x.id + "'><b>" + notifEsc(x.titulo) + "</b><span>" + notifEsc(x.corpo) + "</span><small>" + (x.estacao && (window.ESTS || []).length > 1 ? notifEsc(notifEstNome(x.estacao)) + " · " : "") + notifEsc(notifQuando(x.criado_em)) + (x.lida_em ? "" : " · por ler") + "</small></button>";
    }).join("") : "<p class='mut np-vazio'>" + (NOTIF.verLidas ? "Sem notificações lidas." : "Está tudo lido. ✅") + "</p>") + "</div>" +
    (nLidas || NOTIF.verLidas ? "<div class='np-pe' style='padding-bottom:0'><button class='btn' id='npLidas'>" + (NOTIF.verLidas ? "← Voltar às por ler" : "Ver lidas (" + nLidas + ")") + "</button></div>" : "") +
    "<div class='np-pe'><button class='btn' id='npPrefs'>⚙️ Preferências e notificações no telemóvel</button></div>";
  p.querySelector(".np-x").onclick = function () { p.remove(); };
  var vl = document.getElementById("npLidas"); if (vl) vl.onclick = function () { NOTIF.verLidas = !NOTIF.verLidas; notifDesenhar(); };
  var t = document.getElementById("npTodas"); if (t) t.onclick = async function () { await notifLidas(null); notifDesenhar(); };
  document.getElementById("npPrefs").onclick = function () { p.remove(); notifPreferencias(); };
  p.querySelectorAll("[data-pend]").forEach(function (b) { b.onclick = function () {
    var x = P[+b.dataset.pend]; p.remove();
    if (x.arq && MSB_NAV.arquivar) MSB_NAV.arquivar([x.arq]).catch(function () {});   // um aviso lido sai da lista (fica no Arquivo do OCTAN AI)
    MSB_NAV.irPend(x); }; });
  var vp = document.getElementById("npPainel"); if (vp) vp.onclick = function () { p.remove(); ir("ini"); };
  p.querySelectorAll(".np-item:not(.np-pend)").forEach(function (b) { b.onclick = function () { var x = NOTIF.lista.find(function (y) { return y.id === +b.dataset.id; }); p.remove(); notifClicar(x); }; });
}
async function notifLidas(ids) {
  try {
    var r = await sb.rpc("msb_notif_lidas", {p_ids: ids}); if (r.error) throw r.error;
    var agora = new Date().toISOString();
    NOTIF.lista.forEach(function (x) { if (!x.lida_em && (!ids || ids.indexOf(x.id) >= 0)) x.lida_em = agora; });
    NOTIF.porLer = ids ? Math.max(0, NOTIF.porLer - (r.data || 0)) : 0; notifContador();
  } catch (e) { /* fica por ler: tenta-se na próxima vez */ }
}
function notifClicar(x) {
  if (!x) return;
  if (!x.lida_em) notifLidas([x.id]);
  notifAbrirLink(x.link, x.estacao);
}
function notifEstNome(id) { var e = (window.ESTS || []).find(function (y) { return y.id === id; }); return e ? (e.short_name || e.name) : id; }
/* cada estação no seu ambiente: antes de abrir, passa para a estação do aviso (como se a escolhesse no topo) */
async function notifIrEst(est) {
  var s = document.getElementById("selEst");
  if (!est || est === window.EST || !s || ![].some.call(s.options, function (o) { return o.value === est; })) return;
  s.value = est; if (s.onchange) await s.onchange.call(s);
}
/* …#avaria=PN-0007 abre a ficha da avaria */
async function notifAbrirLink(url, est) {
  var hs = String(url || "").replace(/^[^#]*/, ""), m = /^#(?:sug|ptg|fdm)=(\w+)/.exec(hs);
  if (m && !est) est = m[1];
  var nAv = window.AVARIAS ? AVARIAS.lerNumero(hs) : null;
  if (/^#(ponto|ptg|sug|fdm)\b/.test(hs) || nAv) await notifIrEst(est || (nAv && nAv.estacao));
  if (/^#isp\b/.test(hs) && window.ir) {   // afixação do ISP (13/12/2026): administrador → Combustível → Afixação ISP; colaborador → Início
    await notifIrEst(est);
    try { if (/#isp/.test(location.hash)) history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* fica o # */ }
    ir(ADMIN ? "isp" : "col");
    return true;
  }
  if (/^#tagstock=/.test(hs) && window.ir) {   // stock de máquinas antes da visita (12/12/2026): colaborador → Início; administrador → Agenda
    await notifIrEst(est);
    try { if (/#tagstock/.test(location.hash)) history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* fica o # */ }
    ir(ADMIN ? "tag" : "col");
    if (ADMIN) setTimeout(function () { var s = document.getElementById("tagStockSec"); if (s) s.scrollIntoView({behavior: "smooth"}); }, 900);
    return true;
  }
  if (/^#contar\b/.test(hs) && window.ir) {   // contagem de stock enviada (20/12/2026): Stock › Contar
    await notifIrEst(est);
    try { if (/#contar/.test(location.hash)) history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* fica o # */ }
    ir("contar"); return true;
  }
  if (/^#fs-ext/.test(hs) && window.ir) {   // extintores (28/11/2026): ecrã Segurança, para todos
    try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* fica o # */ }
    if (est) await notifIrEst(est);
    ir(ADMIN ? "sga" : "seg"); return true;
  }
  if (/^#fs/.test(hs) && window.ir) {   // Formação & Segurança (28/11/2026): colaborador → Formação; administrador → gestão
    try { if (/#fs/.test(location.hash)) history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* fica o # */ }
    if (est) await notifIrEst(est);
    ir(ADMIN ? "fsa" : "fsc"); return true;
  }
  if (/^#(ponto|ptg|sug|fdm|far)\b/.test(hs) && window.ir) {   // Ponto: colaborador → Ponto, administrador → Gestão de Picagens; listas em falta → Compras; fardamento
    try { if (/#(ponto|ptg|sug|fdm|far)/.test(location.hash)) history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* fica o # */ }
    ir(/^#ptg/.test(hs) ? "ptg" : /^#sug/.test(hs) ? "sug" : /^#fdm/.test(hs) ? "fdm" : /^#far/.test(hs) ? "far" : "pto"); return true;
  }
  if (!url || !window.AVARIAS) return false;
  var n = AVARIAS.lerNumero(String(url).replace(/^[^#]*/, ""));
  if (!n) return false;
  try { if (/avaria=/.test(location.hash)) history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* fica o # */ }
  if (window.avAbrirNumero) avAbrirNumero(n.estacao, n.numero, n.ano);
  return true;
}

/* ---------- preferências e push ---------- */
function notifPushSuportado() { return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; }
function notifIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent); }
function notifInstalada() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
function notifChave(b64) {
  var p = "=".repeat((4 - b64.length % 4) % 4), s = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/")), a = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}
async function notifSubscricaoAtual() {
  if (!notifPushSuportado()) return null;
  var reg = await navigator.serviceWorker.ready; return reg.pushManager.getSubscription();
}
/* Grava a inscrição deste aparelho em nome de quem tem a sessão aberta (msb_push_guardar, 29/11/2026): se outra conta já a
   tinha neste telemóvel, passa para esta (antes era recusado em silêncio pela regra «msb push proprio»). */
async function notifGuardarSub(s) {
  var j = s.toJSON();
  var r = await sb.rpc("msb_push_guardar", {p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_aparelho: navigator.userAgent.slice(0, 160)});
  if (r.error) throw r.error;
  return r.data;
}
/* [DIAG-push] registo temporário (29/11/2026, autorizado pelo dono): «ativo as notificações no telemóvel e elas desaparecem».
   Grava em msb_erros (só o administrador lê) o que o telemóvel respondeu. Sem dados pessoais.
   09/12/2026 (dono, «sim, siga»): a inscrição refaz-se sozinha em cada arranque e deixou de se perder (só 3 casos até 03/12);
   passa a gravar só as FALHAS. Os passos normais enchiam a lista de erros (390 registos) e tapavam os erros verdadeiros. */
var NOTIF_DIAG_N = 0;
function notifDiag(passo, extra) {
  try {
    if (passo.indexOf("falhou") < 0) return;
    if (!window.sb || NOTIF_DIAG_N++ > 25) return;
    var sw = navigator.serviceWorker, info = {perm: window.Notification ? Notification.permission : "-", inst: notifInstalada(), ctrl: !!(sw && sw.controller), pag: location.pathname};
    sb.from("msb_erros").insert({mensagem: ("[DIAG-push] " + passo + " · " + JSON.stringify(Object.assign(info, extra || {}))).slice(0, 500), pagina: "notificacoes",
      estacao: window.EST === "sto" || window.EST === "pnf" ? window.EST : null, versao: window.VERSAO_APP ? String(window.VERSAO_APP).slice(0, 20) : null, agente: navigator.userAgent.slice(0, 300)}).then(function () {}, function () {});
  } catch (e) { /* o diagnóstico nunca atrapalha */ }
}
function notifComPrazo(p, ms, msg) { return Promise.race([p, new Promise(function (_, ko) { setTimeout(function () { ko(new Error(msg)); }, ms); })]); }
async function notifNovaSub() {
  var k = await sb.rpc("msb_push_vapid_publica"); if (k.error) throw k.error; if (!k.data) throw new Error("O servidor de notificações ainda não está preparado.");
  var reg = await notifComPrazo(navigator.serviceWorker.ready, 10000, "A app ainda não terminou de se instalar neste aparelho. Feche-a, abra de novo e tente outra vez.");
  var s = await reg.pushManager.getSubscription();
  if (!s) s = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: notifChave(k.data)});
  return s;
}
/* Em cada arranque: com autorização dada, volta a guardar a inscrição; se o telemóvel a perdeu, refaz-se sozinha (29/11/2026),
   sem ter de voltar a carregar em «Ativar». */
async function notifPushRenovar() {
  try {
    if (!notifPushSuportado() || Notification.permission !== "granted") { if (notifPushSuportado()) notifDiag("arranque sem autorização"); return; }
    var s = await notifSubscricaoAtual(), refeita = false;
    if (!s) { s = await notifNovaSub(); refeita = true; }
    var r = await notifGuardarSub(s);
    notifDiag("arranque", {tinha: !refeita, refeita: refeita, gravada: r, ep: String(s.endpoint).split("/")[2]});
  } catch (e) { notifDiag("arranque falhou", {erro: String(e && e.message || e).slice(0, 160)}); }
}
async function notifAtivarPush() {
  notifDiag("ativar: início");
  if (!notifPushSuportado()) throw new Error(notifIOS() && !notifInstalada() ? "No iPhone, primeiro instale a app: no Safari, botão Partilhar → «Adicionar ao ecrã principal». Depois abra a app pelo ícone e ative aqui." : "Este navegador não recebe notificações push.");
  try {
    var perm = await notifComPrazo(Notification.requestPermission(), 60000, "O telemóvel não respondeu ao pedido de autorização. Tente outra vez.");
    notifDiag("ativar: autorização", {resposta: perm});
    if (perm !== "granted") throw new Error("As notificações estão bloqueadas neste aparelho. Autorize-as nas definições do navegador para o mystationbox e tente de novo.");
    var s = await notifNovaSub();
    var r = await notifGuardarSub(s);
    var depois = await notifSubscricaoAtual();
    notifDiag("ativar: fim", {gravada: r, ep: String(s.endpoint).split("/")[2], confirma: !!depois});
  } catch (e) { notifDiag("ativar falhou", {erro: String(e && e.message || e).slice(0, 160)}); throw e; }
}
async function notifDesativarPush() {
  var s = await notifSubscricaoAtual(); if (!s) return;
  await sb.from("msb_ponto_push").delete().eq("endpoint", s.endpoint); await s.unsubscribe();   // desliga também os lembretes do Ponto neste aparelho
}
async function notifPreferencias() {
  var d = document.createElement("dialog"); d.id = "notifPrefs"; d.className = "avDlg";
  d.innerHTML = "<div class='avDlg-cab'><b>Notificações</b><button class='np-x' value='x' aria-label='Fechar'>✕</button></div><div class='avDlg-corpo'><p class='mut'>A carregar…</p></div>";
  document.body.appendChild(d); d.showModal();
  d.onclose = function () { d.remove(); }; d.querySelector(".np-x").onclick = function () { d.close(); };
  var corpo = d.querySelector(".avDlg-corpo"), adm = notifEuAdmin();
  async function desenhar(msg) {
    var r = await sb.from("msb_notif_prefs").select("tipo,app,push"), P = {};
    (r.data || []).forEach(function (x) { P[x.tipo] = x; });
    var sub = null; try { sub = await notifSubscricaoAtual(); } catch (e) { /* sem service worker */ }
    if (!msg) notifDiag("abriu o ecrã", {inscrito: !!sub});
    var est = !notifPushSuportado() ? (notifIOS() && !notifInstalada() ? "⚠️ No iPhone, as notificações com a app fechada só funcionam com a app instalada: Safari → Partilhar → «Adicionar ao ecrã principal»." : "ℹ️ Este navegador não recebe notificações com a app fechada.")
      : Notification.permission === "denied" ? "❌ Bloqueadas neste aparelho. Autorize nas definições do navegador."
      : sub ? "✅ Ativas neste aparelho (avarias e lembretes do Ponto Digital)." : "⚪ Desligadas neste aparelho.";
    corpo.innerHTML = "<div class='card avPush'><b>📱 Neste aparelho</b><p>" + notifEsc(est) + "</p><div class='bar'>" +
      (notifPushSuportado() && Notification.permission !== "denied" ? (sub ? "<button class='btn' id='npDesl'>Desligar neste aparelho</button><button class='btn' id='npTeste'>Ver um exemplo</button>" : "<button class='btn p' id='npLig'>🔔 Ativar notificações</button>") : "") +
      "</div>" + (msg ? "<p class='" + (msg.ok ? "ok" : "bad") + "'>" + notifEsc(msg.t) + "</p>" : "") + "</div>" +
      "<div class='card'><b>O que quer receber</b><table class='npTab'><thead><tr><th class='l'></th><th>Na app</th><th>No telemóvel</th></tr></thead><tbody>" +
      NOTIF_TIPOS.map(function (t) {
        var p = P[t[0]] || {app: true, push: true}, fixa = t[0] === "critica" && adm;
        return "<tr><td class='l'><b>" + t[1] + "</b><small>" + t[2] + (fixa ? " · sempre ligada para administradores" : "") + "</small></td>" +
          "<td><input type='checkbox' aria-label='" + t[1] + " na app' data-t='" + t[0] + "' data-c='app'" + (p.app || fixa ? " checked" : "") + (fixa ? " disabled" : "") + "></td>" +
          "<td><input type='checkbox' aria-label='" + t[1] + " no telemóvel' data-t='" + t[0] + "' data-c='push'" + (p.push || fixa ? " checked" : "") + (fixa ? " disabled" : "") + "></td></tr>";
      }).join("") + "</tbody></table></div>";
    var lig = corpo.querySelector("#npLig"), desl = corpo.querySelector("#npDesl"), tst = corpo.querySelector("#npTeste");
    if (lig) lig.onclick = async function () { lig.disabled = true; try { await notifAtivarPush(); desenhar({ok: true, t: "Notificações ativas neste aparelho."}); } catch (e) { desenhar({ok: false, t: e.message || falhou(e)}); } };
    if (desl) desl.onclick = async function () { try { await notifDesativarPush(); desenhar({ok: true, t: "Desligadas neste aparelho."}); } catch (e) { desenhar({ok: false, t: falhou(e)}); } };
    if (tst) tst.onclick = async function () { var reg = await navigator.serviceWorker.ready; reg.showNotification("mystationbox · exemplo", {body: "É assim que as avarias vão aparecer.", icon: "icone-192.png", badge: "icone-64.png", tag: "msb-exemplo"}); };
    corpo.querySelectorAll("input[type=checkbox]").forEach(function (c) {
      c.onchange = async function () {
        var linha = {tipo: c.dataset.t, app: corpo.querySelector("[data-t='" + c.dataset.t + "'][data-c='app']").checked, push: corpo.querySelector("[data-t='" + c.dataset.t + "'][data-c='push']").checked};
        var r = await sb.from("msb_notif_prefs").upsert(linha, {onConflict: "user_id,tipo"});
        if (r.error) { c.checked = !c.checked; msbErro(falhou(r.error)); }
      };
    });
  }
  try { await desenhar(); } catch (e) { corpo.innerHTML = "<div class='aviso'>⚠ " + notifEsc(falhou(e)) + "</div>"; }
}
window.notifMontar = notifMontar; window.notifPreferencias = notifPreferencias; window.notifAbrirLink = notifAbrirLink;
