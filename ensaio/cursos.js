/* mystationbox · Formação & Segurança — ecrã do colaborador (fase 2, 28/11/2026; proposta aprovada pelo dono a 27/11/2026).
 * Página «fsc» (Início → Formação): cursos para fazer (com percursos de módulos), lições, teste e certificado; formações feitas.
 * O tempo de formação conta só com o curso aberto e visível (sinal a cada minuto; o servidor nunca conta mais do que o tempo real).
 * O teste é sorteado e corrigido no servidor: as respostas certas só chegam depois de passar.
 * Regras puras em fs_regras.js; base de dados em supabase/migrations/20261128_msb_formacao_sst.sql. */
"use strict";
var FSC = {d: null, at: null, licao: 0, teste: null, resp: {}, res: null, timer: null, ping: 0, pdfs: {}};
var FS_EMPRESA = {pnf: "Porto & Nunes, Lda. · Repsol Penafiel Circular", sto: "Porto João & Nunes, Lda. · Repsol Santo Tirso"};

function fsData(t) { return t ? new Date(String(t).length <= 10 ? t + "T12:00:00" : t).toLocaleDateString("pt-PT", {timeZone: "Europe/Lisbon"}) : ""; }
async function fsRpc(nome, args) { var r = await sb.rpc(nome, args || {}); if (r.error) throw new Error(r.error.message || "Erro"); return r.data; }
function fsMsg(sel, txt, mau) { var m = $(sel); if (m) { m.textContent = txt; m.style.color = mau ? "#B42318" : "#166534"; } }
function fsEstado(e, fora) {
  var c = {por_comecar: ["#DBEAFE", "#1E40AF", "▶"], em_curso: ["#E0E7FF", "#3730A3", "⏳"], teste: ["#FEF3C7", "#92400E", "📝"], concluido: ["#DCFCE7", "#166534", "✅"],
    bloqueado: ["#FEE2E2", "#991B1B", "⛔"], aguarda: ["#F1F5F9", "#475569", "🔒"], anulado: ["#F1F5F9", "#475569", ""]}[e] || ["#eee", "#333", ""];
  if (fora) c = ["#FEE2E2", "#991B1B", "⚠️"];
  return "<span style='background:" + c[0] + ";color:" + c[1] + ";border-radius:8px;padding:3px 8px;font-size:13px;font-weight:600;white-space:nowrap'>" + c[2] + " " +
    esc(fora ? "Fora de prazo" : FS_REGRAS.ESTADOS_ATRIB[e] || e) + "</span>";
}

/* ---------- blocos das lições (também usados na pré-visualização do administrador) ---------- */
function fsBlocosHtml(blocos) {
  return (blocos || []).map(function (b, i) {
    if (b.tipo === "texto") {
      var out = "", lista = [];
      var fecha = function () { if (lista.length) { out += "<ul style='margin:0 0 10px;padding-left:20px;display:grid;gap:6px'>" + lista.join("") + "</ul>"; lista = []; } };
      (b.linhas || String(b.texto || "").split("\n")).forEach(function (l) {
        if (/^•\s*/.test(l)) lista.push("<li>" + esc(l.replace(/^•\s*/, "")) + "</li>"); else { fecha(); if (l.trim()) out += "<p style='margin:0 0 10px'>" + esc(l) + "</p>"; }
      });
      fecha();
      return "<div style='font-size:16px;line-height:1.5'>" + out + "</div>";
    }
    if (b.tipo === "pdf") return "<div class='fsPdf' data-pdf='" + esc(b.caminho) + "' style='border:1px solid var(--bd);border-radius:14px;padding:12px;display:grid;gap:10px'>" +
      "<div style='display:flex;align-items:center;gap:10px'><span style='font-size:26px' aria-hidden='true'>📄</span><b style='flex:1'>" + esc(b.titulo || "Documento") + "</b></div>" +
      "<button class='btn p fsPdfVer' style='min-height:48px'>Ver o documento</button><div class='fsPdfPags pilha8'></div></div>";
    if (b.tipo === "imagem") return "<img data-img='" + esc(b.caminho) + "' alt='" + esc(b.titulo || "") + "' style='width:100%;border-radius:12px'>";
    if (b.tipo === "video") return "<a class='btn' href='" + esc(b.url) + "' target='_blank' rel='noopener' style='min-height:48px;display:flex;align-items:center;justify-content:center;text-decoration:none'>▶ " + esc(b.titulo || "Ver o vídeo") + "</a>";
    if (b.tipo === "aviso") return "<p style='margin:0;background:#FEF3C7;color:#92400E;border-radius:10px;padding:10px 12px'>⚠️ " + esc(b.texto) + "</p>";
    return "";
  }).join("");
}
/* PDF da lição: páginas desenhadas aqui (o telemóvel não abre PDF dentro da app com fiabilidade) */
function fsLigarBlocos(box) {
  box.querySelectorAll(".fsPdf").forEach(function (d) {
    var bt = d.querySelector(".fsPdfVer");
    bt.onclick = async function () {
      bt.disabled = true; bt.textContent = "A abrir…";
      try {
        var u = await sb.storage.from("msb-formacao").createSignedUrl(d.dataset.pdf, 900);
        if (u.error || !u.data) throw new Error("Documento ainda não disponível.");
        await carregarPdfJsCBOS();
        var doc = await pdfjsLib.getDocument({url: u.data.signedUrl, isEvalSupported: false}).promise, alvo = d.querySelector(".fsPdfPags"), larg = Math.min(alvo.clientWidth || 360, 900);
        for (var p = 1; p <= doc.numPages; p++) {
          var pg = await doc.getPage(p), v1 = pg.getViewport({scale: 1}), esc2 = (larg / v1.width) * (window.devicePixelRatio || 1), vp = pg.getViewport({scale: esc2});
          var cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; cv.style.cssText = "width:100%;border-radius:10px;border:1px solid var(--bd)";
          cv.setAttribute("aria-label", "Página " + p + " de " + doc.numPages);
          await pg.render({canvasContext: cv.getContext("2d"), viewport: vp}).promise; alvo.appendChild(cv);
        }
        bt.remove();
        var ec = document.createElement("button"); ec.className = "btn p fsc-ecra-abrir"; ec.textContent = "⛶ Ver em ecrã completo";
        ec.onclick = function () { fsPdfEcra(doc, d.querySelector("b") ? d.querySelector("b").textContent : "Documento"); };
        alvo.parentNode.insertBefore(ec, alvo);
        fsPdfEcra(doc, d.querySelector("b") ? d.querySelector("b").textContent : "Documento");
      } catch (e) { bt.disabled = false; bt.textContent = "Ver o documento"; msbErro(e.message || "Não foi possível abrir o documento."); }
    };
  });
  box.querySelectorAll("[data-img]").forEach(async function (im) {
    var u = await sb.storage.from("msb-formacao").createSignedUrl(im.dataset.img, 900); if (!u.error && u.data) im.src = u.data.signedUrl;
  });
}

