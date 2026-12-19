/* mystationbox · Comunicações Repsol para os funcionários (14/12/2026, desenho aprovado pelo dono com «siga»).
 * O OCTAN AI lê no Espaço Repsol as FlashRede e as Notícias, tirando as de ISP (essas estão na Afixação ISP), e guarda cada
 * comunicado com o texto e os PDF (msb_repsol_com; PDF em msb-originais/rede/comunicados/).
 * Colaborador: Início → Comunicações Repsol, e um aviso depois de picar a entrada enquanto houver comunicados por ler.
 * Cada um carrega em «Li e percebi» (msb_repsol_com_ler); a leitura fica guardada e não se apaga.
 * Administrador: Equipa → Comunicações Repsol, quem já leu e quem falta (msb_repsol_com_quem).
 * Lembretes no telemóvel (comunicado novo; 3 dias sem ler, com aviso ao administrador) feitos na base de dados.
 * Emails úteis da Repsol (14/12/2026): o OCTAN AI traz-os por aprovar (msb_repsol_com_emails); só depois de o administrador
 * carregar em «Aprovar e enviar» viram comunicado (secção «email»).
 * Cada comunicado abre com um resumo sem IA (primeiras frases, ou o escrito pelo administrador) e a imagem da 1.ª página do PDF.
 * Regras em repsol_com_regras.js. Usa do index.html: sb, EST, ESTS, esc, status, falhou, ADMIN; de lucro.js: carregarPdfJsCBOS. */
"use strict";
var RC = {coms: [], lidos: {}, filtro: "porler", aberto: false, uid: null};

