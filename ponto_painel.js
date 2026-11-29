/* mystationbox · Equipa → Painel do Ponto (fase C do Ponto Digital, 29/11/2026, «segue» do dono). Só administrador.
 * Hoje: ao serviço, ausentes, por entrar, saíram, incompletas, atrasos, por validar e ocorrências por decidir.
 * Mês: horas, tempo a mais (calculado, só conta depois de aprovado no Fecho do mês), atrasos e faltas por colaborador.
 * Lê os mesmos dados da Gestão de Picagens (ptgLer, ptgLinhas); as contas estão em ponto_painel_regras.js.
 * Atualiza sozinho a cada minuto enquanto a página está aberta. */
"use strict";
var PTP = {est: null, d: null, relogio: null, hora: null};

async function carregarPtp(silencioso) {
  var box = $("#ptpCorpo"); if (!box) return;
  if (!ADMIN || window.GESTOR) { box.innerHTML = "<div class='card p14'>Só o administrador vê o Painel do Ponto.</div>"; return; }
  if (PTP.est == null) PTP.est = EST;
  if (!silencioso) box.innerHTML = "<div class='mut'>A carregar…</div>";
  try {
    var hoje = ptgHoje(), F = {de: hoje.slice(0, 8) + "01", ate: hoje};
    var D = await ptgLer(F, hoje);
    PTP.d = {D: D, L: ptgLinhas(D, F), hoje: hoje}; PTP.hora = new Date();
    ptpDesenhar();
  } catch (e) { if (!silencioso) box.innerHTML = "<div class='card msgErr p12'>✖ " + esc(falhouPto(e)) + "</div>"; }
  ptpRelogio();
}

function ptpRelogio() {
  if (PTP.relogio) return;
  PTP.relogio = setInterval(function () {
    if (PAGINA !== "ptp" || !$("#ptpCorpo")) { clearInterval(PTP.relogio); PTP.relogio = null; return; }
    if (document.visibilityState === "visible") carregarPtp(true);
  }, 60000);
}