/* ecrã completo do documento da lição (pedido do dono, 15/12/2026): cobre a app toda, páginas à largura do ecrã e mais nítidas;
   onde o telemóvel deixa (Android), passa a ecrã completo a sério e roda para o lado (diapositivos). No iPhone fica a cobrir a app:
   basta rodar o telemóvel. Fecha no ✕, na tecla Esc ou no botão «voltar» do telemóvel. */
function fsPdfEcra(doc, titulo) {
  var ov = document.createElement("div"), fechado = false, dpr = window.devicePixelRatio || 1;
  ov.className = "fsc-ecra"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", titulo);
  ov.innerHTML = "<div class='fsc-ecra-barra'><b class='fsc-ecra-tit'>" + esc(titulo) + "</b><span class='fsc-ecra-pag'>1 / " + doc.numPages + "</span>" +
    "<button class='fsc-ecra-x' aria-label='Fechar o ecrã completo'>✕</button></div><div class='fsc-ecra-pags'></div>";
  document.body.appendChild(ov); var antes = document.body.style.overflow; document.body.style.overflow = "hidden";
  var pags = ov.querySelector(".fsc-ecra-pags"), ind = ov.querySelector(".fsc-ecra-pag");
  var fechar = function () {
    if (fechado) return; fechado = true;
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* sem rotação */ }
    try { if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); } catch (e) { /* sem ecrã completo */ }
    window.removeEventListener("keydown", tecla); window.removeEventListener("popstate", fechar);
    ov.remove(); document.body.style.overflow = antes;
    if (history.state && history.state.fscEcra) history.back();
  };
  var tecla = function (ev) { if (ev.key === "Escape") fechar(); };
  ov.querySelector(".fsc-ecra-x").onclick = fechar;
  window.addEventListener("keydown", tecla);
  try { history.pushState({fscEcra: 1}, ""); window.addEventListener("popstate", fechar); } catch (e) { /* sem histórico */ }
  try {
    if (ov.requestFullscreen) ov.requestFullscreen().then(function () {
      try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {}); } catch (e) { /* sem rotação */ }
    }).catch(function () {});
  } catch (e) { /* o iPhone não deixa: fica a cobrir a app */ }
  pags.onscroll = function () {
    var cs = pags.querySelectorAll("canvas"), meio = pags.scrollTop + pags.clientHeight / 2, n = 1;
    cs.forEach(function (c, i) { if (c.offsetTop <= meio) n = i + 1; }); ind.textContent = n + " / " + doc.numPages;
  };
  (async function () {
    var larg = Math.min(Math.max(window.innerWidth, window.innerHeight), 1800);
    for (var p = 1; p <= doc.numPages && !fechado; p++) {
      var pg = await doc.getPage(p), v1 = pg.getViewport({scale: 1}), vp = pg.getViewport({scale: (larg / v1.width) * dpr});
      var cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; cv.setAttribute("aria-label", "Página " + p + " de " + doc.numPages);
      await pg.render({canvasContext: cv.getContext("2d"), viewport: vp}).promise; if (!fechado) pags.appendChild(cv);
    }
  })().catch(function () { /* a página que falhar fica por desenhar */ });
}

