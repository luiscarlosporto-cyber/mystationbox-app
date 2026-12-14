/* mystationbox · Comunicações Repsol para os funcionários (14/12/2026, desenho aprovado pelo dono com «siga»).
 * O OCTAN AI lê no Espaço Repsol as FlashRede e as Notícias, tirando as de ISP (essas estão na Afixação ISP), e guarda cada
 * comunicado com o texto e os PDF (msb_repsol_com; PDF em msb-originais/rede/comunicados/).
 * Colaborador: Início → Comunicações Repsol, e um aviso depois de picar a entrada enquanto houver comunicados por ler.
 * Cada um carrega em «Li e percebi» (msb_repsol_com_ler); a leitura fica guardada e não se apaga.
 * Administrador: Equipa → Comunicações Repsol, quem já leu e quem falta (msb_repsol_com_quem).
 * Lembretes no telemóvel (comunicado novo; 3 dias sem ler, com aviso ao administrador) feitos na base de dados.
 * Regras em repsol_com_regras.js. Usa do index.html: sb, EST, ESTS, esc, status, falhou, ADMIN. */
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
    ".rc-q th,.rc-q td{white-space:nowrap}.rc-q td.l{white-space:normal;min-width:220px}";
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
  box.innerHTML = "<div class='pilha14'><div class='rc-fil'>" + F.map(function (f) { return "<button data-rc-f='" + f[0] + "'" + (RC.filtro === f[0] ? " class='on' aria-pressed='true'" : " aria-pressed='false'") + ">" + esc(f[1]) + "</button>"; }).join("") + "</div>" +
    (L.length ? L.map(function (c) { return "<div class='rc-card'>" + rcMeta(c, RCOM.estado(c, RC.lidos)) + "<button class='rc-tit' data-rc-abrir='" + c.id + "'>" + esc(c.titulo) + "</button></div>"; }).join("")
      : "<p class='mut m0'>" + (RC.filtro === "porler" ? "Não tem comunicados por ler. 👍" : "Ainda não há comunicados.") + "</p>") +
    "<p class='mut nota m0'>Chegam sozinhos do Espaço Repsol. Os de ISP estão na Afixação ISP.</p></div>";
  box.querySelectorAll("[data-rc-f]").forEach(function (b) { b.onclick = function () { RC.filtro = b.dataset.rcF; rcDesenharLista(); }; });
  box.querySelectorAll("[data-rc-abrir]").forEach(function (b) { b.onclick = function () { rcAbrir(+b.dataset.rcAbrir); }; });
}