function ptpDesenhar() {
  var box = $("#ptpCorpo"), X = PTP.d; if (!box || !X) return;
  var est = PTP.est, L = X.L.filter(function (x) { return !est || x.est === est; });
  var H = PONTO_PAINEL.hoje(L.filter(function (x) { return x.dia === X.hoje; }));
  var M = PONTO_PAINEL.mes(L), sem = !Object.keys(X.D.inicio).length;
  var sig = function (e) { return e === "sto" ? "ST" : e === "pnf" ? "PN" : e; };
  var nomes = function (A, extra) {
    return A.length ? "<div class='ptp-nomes'>" + A.map(function (x) {
      return "<button class='ptp-nome' data-c='" + x.cid + "' data-e='" + x.est + "'>" + esc(x.nome) + (est ? "" : " <small>" + sig(x.est) + "</small>") + (extra ? " <small>" + extra(x) + "</small>" : "") + "</button>"; }).join("") + "</div>" : "<p class='mut nota'>Ninguém.</p>";
  };
  var horaE = function (x) { var p = x.R.pares.filter(function (q) { return q.s == null; }).pop(); return p ? "desde " + PONTO.hm(p.e) : ""; };
  var bloco = function (cls, ic, tit, A, extra, txt) {
    return "<section class='ptp-b " + cls + "'><div class='ptp-cab'><span>" + ic + " " + tit + "</span><b>" + A.length + "</b></div>" + (txt || nomes(A, extra)) + "</section>";
  };
  var hh = function (m) { return m ? PONTO.duracao(m) : "—"; };
  var h = "<div class='card p14'><div class='ptp-topo'><h3 class='m0'>Painel do Ponto</h3><div class='ptp-est'>" +
    [["", "As duas"]].concat((ESTS || []).map(function (e) { return [e.id, e.short_name || e.name]; })).map(function (o) {
      return "<button class='mini" + (est === o[0] ? " on" : "") + "' data-est='" + o[0] + "'>" + esc(o[1]) + "</button>"; }).join("") + "</div></div>" +
    "<p class='mut nota'>Hoje, " + ptgSemana(X.hoje) + " " + ptgDataPT(X.hoje) + " · atualizado às " + PTP.hora.toLocaleTimeString("pt-PT", {hour: "2-digit", minute: "2-digit"}) + " (sozinho, a cada minuto).</p></div>";
  if (sem) { box.innerHTML = h + "<div class='card p14'>Ainda não há picagens a sério em nenhuma estação.</div>"; ptpLigar(); return; }
  h += "<div class='ptp-grelha'>" +
    bloco("ok", "🟢", "Ao serviço", H.presentes, horaE) +
    bloco("mau", "❌", "Ausentes", H.ausentes, function (x) { return x.cod; }) +
    bloco("", "🕒", "Ainda por entrar", H.porEntrar, function (x) { return x.cod; }) +
    bloco("", "👋", "Já saíram", H.sairam) +
    bloco("mau", "⛔", "Sem saída", H.incompletas) +
    bloco("at", "⚠️", "Atrasos hoje", H.atrasos, function (x) { return "+" + x.R.atraso + " min"; }) +
    bloco("at", "⏳", "Por validar hoje", H.porValidar) +
    bloco("at", "📝", "Ocorrências por decidir (mês)", {length: M.total.ocorrencias}, null,
      M.total.ocorrencias ? "<button class='lk' id='ptpOc'>Ver na Gestão de Picagens</button>" : "<p class='mut nota'>Nenhuma.</p>") +
    "</div>";
  var T = M.total;
  h += "<div class='card p14'><h3 class='mb4'>Este mês</h3><p class='mut nota'>O tempo a mais é o calculado pelas picagens. Só conta depois de aprovado no Fecho do mês.</p></div>" +
    (M.pessoas.length ? "<div class='sc'><table class='t'><thead><tr><th class='l'>Colaborador</th><th>Dias</th><th>Horas</th><th>Tempo a mais</th><th>Atrasos</th><th>Faltas</th><th>Por validar</th><th>Ocorrências</th></tr></thead><tbody>" +
    M.pessoas.map(function (p) {
      return "<tr><td class='l'><button class='lk ptpNomeT' data-c='" + p.cid + "' data-e=''>" + esc(p.nome) + "</button></td><td>" + p.dias + "</td><td>" + hh(p.trabalhado) + "</td><td>" + hh(p.extra) + "</td><td>" +
        (p.atrasos ? p.atrasos + " (" + p.atrasoMin + " min)" : "—") + "</td><td>" + (p.faltas || "—") + "</td><td>" + (p.porValidar || "—") + "</td><td>" + (p.ocorrencias || "—") + "</td></tr>";
    }).join("") + "</tbody><tfoot><tr><td class='l'><b>Total</b></td><td>" + T.dias + "</td><td><b>" + hh(T.trabalhado) + "</b></td><td>" + hh(T.extra) + "</td><td>" + (T.atrasos ? T.atrasos + " (" + T.atrasoMin + " min)" : "—") +
    "</td><td>" + (T.faltas || "—") + "</td><td>" + (T.porValidar || "—") + "</td><td>" + (T.ocorrencias || "—") + "</td></tr></tfoot></table></div>" : "<div class='card p14 mut'>Sem picagens este mês.</div>") +
    "<div class='bar'><button class='btn p' id='ptpGestao'>Gestão de Picagens</button><button class='btn' id='ptpFecho'>Fecho do mês</button></div>";
  box.innerHTML = h; ptpLigar();
}

function ptpLigar() {
  var box = $("#ptpCorpo");
  box.querySelectorAll("[data-est]").forEach(function (b) { b.onclick = function () { PTP.est = b.dataset.est; ptpDesenhar(); }; });
  // um nome abre a Gestão de Picagens desse colaborador, no mês
  box.querySelectorAll(".ptp-nome,.ptpNomeT").forEach(function (b) { b.onclick = function () {
    var h = ptgHoje(); PTG.f.de = h.slice(0, 8) + "01"; PTG.f.ate = h; PTG.f.colab = b.dataset.c; PTG.f.est = b.dataset.e || PTP.est || ""; PTG.f.estado = ""; ir("ptg"); }; });
  if ($("#ptpOc")) $("#ptpOc").onclick = function () { var h = ptgHoje(); PTG.f.de = h.slice(0, 8) + "01"; PTG.f.ate = h; PTG.f.colab = ""; PTG.f.est = PTP.est || ""; PTG.f.estado = "decidir"; ir("ptg"); };
  if ($("#ptpGestao")) $("#ptpGestao").onclick = function () { ir("ptg"); };
  if ($("#ptpFecho")) $("#ptpFecho").onclick = function () { ir("ptf"); };
}