/* ---------- lista ---------- */
async function carregarFsc() {
  var box = $("#fscCorpo"); if (!box) return;
  fscParar();
  FSC.at = null; FSC.teste = null; FSC.res = null;
  box.innerHTML = "<section class='card'>A carregar…</section>";
  try { FSC.d = await fsRpc("msb_fs_meu"); } catch (e) { box.innerHTML = "<section class='card'>❌ " + esc(e.message) + "</section>"; return; }
  fscLista();
}
function fscLista() {
  var box = $("#fscCorpo"), D = FSC.d; if (!box) return;
  if (!D.colaborador) { box.innerHTML = "<section class='card'><h2 style='margin:0 0 6px'>🎓 Formação</h2><p class='mut m0'>A sua conta não está ligada a um colaborador. Fale com a gerência.</p></section>"; return; }
  var H = D.horas || {}, feitas = Number(H.feitas) || 0, dev = Number(H.devidas) || 40, pct = Math.min(100, Math.round(feitas * 100 / dev));
  var C = (D.cursos || []), abertos = C.filter(function (c) { return c.estado !== "concluido"; });
  /* percursos juntos; cursos soltos à parte */
  var grupos = [], porPerc = {};
  abertos.forEach(function (c) { if (c.percurso) { if (!porPerc[c.percurso]) { porPerc[c.percurso] = {perc: c.percurso, itens: []}; grupos.push(porPerc[c.percurso]); } } else grupos.push({itens: [c]}); });
  C.forEach(function (c) { if (c.percurso && porPerc[c.percurso]) porPerc[c.percurso].itens.push(c); });
  var linha = function (c) {
    var pode = c.estado !== "aguarda", txt = c.estado === "por_comecar" ? "Começar" : c.estado === "teste" ? "Fazer o teste" : c.estado === "bloqueado" ? "Ver" : "Continuar";
    return "<div style='border:1px solid var(--bd);border-radius:14px;padding:12px;display:grid;gap:8px" + (c.estado === "aguarda" ? ";opacity:.65" : "") + "'>" +
      "<div style='display:flex;justify-content:space-between;gap:8px;align-items:flex-start'><b style='font-size:15px'>" + esc(c.titulo) + "</b>" + fsEstado(c.estado, c.fora_prazo) + "</div>" +
      "<div class='mut f13'>" + esc(FS_REGRAS.horasTxt(c.horas)) + (c.prazo ? " · até " + esc(fsData(c.prazo)) : "") + (c.nota != null ? " · nota " + c.nota + " %" : "") + "</div>" +
      (c.estado === "concluido" ? "" : pode ? "<button class='btn p g' data-abrir='" + c.id + "'>" + txt + "</button>" : "<div class='mut f13'>Abre quando terminar o módulo anterior.</div>") + "</div>";
  };
  var gruposHtml = grupos.map(function (g) {
    if (!g.perc) return linha(g.itens[0]);
    var feitos = g.itens.filter(function (c) { return c.estado === "concluido"; }).length;
    return "<div style='border:2px solid #1A63E8;border-radius:16px;padding:12px;display:grid;gap:10px'><div><b style='font-size:16px'>" + esc(g.perc) + "</b>" +
      "<div class='mut f13'>Percurso de " + g.itens.length + " módulos · " + feitos + " de " + g.itens.length + " feitos</div>" +
      "<div style='height:8px;background:#E2E8F0;border-radius:4px;margin-top:6px'><div style='height:8px;width:" + Math.round(feitos * 100 / g.itens.length) + "%;background:#1A63E8;border-radius:4px'></div></div></div>" +
      g.itens.map(linha).join("") + "</div>";
  }).join("");
  var regs = (D.registos || []).filter(function (r) { return r.estado === "concluida" || r.estado === "por_validar"; });
  box.innerHTML =
    "<section class='card cx18'><h2 class='m0'>🎓 Formação</h2>" +
      "<div style='display:flex;justify-content:space-between;align-items:baseline'><span class='mut'>Horas de formação em " + esc(H.ano || "") + "</span><b style='font-size:18px'>" + esc(String(feitas).replace(".", ",")) + " de " + esc(String(dev).replace(".", ",")) + " h</b></div>" +
      "<div style='height:10px;background:#E2E8F0;border-radius:5px' role='progressbar' aria-valuenow='" + pct + "' aria-valuemin='0' aria-valuemax='100'><div style='height:10px;width:" + pct + "%;background:#0B6B3A;border-radius:5px'></div></div></section>" +
    "<section class='card cx18'><h2 class='m0'>Para fazer" + (abertos.length ? " · " + abertos.length : "") + "</h2>" +
      (gruposHtml || "<p class='mut m0'>✔ Não tem formações por fazer.</p>") + "</section>" +
    "<section class='card' style='display:grid;gap:8px;padding:18px'><h2 class='m0'>As minhas formações</h2>" + (regs.length ? regs.map(function (r) {
      var cor = FS_REGRAS.estadoMatriz(r, null, colHoje(0));
      return "<div style='border-top:1px solid var(--bd);padding-top:8px;display:grid;gap:4px'><div style='display:flex;justify-content:space-between;gap:8px'><b>" + esc(r.titulo) + "</b>" +
        (r.estado === "por_validar" ? "<span class='mut' style='font-size:13px;white-space:nowrap'>⏳ Por validar</span>" : "<span style='white-space:nowrap'>" + FS_REGRAS.CORES_MATRIZ[cor] + "</span>") + "</div>" +
        "<div class='mut f13'>" + esc(fsData(r.data)) + " · " + esc(FS_REGRAS.horasTxt(r.horas)) + (r.validade ? " · válida até " + esc(fsData(r.validade)) : "") + "</div>" +
        (r.modo === "app" && r.codigo ? "<button class='btn g' data-cert='" + r.id + "'>📄 Certificado</button>" : "") + "</div>"; }).join("")
      : "<p class='mut m0'>Ainda não tem formações registadas.</p>") + "</section>";
  box.querySelectorAll("[data-abrir]").forEach(function (b) { b.onclick = function () { fscAbrir(+b.dataset.abrir); }; });
  box.querySelectorAll("[data-cert]").forEach(function (b) { b.onclick = function () { var r = D.registos.find(function (x) { return x.id === +b.dataset.cert; }); fsCertificado(r, D.nome); }; });
}