/* ---------- Ficha de um comunicado (texto, PDF e «Li e percebi») ---------- */
async function rcAbrir(id, depois) {
  rcCss();
  var ov = document.createElement("div"); ov.className = "rc-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Comunicado Repsol");
  ov.innerHTML = "<div class='rc-cx'><div class='mut'>A abrir…</div></div>";
  document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
  var fechar = function () { ov.remove(); if (!document.querySelector(".rc-ov")) document.documentElement.style.overflow = ""; if (depois) depois(); };
  try {
    var r = await sb.from("msb_repsol_com").select("id,seccao,titulo,data,obrigatorio,texto,ficheiros").eq("id", id).single();
    if (r.error) throw r.error;
    if (!RC.uid) await rcUid();
    if (!Object.keys(RC.lidos).length) { var l = await sb.from("msb_repsol_com_lidos").select("com_id,lido_em").eq("user_id", RC.uid); if (!l.error) RC.lidos = RCOM.mapaLidos(l.data); }
    var c = r.data, fic = c.ficheiros || [];
    var desenhar = function (msg) {
      ov.innerHTML = "<div class='rc-cx'><button class='rc-b rc-sec2' data-rc-fechar style='justify-self:start'>← Voltar</button>" + rcMeta(c, RCOM.estado(c, RC.lidos)) +
        "<h2>" + esc(c.titulo) + "</h2>" + (c.texto ? "<div class='rc-txt'>" + esc(c.texto) + "</div>" : "") +
        (fic.length ? "<div class='rc-pdfs'>" + fic.map(function (f, i) { return "<button class='rc-b rc-sec2' data-rc-pdf='" + i + "'>📄 Abrir " + esc(f.nome || "PDF") + "</button>"; }).join("") + "</div>" : "") +
        (!c.texto && !fic.length ? "<p class='mut m0'>Este comunicado não trouxe texto nem PDF. Veja-o no Espaço Repsol ou fale com o gerente.</p>" : "") +
        (RC.lidos[c.id] ? "<div class='rc-ok'>✔ Leu às " + esc(rcHora(RC.lidos[c.id])) + "</div>" + (msg || "") + "<button class='rc-b' data-rc-fechar>Continuar</button>"
          : ADMIN ? "<button class='rc-b' data-rc-fechar>Fechar</button>" : "<button class='rc-b' id='rcLi'>Li e percebi</button>") + "</div>";
      ov.querySelectorAll("[data-rc-fechar]").forEach(function (b) { b.onclick = fechar; });
      ov.querySelectorAll("[data-rc-pdf]").forEach(function (b) { b.onclick = function () { rcPdf(fic[+b.dataset.rcPdf].original, b); }; });
      var li = ov.querySelector("#rcLi");
      if (li) li.onclick = async function () {
        li.disabled = true; li.textContent = "A guardar…";
        var x = await sb.rpc("msb_repsol_com_ler", {p_id: c.id, p_estacao: EST});
        if (x.error) { li.disabled = false; li.textContent = "Li e percebi"; status(false, "⚠ " + rcFalhou(x.error)); return; }
        RC.lidos[c.id] = new Date().toISOString(); desenhar();
        if (document.getElementById("rcmCorpo")) rcDesenharLista();
      };
      ov.scrollTop = 0;
    };
    desenhar();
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
      sb.rpc("msb_repsol_com_quem", {p_estacao: est})
    ]);
    q.forEach(function (x) { if (x.error) throw x.error; });
    if (est !== EST) return;
    var C = q[0].data || [], P = q[1].data.pessoas || [], Q = RCOM.quadro(C, P, q[1].data.lidos), falta = RCOM.totalEmFalta(Q);
    var nomeEst = ((window.ESTS || []).find(function (x) { return x.id === est; }) || {}).short_name || est;
    var h = "<section class='card cx18'><h3 class='m0'>" + (falta ? falta + (falta === 1 ? " leitura em falta" : " leituras em falta") : "Toda a gente leu") + " · " + esc(nomeEst) + "</h3>" +
      "<p class='mut nota m0'>✅ leu (dia e hora) · ❌ por ler. Quem não ler em 3 dias recebe um lembrete e o administrador recebe a lista no sino.</p>" +
      (Q.length && P.length ? "<div class='sc'><table class='t rc-q'><thead><tr><th class='l'>Comunicado</th><th>Publicado</th>" + P.map(function (p) { return "<th>" + esc(p.nome) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        Q.map(function (r) { return "<tr><td class='l'><button class='lk' data-rc-abrir='" + r.com.id + "'>" + esc(r.com.titulo) + "</button></td><td>" + esc(RCOM.dataPt(r.com.data)) + "</td>" +
          r.cel.map(function (x) { return "<td>" + (x ? "✅ " + esc(rcHora(x)) : "❌") + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>"
        : "<p class='mut m0'>" + (P.length ? "Ainda não chegou nenhum comunicado para ler." : "Esta estação ainda não tem funcionários com conta na app.") + "</p>") + "</section>" +
      "<section class='card cx18'><h3 class='m0'>Todos os comunicados</h3>" + (C.length ? C.map(function (c) { return "<div class='rc-card'>" + rcMeta(c, c.obrigatorio ? "" : "consulta") + "<button class='rc-tit' data-rc-abrir='" + c.id + "'>" + esc(c.titulo) + "</button></div>"; }).join("")
        : "<p class='mut m0'>O OCTAN AI ainda não trouxe comunicados do Espaço Repsol.</p>") + "</section>";
    box.innerHTML = h;
    box.querySelectorAll("[data-rc-abrir]").forEach(function (b) { b.onclick = function () { rcAbrir(+b.dataset.rcAbrir); }; });
  } catch (e) { box.innerHTML = "<section class='card'><p class='bad m0'>✖ " + esc(rcFalhou(e)) + "</p></section>"; }
}
