/* Contagem de stock gravada no servidor (dono, 29/11/2026).
   - Cada leitura fica no telemóvel e sobe sozinha para o servidor (msb_stock_contagem_gravar) segundos depois; sem rede, fica à espera e sobe quando voltar.
   - Retomar: qualquer telemóvel da estação vê a contagem a meio e continua-a.
   - Uma pessoa de cada vez: se outra pessoa leu há menos de 10 minutos, o Contar avisa quem está a contar e não abre.
   - Ninguém apaga uma contagem a meio: «Nova contagem» só depois de enviada (msb_stock_contagem_nova recusa no servidor).
   O servidor soma as mudanças (não substitui a lista), por isso nada se perde. Usa as variáveis do index.html (cntCounts, cntSent, company, sb…). */
"use strict";
const CS = {pend: [], a: null, t: null, ocupado: false, gravadoEm: null, semRede: false};
const CS_OCUPADO_MIN = 10;   // minutos sem leituras de outra pessoa para se poder continuar

function csKey() { return ckey("stc_count_pend"); }
function csLigado() { return !!(typeof sb !== "undefined" && sb && cloudOn() && multi()); }
function csHora(t) { const d = new Date(t); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
function csDia(t) { const d = new Date(t), h = new Date(); return d.toDateString() === h.toDateString() ? "hoje às " + csHora(t) : d.toLocaleDateString("pt-PT", {day: "2-digit", month: "2-digit"}) + " às " + csHora(t); }
function csMin(a) { return a ? Math.max(0, Math.round((new Date(a.agora) - new Date(a.atualizada_em)) / 60000)) : 0; }
/* a lista do servidor com as mudanças que ainda não subiram por cima */
function csAplicar(base, pend) {
  const c = Object.assign({}, base || {});
  for (const m of pend) {
    const n = m.v != null ? m.v : Math.max(0, (c[m.c] || 0) + m.d);
    if (n > 0) c[m.c] = n; else delete c[m.c];
  }
  return c;
}

/* chamada pelo index.html sempre que a lista muda (leitura, −, +, correção) */
window.cntMudou = function (codigo, d, origem, v) {
  CS.pend.push(v != null ? {c: codigo, v: v, o: origem} : {c: codigo, d: d, o: origem});
  save(csKey(), CS.pend);
  csAgendar(1500); csMostrar();
};
function csAgendar(ms) { clearTimeout(CS.t); CS.t = setTimeout(csGravar, ms); }

async function csGravar() {
  if (!CS.pend.length || !csLigado()) { csMostrar(); return; }
  if (CS.ocupado) { csAgendar(800); return; }
  CS.ocupado = true;
  const k = csKey(), est = company, lote = CS.pend.slice(0, 500);
  try {
    const {data, error} = await sb.rpc("msb_stock_contagem_gravar", {p_estacao: est, p_mudancas: lote});
    if (error) throw error;
    const resto = load(k, []).slice(lote.length); save(k, resto);
    CS.semRede = false;
    if (est === company) {
      CS.pend = resto; CS.a = data; CS.gravadoEm = new Date();
      cntCounts = csAplicar(data.contagem, resto); save(ckey("stc_count"), cntCounts);
      renderCount();
      if (resto.length) csAgendar(300);
    }
  } catch (e) {
    CS.semRede = true; csAgendar(15000);
  } finally { CS.ocupado = false; csMostrar(); }
}

/* ao entrar e ao mudar de loja: o servidor manda; uma contagem que só existia neste telemóvel passa para o servidor */
window.cntServidorAbrir = async function () {
  CS.pend = load(csKey(), []); CS.a = null; CS.gravadoEm = null;
  if (!csLigado()) { csMostrar(); return; }
  const est = company;
  try {
    const {data, error} = await sb.rpc("msb_stock_contagem_atual", {p_estacao: est});
    if (error) throw error;
    if (est !== company) return;
    if (!data) {
      if (Object.keys(cntCounts).length && !cntSent && !CS.pend.length) {
        CS.pend = Object.entries(cntCounts).map(([c, n]) => ({c: c, v: n, o: "telemovel"}));
        save(csKey(), CS.pend);
      }
    } else {
      CS.a = data;
      cntCounts = csAplicar(data.contagem, CS.pend); save(ckey("stc_count"), cntCounts);
      cntSent = data.envios > 0 ? {n: data.envios, at: csHora(data.enviada_em)} : null; save(ckey("stc_count_sent"), cntSent);
    }
    renderCount();
    if (CS.pend.length) csAgendar(200);
  } catch (e) { CS.semRede = true; }
  csMostrar();
};

/* antes de abrir a câmara: uma pessoa de cada vez; traz as leituras mais recentes */
window.cntPodeContar = async function () {
  if (!csLigado()) return true;   // sem rede conta-se na mesma; sobe depois
  try {
    const {data, error} = await sb.rpc("msb_stock_contagem_atual", {p_estacao: company});
    if (error) throw error;
    if (data && data.estado === "em_curso" && data.leituras > 0 && !data.atualizada_eu && csMin(data) < CS_OCUPADO_MIN) {
      const falta = CS_OCUPADO_MIN - csMin(data);
      csAviso("Está " + (data.atualizada_nome || "outra pessoa") + " a contar (última leitura há " + (csMin(data) || "menos de 1") + " min). Só conta uma pessoa de cada vez. Pode continuar a contagem quando terminar, ou daqui a " + falta + " min se parar.");
      return false;
    }
    if (data) { CS.a = data; cntCounts = csAplicar(data.contagem, CS.pend); save(ckey("stc_count"), cntCounts); renderCount(); }
  } catch (e) { /* sem rede: deixa contar */ }
  csMostrar();
  return true;
};

/* depois de «Validar e enviar» correr bem */
window.cntServidorEnviada = async function () {
  if (!csLigado()) return;
  try { await csGravar(); const {data} = await sb.rpc("msb_stock_contagem_enviada", {p_estacao: company}); if (data) CS.a = data; } catch (e) { /* fica por marcar; o envio já seguiu */ }
  csMostrar();
};

/* «Nova contagem»: só depois de enviada */
window.cntServidorNova = async function () {
  if (CS.pend.length) await csGravar();
  if (!csLigado()) return {ok: !Object.keys(cntCounts).length || !!cntSent};
  const {error} = await sb.rpc("msb_stock_contagem_nova", {p_estacao: company});
  if (error) return {ok: false, msg: error.message};
  CS.a = null; save(csKey(), []); CS.pend = [];
  return {ok: true};
};

function csAviso(t) { try { if (window.parent !== window && window.parent.msbAviso) { window.parent.msbAviso(t, true); return; } } catch (_) { /* outra origem */ } alert(t); }

/* a faixa por cima do botão Contar: retomar, quem começou, gravado ou por gravar */
function csMostrar() {
  const el = document.getElementById("cntServ"), btn = document.getElementById("cntStart"), novo = document.getElementById("cntReset");
  if (!el) return;
  const a = CS.a, n = Object.keys(cntCounts).length, h = [];
  if (a && a.leituras > 0) {
    h.push((a.estado === "enviada" ? "✓ <b>Contagem enviada</b>" : "↺ <b>Contagem a meio</b>") + " · começada por " + esc(a.iniciada_nome || "—") + " " + csDia(a.iniciada_em) + " · " + a.leituras + " leituras");
    h.push("Última leitura " + (csMin(a) < 1 ? "agora mesmo" : "há " + csMin(a) + " min") + (a.atualizada_nome ? " (" + esc(a.atualizada_nome) + ")" : "") + (a.estado === "enviada" ? ". Ainda pode corrigir e enviar outra vez." : "."));
  }
  const st = CS.pend.length ? (CS.semRede || !csLigado() ? "⏳ " + CS.pend.length + " mudança(s) por gravar: sobem sozinhas quando houver rede." : "⏳ A gravar…") : CS.gravadoEm ? "✓ Gravado às " + csHora(CS.gravadoEm) : "";
  el.innerHTML = h.map(x => "<div>" + x + "</div>").join("") + (st ? "<div class='csSt" + (CS.pend.length && CS.semRede ? " espera" : "") + "'>" + st + "</div>" : "");
  el.classList.toggle("hidden", !h.length && !st);
  if (btn && !btn.disabled) btn.textContent = n && !cntSent ? "🔍 Continuar a contar" : "🔍 Contar";
  if (novo) novo.disabled = !!n && !cntSent;
  if (novo) novo.title = novo.disabled ? "Uma contagem a meio não se apaga: termine e envie primeiro." : "";
}
window.csMostrar = csMostrar;

window.addEventListener("online", () => csAgendar(100));
setInterval(() => { if (CS.pend.length && !CS.ocupado) csGravar(); }, 30000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && CS.pend.length) csAgendar(100); });
if (typeof currentSession !== "undefined" && currentSession && multi()) cntServidorAbrir();   // a sessão já tinha entrado antes deste ficheiro carregar