/* ---------- curso aberto ---------- */
async function fscAbrir(id) {
  var box = $("#fscCorpo"); box.innerHTML = "<section class='card'>A abrir…</section>";
  try { FSC.at = await fsRpc("msb_curso_abrir", {p_atrib: id}); } catch (e) { box.innerHTML = "<section class='card'>❌ " + esc(e.message) + "</section>"; return; }
  FSC.ping = Date.now(); FSC.teste = null; FSC.res = null;
  var L = FSC.at.licoes || [], i = L.findIndex(function (l) { return !l.concluida; });
  FSC.licao = i < 0 ? L.length : i;   // todas vistas: vai para o teste
  fscTempo(); fscDesenhar();
}
/* sinal de tempo, só com a página aberta e visível */
function fscTempo() {
  fscParar();
  FSC.timer = setInterval(async function () {
    if (!FSC.at || PAGINA !== "fsc" || document.visibilityState !== "visible" || FSC.res) return;
    var s = Math.round((Date.now() - FSC.ping) / 1000); FSC.ping = Date.now();
    try { var r = await fsRpc("msb_curso_progresso_marcar", {p_atrib: FSC.at.atribuicao, p_licao: null, p_concluida: false, p_segundos: s}); FSC.at.segundos = r.segundos; fscRelogio(); } catch (e) { /* tenta no próximo minuto */ }
  }, 60000);
}
function fscParar() { if (FSC.timer) clearInterval(FSC.timer); FSC.timer = null; }
function fscRelogio() {
  var e = $("#fscRel"); if (!e || !FSC.at) return;
  var min = Math.floor((FSC.at.segundos || 0) / 60), falta = Math.max(0, (FSC.at.tempo_minimo || 0) - (FSC.at.segundos || 0));
  e.textContent = "⏱ " + min + " min de formação" + (falta > 0 ? " · o teste abre daqui a " + Math.ceil(falta / 60) + " min" : " · teste disponível");
}
function fscCabecalho() {
  var A = FSC.at, L = A.licoes || [], feitas = L.filter(function (l) { return l.concluida; }).length;
  return "<section class='card' style='display:grid;gap:8px;padding:14px 18px'><button class='btn' id='fscVoltar' style='justify-self:start;min-height:40px'>← Voltar</button>" +
    "<h2 class='m0'>" + esc(A.titulo) + "</h2><div class='mut f13'>" + esc(FS_REGRAS.horasTxt(A.horas)) + " · " + feitas + " de " + L.length + " lições · " +
    "nota mínima " + A.nota_minima + " % · tentativas " + A.tentativas_usadas + " de " + A.tentativas + "</div>" +
    "<div style='display:flex;gap:4px'>" + L.map(function (l, i) { return "<span style='flex:1;height:6px;border-radius:3px;background:" + (l.concluida ? "#0B6B3A" : i === FSC.licao ? "#1A63E8" : "#E2E8F0") + "'></span>"; }).join("") +
    "<span style='flex:1;height:6px;border-radius:3px;background:" + (FSC.licao >= L.length ? "#1A63E8" : "#E2E8F0") + "'></span></div>" +
    "<div id='fscRel' class='mut f13'></div></section>";
}
function fscDesenhar() {
  var box = $("#fscCorpo"), A = FSC.at, L = A.licoes || [];
  if (FSC.res) { box.innerHTML = fscResultadoHtml(); fscLigarRes(); return; }
  if (FSC.teste) { box.innerHTML = fscCabecalho() + fscTesteHtml(); fscLigarTeste(); fscRelogio(); return; }
  if (FSC.licao < L.length) {
    var l = L[FSC.licao];
    box.innerHTML = fscCabecalho() + "<section class='card cx18l'><div class='mut f13'>Lição " + (FSC.licao + 1) + " de " + L.length + "</div>" +
      "<h2 class='m0'>" + esc(l.titulo) + "</h2>" + fsBlocosHtml(l.blocos) +
      "<div style='display:flex;gap:8px'>" + (FSC.licao > 0 ? "<button class='btn' id='fscAnt' style='flex:1;min-height:50px'>← Anterior</button>" : "") +
      "<button class='btn p' id='fscSeg' style='flex:2;min-height:50px'>" + (FSC.licao + 1 < L.length ? "Concluir e seguir →" : "Concluir e ir ao teste →") + "</button></div><div id='fscMsg' role='status'></div></section>";
    fsLigarBlocos(box);
  } else {
    var falta = Math.max(0, (A.tempo_minimo || 0) - (A.segundos || 0)), sem = A.tentativas_usadas >= A.tentativas;
    box.innerHTML = fscCabecalho() + "<section class='card' style='display:grid;gap:12px;padding:18px;text-align:center'><div style='font-size:40px' aria-hidden='true'>📝</div><h2 class='m0'>Teste final</h2>" +
      "<p class='m0'>" + A.n_perguntas + " perguntas · precisa de " + A.nota_minima + " % para passar" + (A.tempo_limite_min ? " · " + A.tempo_limite_min + " min" : "") + ".</p>" +
      (sem ? "<p style='margin:0;color:#B42318'>⛔ Sem tentativas. A gerência foi avisada e pode dar-lhe mais uma.</p>"
        : falta > 0 ? "<p style='margin:0;background:#FEF3C7;color:#92400E;border-radius:10px;padding:8px 10px'>O teste abre depois de " + Math.ceil(falta / 60) + " min de formação. Reveja as lições enquanto espera.</p>" : "") +
      "<button class='btn p gg' id='fscIniciar'" + (sem || falta > 0 ? " disabled" : "") + ">Começar o teste</button>" +
      (L.length ? "<button class='btn g' id='fscRever'>Rever as lições</button>" : "") + "<div id='fscMsg' role='status'></div></section>";
  }
  fscRelogio();
  $("#fscVoltar").onclick = function () { fscParar(); carregarFsc(); };
  var ant = $("#fscAnt"); if (ant) ant.onclick = function () { FSC.licao--; fscDesenhar(); window.scrollTo(0, 0); };
  var rev = $("#fscRever"); if (rev) rev.onclick = function () { FSC.licao = 0; fscDesenhar(); window.scrollTo(0, 0); };
  var seg = $("#fscSeg"); if (seg) seg.onclick = async function () {
    seg.disabled = true;
    var s = Math.round((Date.now() - FSC.ping) / 1000); FSC.ping = Date.now();
    try { var r = await fsRpc("msb_curso_progresso_marcar", {p_atrib: A.atribuicao, p_licao: L[FSC.licao].id, p_concluida: true, p_segundos: s}); A.segundos = r.segundos; L[FSC.licao].concluida = true; FSC.licao++; fscDesenhar(); window.scrollTo(0, 0); }
    catch (e) { seg.disabled = false; fsMsg("#fscMsg", "❌ " + e.message, true); }
  };
  var ini = $("#fscIniciar"); if (ini) ini.onclick = async function () {
    ini.disabled = true; ini.textContent = "A preparar…";
    try { FSC.teste = await fsRpc("msb_curso_teste_iniciar", {p_atrib: A.atribuicao}); FSC.resp = {}; fscDesenhar(); window.scrollTo(0, 0); }
    catch (e) { ini.disabled = false; ini.textContent = "Começar o teste"; fsMsg("#fscMsg", "❌ " + e.message, true); }
  };
}