function rcCss() {
  if (document.getElementById("rcCss")) return;
  var s = document.createElement("style"); s.id = "rcCss";
  s.textContent = ".rc-ov{position:fixed;inset:0;z-index:9000;background:#F3F6FB;overflow-y:auto;-webkit-overflow-scrolling:touch}" +
    ".rc-cx{max-width:560px;margin:0 auto;padding:max(16px,env(safe-area-inset-top)) 16px 28px;display:grid;gap:12px}" +
    ".rc-ov h2{margin:0;font-size:26px;line-height:1.15}" +
    ".rc-card{background:#fff;border-radius:18px;padding:14px 16px;box-shadow:0 2px 10px rgba(20,33,61,.08);display:grid;gap:8px}" +
    ".rc-card button.rc-tit{all:unset;cursor:pointer;font-size:17px;font-weight:700;line-height:1.3;color:#14213D}" +
    ".rc-card button.rc-tit:focus-visible{outline:2px solid #1A63E8;outline-offset:2px}" +
    ".rc-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px;color:#4A5670}" +
    ".rc-sec{border-radius:6px;padding:2px 8px;font-weight:700;font-size:12px}.rc-flashrede{background:#FFE8D6;color:#8A3A00}.rc-noticias{background:#E3ECFD;color:#0E3C8C}" +
    ".rc-est{margin-left:auto;font-weight:700}.rc-porler{color:#B3261E}.rc-lido{color:#146C34}.rc-consulta{color:#4A5670}" +
    ".rc-b{min-height:48px;border-radius:12px;font-size:16px;font-weight:600;cursor:pointer;font-family:inherit;border:0;background:#1A63E8;color:#fff;padding:0 16px}" +
    ".rc-b.rc-sec2{background:#fff;color:#14213D;border:1.5px solid #C9D3E6}" +
    ".rc-fil{display:flex;gap:8px;flex-wrap:wrap}.rc-fil button{min-height:44px;padding:0 16px;border-radius:22px;border:1px solid #C9D3E6;background:#fff;font:600 15px inherit;cursor:pointer;color:#14213D}" +
    ".rc-fil button.on{background:#0B3D91;border-color:#0B3D91;color:#fff}" +
    ".rc-txt{white-space:pre-line;font-size:16px;line-height:1.55;background:#fff;border-radius:14px;padding:14px}" +
    ".rc-pdfs{display:grid;gap:8px}.rc-ok{background:#E7F6EC;color:#146C34;font-weight:600;border-radius:12px;padding:10px 14px}" +
    ".rc-q th,.rc-q td{white-space:nowrap}.rc-q td.l{white-space:normal;min-width:220px}" +
    ".rc-email{background:#E2F3E8;color:#14532D}" +
    ".rc-res{background:#fff;border-radius:18px;padding:16px;display:grid;gap:10px}.rc-res-t{font-size:13px;font-weight:700;color:#1A63E8;letter-spacing:.04em}" +
    ".rc-res ul{margin:0;padding-left:20px;display:grid;gap:8px;font-size:16px;line-height:1.45}" +
    ".rc-pag{background:#fff;border-radius:18px;padding:12px;display:grid;gap:8px}.rc-pag canvas,.rc-pag img{width:100%;border-radius:10px;border:1px solid #E3E8F2;display:block}" +
    ".rc-pag button.rc-ver{all:unset;cursor:pointer;display:block}.rc-pag button.rc-ver:focus-visible{outline:2px solid #1A63E8;outline-offset:2px}" +
    ".rc-mais summary{cursor:pointer;font-weight:600;min-height:44px;display:flex;align-items:center}" +
    ".rc-ed{display:grid;gap:8px}.rc-ed textarea,.rc-ed input{width:100%;box-sizing:border-box;font:16px inherit;padding:10px;border-radius:10px;border:1px solid #C9D3E6}" +
    ".rc-dec{display:flex;gap:8px;flex-wrap:wrap}.rc-dec .rc-b{flex:1 1 180px}";
  document.head.appendChild(s);
}
function rcFalhou(e) { var m = falhou(e); return /msb_repsol_com|does not exist|schema cache|42P01|42883|PGRST20/i.test(m + " " + (e && e.code || "")) ? "As Comunicações Repsol ainda não estão ativas na base de dados." : m; }
function rcHora(t) { if (!t) return ""; var d = new Date(t); return d.toLocaleDateString("pt-PT", {timeZone: "Europe/Lisbon", day: "2-digit", month: "2-digit"}) + " " + d.toLocaleTimeString("pt-PT", {timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit"}); }
function rcMeta(c, estado) {
  var E = {porler: "Por ler", lido: "✅ Lido", consulta: "Consulta"};
  return "<div class='rc-meta'><span class='rc-sec rc-" + esc(c.seccao) + "'>" + esc(RCOM.seccao(c.seccao)) + "</span><span>" + esc(RCOM.dataPt(c.data)) + "</span>" +
    (estado ? "<span class='rc-est rc-" + estado + "'>" + E[estado] + "</span>" : "") + "</div>";
}
async function rcUid() {
  if (RC.uid) return RC.uid;
  var u = await sb.auth.getUser(); RC.uid = u.data && u.data.user && u.data.user.id; return RC.uid;
}
async function rcCarregar() {
  var uid = await rcUid();
  var q = await Promise.all([
    sb.from("msb_repsol_com").select("id,seccao,titulo,data,obrigatorio").order("data", {ascending: false}).order("id", {ascending: false}).limit(80),
    sb.from("msb_repsol_com_lidos").select("com_id,lido_em").eq("user_id", uid)
  ]);
  q.forEach(function (x) { if (x.error) throw x.error; });
  RC.coms = q[0].data || []; RC.lidos = RCOM.mapaLidos(q[1].data);
}

/* ---------- Colaborador: Início → Comunicações Repsol ---------- */
async function carregarRcm() {
  var box = document.getElementById("rcmCorpo"); if (!box) return;
  rcCss(); box.innerHTML = "<div class='mut'>A carregar…</div>";
  try { await rcCarregar(); } catch (e) { box.innerHTML = "<div class='aviso'>⚠ " + esc(rcFalhou(e)) + "</div>"; return; }
  if (RC.filtro === "porler" && !RCOM.porLer(RC.coms, RC.lidos).length) RC.filtro = "todos";
  rcDesenharLista();
}
function rcDesenharLista() {
  var box = document.getElementById("rcmCorpo"); if (!box) return;
  var n = RCOM.porLer(RC.coms, RC.lidos).length, L = RCOM.filtrar(RC.coms, RC.lidos, RC.filtro);
  var F = [["porler", "Por ler · " + n], ["todos", "Todos"], ["flashrede", "FlashRede"], ["noticias", "Notícias"]];
  if (RC.coms.some(function (c) { return c.seccao === "email"; })) F.push(["email", "Emails"]);
  box.innerHTML = "<div class='pilha14'><div class='rc-fil'>" + F.map(function (f) { return "<button data-rc-f='" + f[0] + "'" + (RC.filtro === f[0] ? " class='on' aria-pressed='true'" : " aria-pressed='false'") + ">" + esc(f[1]) + "</button>"; }).join("") + "</div>" +
    (L.length ? L.map(function (c) { return "<div class='rc-card'>" + rcMeta(c, RCOM.estado(c, RC.lidos)) + "<button class='rc-tit' data-rc-abrir='" + c.id + "'>" + esc(c.titulo) + "</button></div>"; }).join("")
      : "<p class='mut m0'>" + (RC.filtro === "porler" ? "Não tem comunicados por ler. 👍" : "Ainda não há comunicados.") + "</p>") +
    "<p class='mut nota m0'>Chegam do Espaço Repsol e dos emails da Repsol aprovados pelo gerente. Os de ISP estão na Afixação ISP.</p></div>";
  box.querySelectorAll("[data-rc-f]").forEach(function (b) { b.onclick = function () { RC.filtro = b.dataset.rcF; rcDesenharLista(); }; });
  box.querySelectorAll("[data-rc-abrir]").forEach(function (b) { b.onclick = function () { rcAbrir(+b.dataset.rcAbrir); }; });
}

/* ---------- Ficha de um comunicado: resumo, imagem da 1.ª página, documentos e «Li e percebi» ---------- */
// Resumo sem IA (dono, 14/12/2026): o escrito pelo gerente ou as primeiras frases do texto; se o texto não servir, as do PDF.
// A 1.ª página do PDF desenha-se no telemóvel com o pdf.js que a app já usa (carregarPdfJsCBOS, em lucro.js).
async function rcUrl(caminho) { var r = await sb.storage.from("msb-originais").createSignedUrl(caminho, 900); if (r.error) throw r.error; return r.data.signedUrl; }
async function rcPrimeiraPagina(caminho, alvo) {
  await carregarPdfJsCBOS();
  var doc = await pdfjsLib.getDocument({url: await rcUrl(caminho), isEvalSupported: false}).promise, pg = await doc.getPage(1);
  var larg = Math.min(alvo.clientWidth || 360, 900), v1 = pg.getViewport({scale: 1}), vp = pg.getViewport({scale: (larg / v1.width) * (window.devicePixelRatio || 1)});
  var cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
  await pg.render({canvasContext: cv.getContext("2d"), viewport: vp}).promise;
  var tc = await pg.getTextContent();
  return {canvas: cv, paginas: doc.numPages, texto: tc.items.map(function (i) { return i.str + (i.hasEOL ? "\n" : " "); }).join("")};
}
function rcResumoHtml(L) { return L.length ? "<div class='rc-res-t'>EM RESUMO</div><ul>" + L.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : ""; }
async function rcAbrir(id, depois) {
  rcCss();
  var ov = document.createElement("div"); ov.className = "rc-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Comunicado Repsol");
  ov.innerHTML = "<div class='rc-cx'><div class='mut'>A abrir…</div></div>";
  document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
  var fechar = function () { ov.remove(); if (!document.querySelector(".rc-ov")) document.documentElement.style.overflow = ""; if (depois) depois(); };
  try {
    var r = await sb.from("msb_repsol_com").select("id,seccao,titulo,data,obrigatorio,texto,ficheiros,resumo").eq("id", id).single();
    if (r.error) throw r.error;
    if (!RC.uid) await rcUid();
    if (!Object.keys(RC.lidos).length) { var l = await sb.from("msb_repsol_com_lidos").select("com_id,lido_em").eq("user_id", RC.uid); if (!l.error) RC.lidos = RCOM.mapaLidos(l.data); }
    var c = r.data, fic = c.ficheiros || [], imgs = fic.filter(RCOM.e_imagem), pdfs = fic.filter(function (f) { return !RCOM.e_imagem(f); });
    var res = RCOM.resumoDe(c);
    ov.innerHTML = "<div class='rc-cx'><button class='rc-b rc-sec2' data-rc-fechar style='justify-self:start'>← Voltar</button><div id='rcMeta'></div>" +
      "<h2>" + esc(c.titulo) + "</h2>" +
      "<div class='rc-res' id='rcRes'" + (res.length ? "" : " hidden") + ">" + rcResumoHtml(res) + "</div>" +
      (ADMIN ? "<details class='rc-mais'><summary>✏️ Escrever outro resumo</summary><div class='rc-ed'><textarea id='rcResEd' rows='4' maxlength='1000' aria-label='Resumo, uma frase por linha'>" + esc(c.resumo || "") + "</textarea>" +
        "<p class='mut nota m0'>Uma frase por linha. Vazio = resumo automático.</p><button class='rc-b' id='rcResGuardar'>Guardar resumo</button></div></details>" : "") +
      imgs.map(function (f, i) { return "<div class='rc-pag'><img alt='" + esc(f.nome || "Imagem") + "' data-rc-img='" + i + "'></div>"; }).join("") +
      (pdfs.length ? "<div class='rc-pag' id='rcPag'><div class='rc-res-t'>DOCUMENTO DA REPSOL · PÁGINA 1</div><div class='mut'>A preparar a imagem…</div></div>" : "") +
      (pdfs.length ? "<div class='rc-pdfs'>" + pdfs.map(function (f, i) { return "<button class='rc-b rc-sec2' data-rc-pdf='" + i + "'>📄 Abrir " + esc(f.nome || "PDF") + "</button>"; }).join("") + "</div>" : "") +
      (c.texto && RCOM.resumoAuto(c.texto, 1, c.titulo).length ? "<details class='rc-mais'><summary>Ver o texto completo</summary><div class='rc-txt'>" + esc(c.texto) + "</div></details>" : "") +
      (!res.length && !fic.length && !c.texto ? "<p class='mut m0'>Este comunicado não trouxe texto nem documentos. Veja-o no Espaço Repsol ou fale com o gerente.</p>" : "") +
      "<div id='rcAcao' class='pilha'></div></div>";
    ov.querySelectorAll("[data-rc-fechar]").forEach(function (b) { b.onclick = fechar; });
    ov.querySelectorAll("[data-rc-pdf]").forEach(function (b) { b.onclick = function () { rcPdf(pdfs[+b.dataset.rcPdf].original, b); }; });
    imgs.forEach(function (f, i) { rcUrl(f.original).then(function (u) { var im = ov.querySelector("[data-rc-img='" + i + "']"); if (im) im.src = u; }).catch(function () {}); });
    var ed = ov.querySelector("#rcResGuardar");
    if (ed) ed.onclick = async function () {
      ed.disabled = true;
      var t = ov.querySelector("#rcResEd").value, x = await sb.rpc("msb_repsol_com_resumo", {p_id: c.id, p_resumo: t});
      ed.disabled = false;
      if (x.error) { status(false, "⚠ " + rcFalhou(x.error)); return; }
      c.resumo = t.trim() || null; res = RCOM.resumoDe(c);
      var box = ov.querySelector("#rcRes"); box.innerHTML = rcResumoHtml(res); box.hidden = !res.length; status(true, "✔ Resumo guardado");
    };
    var acao = function () {
      ov.querySelector("#rcMeta").innerHTML = rcMeta(c, RCOM.estado(c, RC.lidos));
      var a = ov.querySelector("#rcAcao");
      a.innerHTML = RC.lidos[c.id] ? "<div class='rc-ok'>✔ Leu às " + esc(rcHora(RC.lidos[c.id])) + "</div><button class='rc-b' data-rc-fechar>Continuar</button>"
        : ADMIN ? "<button class='rc-b' data-rc-fechar>Fechar</button>" : "<button class='rc-b' id='rcLi'>Li e percebi</button>";
      a.querySelectorAll("[data-rc-fechar]").forEach(function (b) { b.onclick = fechar; });
      var li = a.querySelector("#rcLi");
      if (li) li.onclick = async function () {
        li.disabled = true; li.textContent = "A guardar…";
        var x = await sb.rpc("msb_repsol_com_ler", {p_id: c.id, p_estacao: EST});
        if (x.error) { li.disabled = false; li.textContent = "Li e percebi"; status(false, "⚠ " + rcFalhou(x.error)); return; }
        RC.lidos[c.id] = new Date().toISOString(); acao();
        if (document.getElementById("rcmCorpo")) rcDesenharLista();
      };
    };
    acao(); ov.scrollTop = 0;
    if (pdfs.length) {
      var pag = ov.querySelector("#rcPag");
      try {
        var p1 = await rcPrimeiraPagina(pdfs[0].original, pag);
        var bt = document.createElement("button"); bt.className = "rc-ver"; bt.setAttribute("aria-label", "Abrir o documento completo");
        p1.canvas.setAttribute("role", "img"); p1.canvas.setAttribute("aria-label", "Página 1 de " + p1.paginas + " do documento da Repsol");
        bt.appendChild(p1.canvas); bt.onclick = function () { rcPdf(pdfs[0].original, bt); };
        pag.innerHTML = "<div class='rc-res-t'>DOCUMENTO DA REPSOL · PÁGINA 1" + (p1.paginas > 1 ? " DE " + p1.paginas : "") + "</div>";
        pag.appendChild(bt);
        pag.insertAdjacentHTML("beforeend", "<div class='mut nota' style='text-align:center'>Toque na imagem para ver o documento completo</div>");
        if (!res.length) {
          res = RCOM.resumoAuto(RCOM.juntarLinhas(p1.texto), 3, c.titulo);
          var box = ov.querySelector("#rcRes"); box.innerHTML = rcResumoHtml(res); box.hidden = !res.length;
        }
      } catch (e) { pag.hidden = true; }
    }
  } catch (e) { ov.innerHTML = "<div class='rc-cx'><div class='aviso'>⚠ " + esc(rcFalhou(e)) + "</div><button class='rc-b' data-rc-fechar>Fechar</button></div>"; ov.querySelector("[data-rc-fechar]").onclick = fechar; }
}
// abre o PDF numa janela nova (aberta já no toque, para o telemóvel não a bloquear)
async function rcPdf(caminho, b) {
  var w = window.open("", "_blank"); b.disabled = true;
  try {
    var r = await sb.storage.from("msb-originais").createSignedUrl(caminho, 600);
    if (r.error) throw r.error;
    if (w) w.location = r.data.signedUrl; else location.href = r.data.signedUrl;
  } catch (e) { if (w) w.close(); status(false, "⚠ " + falhou(e)); }
  b.disabled = false;
}

/* ---------- Aviso depois de picar a entrada (enquanto houver comunicados por ler) ---------- */
async function rcVerificar() {
  if (RC.aberto || !window.sb || ADMIN) return;
  for (var i = 0; i < 400 && window.ISP && ISP.aberto; i++) await new Promise(function (ok) { setTimeout(ok, 1500); });   // primeiro a confirmação do ISP
  var r = await sb.rpc("msb_repsol_com_pendentes");
  if (r.error || !r.data || !r.data.length || RC.aberto) return;
  RC.aberto = true; rcCss();
  var ov = document.createElement("div"); ov.className = "rc-ov"; ov.id = "rcOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Comunicados Repsol por ler");
  document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
  var L = r.data;
  var fechar = function () { ov.remove(); document.documentElement.style.overflow = ""; RC.aberto = false; };
  var desenhar = async function () {
    var p = await sb.rpc("msb_repsol_com_pendentes"); if (!p.error) L = p.data || [];
    if (!L.length) {
      ov.innerHTML = "<div class='rc-cx' style='min-height:80vh;align-content:center;text-align:center'><div style='font-size:56px'>✅</div><h2>Obrigado</h2><p class='m0'>Leu todos os comunicados da Repsol.</p><button class='rc-b' id='rcFim'>Continuar</button></div>";
      ov.querySelector("#rcFim").onclick = fechar; return;
    }
    ov.innerHTML = "<div class='rc-cx'><h2>" + (L.length === 1 ? "Tem 1 comunicado da Repsol por ler" : "Tem " + L.length + " comunicados da Repsol por ler") + "</h2>" +
      "<p class='m0'>Abra cada um e carregue em «Li e percebi». Este aviso volta em cada entrada até ler tudo.</p>" +
      L.map(function (c) { return "<div class='rc-card'>" + rcMeta(c) + "<button class='rc-tit' data-rc-abrir='" + c.id + "'>" + esc(c.titulo) + "</button><button class='rc-b' data-rc-abrir='" + c.id + "'>Abrir comunicado</button></div>"; }).join("") +
      "<button class='rc-b rc-sec2' id='rcDepois'>Ler mais tarde</button></div>";
    ov.querySelectorAll("[data-rc-abrir]").forEach(function (b) { b.onclick = function () { rcAbrir(+b.dataset.rcAbrir, desenhar); }; });
    ov.querySelector("#rcDepois").onclick = fechar;
  };
  desenhar();
}

/* ---------- Administrador: Equipa → Comunicações Repsol ---------- */
async function carregarRca() {
  var box = document.getElementById("rcaCorpo"); if (!box) return;
  rcCss(); box.innerHTML = "<div class='mut'>A carregar…</div>";
  var est = EST;
  try {
    var q = await Promise.all([
      sb.from("msb_repsol_com").select("id,seccao,titulo,data,obrigatorio,criado_em").order("data", {ascending: false}).order("id", {ascending: false}).limit(80),
      sb.rpc("msb_repsol_com_quem", {p_estacao: est}),
      sb.from("msb_repsol_com_emails").select("id,estacao,de_nome,remetente,assunto,dia,texto,ficheiros").eq("estado", "por_aprovar").order("dia", {ascending: false}).order("id", {ascending: false}).limit(30)
    ]);
    q.forEach(function (x) { if (x.error) throw x.error; });
    if (est !== EST) return;
    var C = q[0].data || [], P = q[1].data.pessoas || [], Q = RCOM.quadro(C, P, q[1].data.lidos), falta = RCOM.totalEmFalta(Q);
    var nomeEst = ((window.ESTS || []).find(function (x) { return x.id === est; }) || {}).short_name || est;
    var E = q[2].data || [];
    var h = rcEmailsHtml(E) + "<section class='card cx18'><h3 class='m0'>" + (falta ? falta + (falta === 1 ? " leitura em falta" : " leituras em falta") : "Toda a gente leu") + " · " + esc(nomeEst) + "</h3>" +
      "<p class='mut nota m0'>✅ leu (dia e hora) · ❌ por ler. Quem não ler em 3 dias recebe um lembrete e o administrador recebe a lista no sino.</p>" +
      (Q.length && P.length ? "<div class='sc'><table class='t rc-q'><thead><tr><th class='l'>Comunicado</th><th>Publicado</th>" + P.map(function (p) { return "<th>" + esc(p.nome) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        Q.map(function (r) { return "<tr><td class='l'><button class='lk' data-rc-abrir='" + r.com.id + "'>" + esc(r.com.titulo) + "</button></td><td>" + esc(RCOM.dataPt(r.com.data)) + "</td>" +
          r.cel.map(function (x) { return "<td>" + (x ? "✅ " + esc(rcHora(x)) : "❌") + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>"
        : "<p class='mut m0'>" + (P.length ? "Ainda não chegou nenhum comunicado para ler." : "Esta estação ainda não tem funcionários com conta na app.") + "</p>") + "</section>" +
      "<section class='card cx18'><h3 class='m0'>Todos os comunicados</h3>" + (C.length ? C.map(function (c) { return "<div class='rc-card'>" + rcMeta(c, c.obrigatorio ? "" : "consulta") + "<button class='rc-tit' data-rc-abrir='" + c.id + "'>" + esc(c.titulo) + "</button></div>"; }).join("")
        : "<p class='mut m0'>O OCTAN AI ainda não trouxe comunicados do Espaço Repsol.</p>") + "</section>";
    box.innerHTML = h;
    box.querySelectorAll("[data-rc-abrir]").forEach(function (b) { b.onclick = function () { rcAbrir(+b.dataset.rcAbrir); }; });
    rcLigarEmails(box, E);
  } catch (e) { box.innerHTML = "<section class='card'><p class='bad m0'>✖ " + esc(rcFalhou(e)) + "</p></section>"; }
}

/* ---------- Administrador: emails da Repsol por aprovar (14/12/2026) ----------
 * O OCTAN AI traz das duas caixas os emails úteis de @repsol.com (sem ISP, FlashRede, faturas, preços nem publicidade).
 * Só chegam aos funcionários depois de «Aprovar e enviar» (msb_repsol_com_email_decidir); o recusado fica guardado. */
var RCE_NOME = {sto: "Santo Tirso", pnf: "Penafiel"};
function rcEmailsHtml(E) {
  if (!E.length) return "";
  return "<section class='card cx18'><h3 class='m0'>" + (E.length === 1 ? "1 email da Repsol à espera da sua decisão" : E.length + " emails da Repsol à espera da sua decisão") + "</h3>" +
    "<p class='mut nota m0'>Só chegam aos funcionários os que aprovar. Os recusados não voltam a aparecer.</p>" +
    E.map(function (e) {
      var res = RCOM.resumoAuto(e.texto, 1, e.assunto), n = (e.ficheiros || []).length;
      return "<div class='rc-card'><div class='rc-meta'><span>" + esc(RCOM.dataPt(e.dia)) + "</span><span>" + esc(e.de_nome || e.remetente) + "</span><span>" + esc(RCE_NOME[e.estacao] || e.estacao) + "</span></div>" +
        "<button class='rc-tit' data-rc-email='" + e.id + "'>" + esc(e.assunto) + "</button>" +
        (res.length ? "<div class='mut'>" + esc(RCOM.resumo(res[0], 180)) + "</div>" : "") + (n ? "<div class='mut nota'>📎 " + n + (n === 1 ? " anexo" : " anexos") + "</div>" : "") +
        "<div class='rc-dec'><button class='rc-b' data-rc-email='" + e.id + "'>Ver e aprovar</button><button class='rc-b rc-sec2' data-rc-recusar='" + e.id + "'>❌ Recusar</button></div></div>";
    }).join("") + "</section>";
}
function rcLigarEmails(box, E) {
  box.querySelectorAll("[data-rc-email]").forEach(function (b) { b.onclick = function () { rcEmail(E.find(function (e) { return e.id === +b.dataset.rcEmail; })); }; });
  box.querySelectorAll("[data-rc-recusar]").forEach(function (b) { b.onclick = function () { rcDecidir(+b.dataset.rcRecusar, false, null, null, b); }; });
}
async function rcDecidir(id, aprovar, titulo, resumo, b) {
  if (b) b.disabled = true;
  var x = await sb.rpc("msb_repsol_com_email_decidir", {p_id: id, p_aprovar: aprovar, p_titulo: titulo, p_resumo: resumo});
  if (b) b.disabled = false;
  if (x.error) { status(false, "⚠ " + rcFalhou(x.error)); return false; }
  status(true, aprovar ? "✔ Enviado aos funcionários" : "✔ Recusado");
  carregarRca();
  return true;
}
// ficha do email: título e resumo que os funcionários vão ver (editáveis), imagens, 1.ª página do PDF e o texto completo
async function rcEmail(e) {
  if (!e) return;
  rcCss();
  var fic = e.ficheiros || [], imgs = fic.filter(RCOM.e_imagem), pdfs = fic.filter(function (f) { return !RCOM.e_imagem(f); });
  var res = RCOM.resumoAuto(e.texto, 3, e.assunto);
  var ov = document.createElement("div"); ov.className = "rc-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Email da Repsol por aprovar");
  ov.innerHTML = "<div class='rc-cx'><button class='rc-b rc-sec2' data-rc-fechar style='justify-self:start'>← Voltar</button>" +
    "<div class='rc-meta'><span class='rc-sec rc-email'>Email Repsol</span><span>" + esc(RCOM.dataPt(e.dia)) + "</span><span>" + esc(e.de_nome || e.remetente) + "</span><span>" + esc(RCE_NOME[e.estacao] || e.estacao) + "</span></div>" +
    "<div class='rc-ed'><label for='rceTit'><b>Título para os funcionários</b></label><input id='rceTit' maxlength='300' value='" + esc(e.assunto) + "'>" +
    "<label for='rceRes'><b>Resumo</b> <span class='mut'>(uma frase por linha; vazio = automático)</span></label><textarea id='rceRes' rows='5' maxlength='1000'>" + esc(res.join("\n")) + "</textarea></div>" +
    imgs.map(function (f, i) { return "<div class='rc-pag'><img alt='" + esc(f.nome || "Imagem") + "' data-rce-img='" + i + "'></div>"; }).join("") +
    (pdfs.length ? "<div class='rc-pag' id='rcePag'><div class='rc-res-t'>PDF · PÁGINA 1</div><div class='mut'>A preparar a imagem…</div></div>" : "") +
    (pdfs.length ? "<div class='rc-pdfs'>" + pdfs.map(function (f, i) { return "<button class='rc-b rc-sec2' data-rce-pdf='" + i + "'>📄 Abrir " + esc(f.nome || "PDF") + "</button>"; }).join("") + "</div>" : "") +
    (e.texto ? "<details class='rc-mais' open><summary>Texto do email</summary><div class='rc-txt'>" + esc(e.texto) + "</div></details>" : "") +
    "<div class='rc-dec'><button class='rc-b' id='rceSim'>✅ Aprovar e enviar</button><button class='rc-b rc-sec2' id='rceNao'>❌ Recusar</button></div></div>";
  document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
  var fechar = function () { ov.remove(); if (!document.querySelector(".rc-ov")) document.documentElement.style.overflow = ""; };
  ov.querySelector("[data-rc-fechar]").onclick = fechar;
  ov.querySelectorAll("[data-rce-pdf]").forEach(function (b) { b.onclick = function () { rcPdf(pdfs[+b.dataset.rcePdf].original, b); }; });
  imgs.forEach(function (f, i) { rcUrl(f.original).then(function (u) { var im = ov.querySelector("[data-rce-img='" + i + "']"); if (im) im.src = u; }).catch(function () {}); });
  ov.querySelector("#rceSim").onclick = async function () {
    var r = ov.querySelector("#rceRes").value.trim();
    // só guarda resumo próprio se o gerente o mudou; senão fica o automático
    if (await rcDecidir(e.id, true, ov.querySelector("#rceTit").value, r === res.join("\n") ? null : r, this)) fechar();
  };
  ov.querySelector("#rceNao").onclick = async function () { if (await rcDecidir(e.id, false, null, null, this)) fechar(); };
  if (pdfs.length) {
    var pag = ov.querySelector("#rcePag");
    try {
      var p1 = await rcPrimeiraPagina(pdfs[0].original, pag);
      pag.innerHTML = "<div class='rc-res-t'>PDF · PÁGINA 1" + (p1.paginas > 1 ? " DE " + p1.paginas : "") + "</div>"; pag.appendChild(p1.canvas);
      if (!res.length) { res = RCOM.resumoAuto(RCOM.juntarLinhas(p1.texto), 3, e.assunto); ov.querySelector("#rceRes").value = res.join("\n"); }
    } catch (x) { pag.hidden = true; }
  }
}