/* ---------- teste ---------- */
function fscTesteHtml() {
  var T = FSC.teste, P = T.perguntas || [];
  return P.map(function (q, n) {
    var esc1 = FSC.resp[q.id] || [], mult = q.tipo === "multipla";
    return "<section class='card cx18'><div class='mut f13'>Pergunta " + (n + 1) + " de " + P.length + (mult ? " · escolha todas as certas" : "") + "</div>" +
      "<b style='font-size:17px;line-height:1.35'>" + esc(q.enunciado) + "</b>" +
      "<div role='" + (mult ? "group" : "radiogroup") + "' style='display:grid;gap:8px'>" + (q.opcoes || []).map(function (o, i) {
        var on = esc1.indexOf(i) >= 0;
        return "<button class='btn' role='" + (mult ? "checkbox" : "radio") + "' aria-checked='" + on + "' data-q='" + q.id + "' data-o='" + i + "' style='min-height:52px;text-align:left;justify-content:flex-start;display:flex;gap:10px;align-items:center;" +
          (on ? "border:2px solid #1A63E8;background:#EAF1FF" : "") + "'><span aria-hidden='true' style='font-size:18px'>" + (mult ? (on ? "☑" : "☐") : (on ? "◉" : "○")) + "</span><span>" + esc(o) + "</span></button>"; }).join("") + "</div></section>";
  }).join("") + "<section class='card' style='display:grid;gap:8px;padding:18px'><button class='btn p gg' id='fscEntregar'>Entregar o teste</button><div id='fscMsg' role='status'></div></section>";
}
function fscLigarTeste() {
  var box = $("#fscCorpo");
  $("#fscVoltar").onclick = async function () { if (await msbConfirma("Sair do teste? As respostas não ficam guardadas, mas o teste continua aberto com as mesmas perguntas.", "Sair do teste")) { fscParar(); carregarFsc(); } };
  box.querySelectorAll("[data-q]").forEach(function (b) { b.onclick = function () {
    var id = b.dataset.q, o = +b.dataset.o, q = FSC.teste.perguntas.find(function (x) { return String(x.id) === id; }), r = FSC.resp[id] || [];
    if (q.tipo === "multipla") r = r.indexOf(o) >= 0 ? r.filter(function (x) { return x !== o; }) : r.concat([o]); else r = [o];
    FSC.resp[id] = r;
    var y = window.scrollY; box.innerHTML = fscCabecalho() + fscTesteHtml(); fscLigarTeste(); fscRelogio(); window.scrollTo(0, y);
  }; });
  $("#fscEntregar").onclick = async function () {
    var P = FSC.teste.perguntas, falta = P.filter(function (q) { return !(FSC.resp[q.id] || []).length; }).length, bt = this;
    if (falta && !(await msbConfirma("Faltam " + falta + " pergunta(s) por responder. Entregar mesmo assim?", "Entregar"))) return;
    bt.disabled = true; bt.textContent = "A corrigir…";
    try { FSC.res = await fsRpc("msb_curso_teste_submeter", {p_tentativa: FSC.teste.tentativa, p_respostas: FSC.resp}); fscDesenhar(); window.scrollTo(0, 0); }
    catch (e) { bt.disabled = false; bt.textContent = "Entregar o teste"; fsMsg("#fscMsg", "❌ " + e.message, true); }
  };
}
function fscResultadoHtml() {
  var R = FSC.res, P = (FSC.teste && FSC.teste.perguntas) || [], err = R.erradas || [];
  var porId = {}; P.forEach(function (q) { porId[q.id] = q; });
  var cor = R.correcao ? {} : null; (R.correcao || []).forEach(function (c) { cor[c.id] = c; });
  return "<section class='card' style='display:grid;gap:10px;padding:22px;text-align:center'>" +
    "<div style='font-size:46px' aria-hidden='true'>" + (R.aprovado ? "🎉" : "📘") + "</div>" +
    "<h2 class='m0'>" + (R.aprovado ? "Passou!" : "Ainda não foi desta") + "</h2>" +
    "<div style='font-size:36px;font-weight:800;color:" + (R.aprovado ? "#0B6B3A" : "#B42318") + "'>" + R.nota + " %</div>" +
    "<div class='mut'>" + R.certas + " de " + R.total + " certas · mínimo " + R.nota_minima + " %</div>" +
    (R.aprovado ? (R.percurso_concluido ? "<p style='margin:0;color:#0B6B3A;font-weight:600'>✔ Concluiu o percurso completo.</p>" : "") +
        "<button class='btn p gg' id='fscCert'>📄 Certificado</button>"
      : (R.tentativas_restantes > 0 ? "<p class='m0'>Tem mais " + R.tentativas_restantes + (R.tentativas_restantes === 1 ? " tentativa" : " tentativas") + ". Reveja as lições e tente de novo.</p>"
        : "<p style='margin:0;color:#B42318'>⛔ Sem tentativas. A gerência foi avisada.</p>")) +
    "<button class='btn g' id='fscFim'>Voltar à Formação</button></section>" +
    (err.length || R.aprovado ? "<section class='card cx18'><h2 class='m0'>" + (R.aprovado ? "Correção" : "A rever") + "</h2>" +
      P.map(function (q) {
        var mal = err.indexOf(q.id) >= 0; if (!R.aprovado && !mal) return "";
        return "<div style='border-top:1px solid var(--bd);padding-top:8px;display:grid;gap:4px'><div>" + (mal ? "❌ " : "✅ ") + esc(q.enunciado) + "</div>" +
          (cor && cor[q.id] ? "<div style='color:#0B6B3A'>Certa: " + esc((cor[q.id].certas_txt || []).join(" · ")) + "</div>" + (cor[q.id].explicacao ? "<div class='mut'>" + esc(cor[q.id].explicacao) + "</div>" : "") : "") + "</div>";
      }).join("") + "</section>" : "");
}
function fscLigarRes() {
  fscParar();
  $("#fscFim").onclick = function () { carregarFsc(); };
  var c = $("#fscCert"); if (c) c.onclick = async function () {
    c.disabled = true;
    try { var D = await fsRpc("msb_fs_meu"); FSC.d = D; var r = (D.registos || []).find(function (x) { return x.id === FSC.res.registo_id; }); if (r) await fsCertificado(r, D.nome); }
    catch (e) { msbErro(e.message); }
    c.disabled = false;
  };
}

/* ---------- certificado de formação (PDF, pdf-lib) ----------
   Opção A escolhida pelo dono a 15/12/2026 («O primeiro... usa a minha rubrica»): faixa azul-escura à esquerda com a marca,
   o selo e o código de verificação; à direita o nome, o curso, um quadro com 6 dados, a entidade formadora e a rubrica do gerente.
   A rubrica e a área vêm de msb_fs_certificado_extra (a rubrica só o administrador lê diretamente). Sem elas, o certificado sai na mesma. */
async function fsCertImg(doc, url) {
  try { var b = new Uint8Array(await (await fetch(url)).arrayBuffer()); return await doc.embedPng(b); } catch (e) { return null; }
}
/* verso: o resumo do curso (lição «Resumo»), um bloco por módulo num percurso; páginas novas se não couber */
function fsCertVerso(doc, res, r, k) {
  var W = 841.89, H = 595.28, L = 232, x0 = L + 60, xr = W - 56, cw = xr - x0, pg, y;
  var txt = function (t, x, yy, s, f, c) { pg.drawText(k.safe(t), {x: x, y: yy, size: s, font: f, color: c}); };
  var parte = function (t, f, s, max) { var pal = k.safe(t).split(/\s+/), ls = [], l = "";
    pal.forEach(function (p) { var n = l ? l + " " + p : p; if (f.widthOfTextAtSize(n, s) > max && l) { ls.push(l); l = p; } else l = n; }); if (l) ls.push(l); return ls; };
  var nova = function () {
    pg = doc.addPage([W, H]);
    pg.drawRectangle({x: 0, y: 0, width: L, height: H, color: k.NAVY}); pg.drawRectangle({x: L, y: 0, width: 5, height: H, color: k.AZ});
    if (k.marca) pg.drawImage(k.marca, {x: 44, y: H - 78, width: 130, height: 130 * k.marca.height / k.marca.width});
    txt(k.esp("CONTEÚDO"), 44, H - 190, 17, k.B, k.BR); txt("da formação", 44, H - 222, 24, k.TI, k.AZC);
    pg.drawLine({start: {x: 44, y: H - 246}, end: {x: 104, y: H - 246}, thickness: 2, color: k.AZ});
    txt(k.esp("CÓDIGO DE VERIFICAÇÃO"), 44, 74, 6.5, k.B, k.AZM); txt(r.codigo || "—", 44, 58, 12, k.B, k.BR);
    txt(k.esp("RESUMO DO CURSO"), x0, H - 92, 8.5, k.B, k.CINZ);
    var st = k.cabe(r.titulo, k.B, 18, cw); txt(r.titulo, x0, H - 120, st, k.B, k.AZ);
    pg.drawLine({start: {x: x0, y: H - 136}, end: {x: xr, y: H - 136}, thickness: 0.7, color: k.LINHA});
    y = H - 166;
  };
  nova();
  res.forEach(function (sec) {
    if (sec.titulo) { if (y < 90) nova(); txt(sec.titulo, x0, y, 11.5, k.B, k.NAVY); y -= 20; }
    sec.linhas.forEach(function (t) {
      var limpo = String(t).replace(/^\s*[•·\-]\s*/, ""), ls = parte(limpo, k.F, 10.5, cw - 18);
      if (y - ls.length * 14 < 70) nova();
      pg.drawCircle({x: x0 + 4, y: y + 3.5, size: 2.2, color: k.AZ});
      ls.forEach(function (l) { txt(l, x0 + 18, y, 10.5, k.F, k.TXT); y -= 14; }); y -= 6;
    });
    y -= 8;
  });
}
async function fsCertificado(r, nome) {
  await carregarPdfLib();
  var ex = {}; try { ex = (await fsRpc("msb_fs_certificado_extra", {p_registo: r.id})) || {}; } catch (e) { /* sem rubrica nem área: segue */ }
  var P = window.PDFLib, doc = await P.PDFDocument.create();
  var F = await doc.embedFont(P.StandardFonts.Helvetica), B = await doc.embedFont(P.StandardFonts.HelveticaBold),
      TB = await doc.embedFont(P.StandardFonts.TimesRomanBold), TI = await doc.embedFont(P.StandardFonts.TimesRomanItalic);
  var cor = function (h) { return P.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255); };
  var NAVY = cor("#0B1F44"), AZ = cor("#1A63E8"), CINZ = cor("#64748B"), TXT = cor("#1E293B"), LINHA = cor("#D6DEEA"), CLARO = cor("#EEF3FB"), BR = cor("#FFFFFF"),
      AZC = cor("#9DB8EE"), AZM = cor("#8FA3C7");
  var W = 841.89, H = 595.28, pg = doc.addPage([W, H]), L = 232;
  var safe = function (t) { return String(t == null ? "" : t).replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•…€]/g, "?"); };
  var esp = function (t) { return safe(t).split("").join(" "); };
  var txt = function (t, x, y, s, f, c, al) { t = safe(t); var w = f.widthOfTextAtSize(t, s); pg.drawText(t, {x: al === "c" ? x - w / 2 : x, y: y, size: s, font: f, color: c}); };
  var cabe = function (t, f, s, max) { t = safe(t); while (f.widthOfTextAtSize(t, s) > max && s > 10) s -= 0.5; return s; };
  var hoje = new Date().toLocaleDateString("pt-PT", {timeZone: "Europe/Lisbon"});
  // faixa da esquerda
  pg.drawRectangle({x: 0, y: 0, width: L, height: H, color: NAVY});
  pg.drawRectangle({x: L, y: 0, width: 5, height: H, color: AZ});
  var marca = await fsCertImg(doc, "marca_clara.png"), icone = await fsCertImg(doc, "icone-192.png");
  if (marca) pg.drawImage(marca, {x: 44, y: H - 78, width: 130, height: 130 * marca.height / marca.width}); else txt("mystationbox", 44, H - 70, 16, B, BR);
  txt(esp("CERTIFICADO"), 44, H - 190, 17, B, BR);
  txt("de formação", 44, H - 222, 24, TI, AZC);
  pg.drawLine({start: {x: 44, y: H - 246}, end: {x: 104, y: H - 246}, thickness: 2, color: AZ});
  txt("Frequência com aproveitamento", 44, H - 268, 10, F, cor("#C7D4EE"));
  pg.drawCircle({x: 116, y: 150, size: 46, borderColor: AZC, borderWidth: 1.6});
  pg.drawCircle({x: 116, y: 150, size: 41, borderColor: AZC, borderWidth: 0.6});
  if (icone) pg.drawImage(icone, {x: 103, y: 142, width: 26, height: 26});
  txt(esp("VERIFICADO"), 116, 124, 5.8, B, AZC, "c");
  txt(esp("CÓDIGO DE VERIFICAÇÃO"), 44, 74, 6.5, B, AZM);
  txt(r.codigo || "—", 44, 58, 12, B, BR);
  txt("Registo n.º " + r.id + "  ·  Emitido a " + hoje, 44, 42, 7.5, F, AZM);
  // conteúdo
  var x0 = L + 60, xr = W - 56, cw = xr - x0, n = nome || "—";
  txt(esp("CERTIFICA-SE QUE"), x0, H - 92, 8.5, B, CINZ);
  txt(n, x0, H - 140, cabe(n, TB, 40, cw), TB, NAVY);
  pg.drawLine({start: {x: x0, y: H - 156}, end: {x: xr, y: H - 156}, thickness: 0.7, color: LINHA});
  txt("concluiu com aproveitamento a ação de formação", x0, H - 184, 12, F, CINZ);
  txt(r.titulo, x0, H - 216, cabe(r.titulo, B, 21, cw), B, AZ);
  var cel = [["ÁREA", ex.area || "Formação interna"], ["MODALIDADE", "Interna · e-learning"], ["DURAÇÃO", FS_REGRAS.horasTxt(r.horas)],
             ["CONCLUÍDA A", fsData(r.data)], ["CLASSIFICAÇÃO", r.nota != null ? r.nota + " %" : "—"], ["VÁLIDA ATÉ", r.validade ? fsData(r.validade) : "Sem prazo"]];
  var gy = H - 262, ch = 46, cl = cw / 3;
  pg.drawRectangle({x: x0, y: gy - ch * 2, width: cw, height: ch * 2, color: CLARO});
  cel.forEach(function (c, i) { var cx = x0 + (i % 3) * cl + 16, cy = gy - Math.floor(i / 3) * ch;
    txt(esp(c[0]), cx, cy - 18, 6.8, B, CINZ); txt(c[1], cx, cy - 35, cabe(c[1], B, 12, cl - 24), B, TXT); });
  pg.drawLine({start: {x: x0, y: gy - ch}, end: {x: xr, y: gy - ch}, thickness: 0.6, color: BR});
  [1, 2].forEach(function (k) { pg.drawLine({start: {x: x0 + k * cl, y: gy - ch * 2 + 8}, end: {x: x0 + k * cl, y: gy - 8}, thickness: 0.6, color: BR}); });
  var emp = (FS_EMPRESA[r.estacao] || "").split(" · "), by = 118;
  txt(esp("ENTIDADE FORMADORA"), x0, by + 40, 6.8, B, CINZ);
  txt(emp[0] || "", x0, by + 22, 11.5, B, TXT); txt(emp[1] || "", x0, by + 7, 10, F, CINZ);
  var sx = xr - 190;
  if (ex.assinatura) { var rub = await fsCertImg(doc, ex.assinatura);
    if (rub) { var rh = 48, rw = rh * rub.width / rub.height; if (rw > 180) { rw = 180; rh = rw * rub.height / rub.width; }
      pg.drawImage(rub, {x: (sx + xr) / 2 - rw / 2, y: by + 12, width: rw, height: rh}); } }
  pg.drawLine({start: {x: sx, y: by + 14}, end: {x: xr, y: by + 14}, thickness: 0.8, color: TXT});
  txt("A Gerência", (sx + xr) / 2, by, 10, F, CINZ, "c");
  var res = (ex.resumo || []).filter(function (x) { return x && x.linhas && x.linhas.length; });
  txt("Formação ministrada e avaliada na plataforma mystationbox. A autenticidade confirma-se com o código de verificação." + (res.length ? " Conteúdo no verso." : ""), x0, 44, 7.5, F, CINZ);
  if (res.length) fsCertVerso(doc, res, r, {F: F, B: B, TI: TI, NAVY: NAVY, AZ: AZ, AZC: AZC, AZM: AZM, CINZ: CINZ, TXT: TXT, LINHA: LINHA, BR: BR, marca: marca, safe: safe, esp: esp, cabe: cabe});
  ptfDescarregar(new Blob([await doc.save()], {type: "application/pdf"}), "certificado-" + String(r.titulo).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) + ".pdf");
}

window.carregarFsc = carregarFsc; window.fsBlocosHtml = fsBlocosHtml; window.fsLigarBlocos = fsLigarBlocos; window.fsCertificado = fsCertificado;
