/* mystationbox · Confirmação semanal da afixação do ISP (dono, 13/12/2026).
 * À segunda-feira, e no dia em que entram em vigor folhas novas, quem faz a primeira entrada no Ponto Digital da estação tem
 * de confirmar, num ecrã que não se fecha, que a tabela ISP + desconto está afixada na bomba e que o ISP está atualizado no
 * placard, vendo as imagens das folhas em vigor. «Não está / falta algo» pede explicação e aceita uma foto.
 * Os dois documentos (Redução ISP+IVA e Alteração ISP Continente) vêm sozinhos das FlashRede que o OCTAN AI descarrega do
 * Espaço Repsol e manda imprimir (msb_flashrede, PDF em msb-originais; função msb_isp_docs). Nada se carrega à mão (dono, 13/12/2026).
 * O administrador vê os PDF e as confirmações em Combustível → ENSE → Afixação ISP; recebe a resposta no sino e um alerta se
 * 30 minutos depois da primeira entrada ninguém responder (msb_isp_alertas, base de dados).
 * Tabela msb_isp_confirmacoes; fotos no bucket privado msb-isp; escrita das respostas só por msb_isp_responder.
 * Usa do index.html: sb, EST, ESTS, esc, dmy, status, falhou, ADMIN. */
"use strict";
var ISP = {aberto: false, P: null, urls: [], tabela: false, placard: false, modo: "ver", foto: null, aEnviar: false};
var ISP_BUCKET = "msb-isp";

/* ---------- regras puras (testadas em app/testes/isp.js) ---------- */
var ISPR = {
  MOTIVOS: {segunda: "Confirmação semanal (segunda-feira)", folhas_novas: "Folhas novas em vigor hoje"},
  podeConfirmar: function (tabela, placard) { return !!tabela && !!placard; },
  // o que se envia: confirmado com as duas marcadas; senão «falta», que exige explicação (3 letras ou mais)
  validar: function (tabela, placard, nota) {
    if (ISPR.podeConfirmar(tabela, placard)) return {ok: true, resposta: "confirmado"};
    if (String(nota || "").trim().length < 3) return {ok: false, erro: "Explique o que falta."};
    return {ok: true, resposta: "falta"};
  },
  // estado de uma linha do histórico
  estado: function (c) { return c.resposta === "confirmado" ? "confirmado" : c.resposta === "falta" ? "falta" : c.alerta_em ? "sem_resposta" : "pendente"; },
  faltas: function (c) { var f = []; if (!c.tabela_bomba) f.push("tabela na bomba"); if (!c.isp_placard) f.push("ISP no placard"); return f; },
  // a folha em vigor num dia: a mais recente com em_vigor <= dia
  emVigor: function (F, dia) { return (F || []).filter(function (f) { return f.em_vigor <= dia; }).sort(function (a, b) { return a.em_vigor < b.em_vigor ? 1 : a.em_vigor > b.em_vigor ? -1 : b.id - a.id; })[0] || null; },
  proximas: function (F, dia) { return (F || []).filter(function (f) { return f.em_vigor > dia; }).sort(function (a, b) { return a.em_vigor < b.em_vigor ? -1 : 1; }); },
  // reduzir a imagem: lado maior até 2400 px (a tabela tem letra pequena)
  dimensoes: function (w, h, max) { max = max || 2400; var k = Math.min(1, max / Math.max(w, h)); return {w: Math.round(w * k), h: Math.round(h * k)}; },
  hoje: function () { return new Date().toLocaleDateString("sv-SE", {timeZone: "Europe/Lisbon"}); }
};

function ispCss() {
  if (document.getElementById("ispCss")) return;
  var s = document.createElement("style"); s.id = "ispCss";
  s.textContent = ".isp-ov{position:fixed;inset:0;z-index:9000;background:#F3F6FB;overflow-y:auto;-webkit-overflow-scrolling:touch}" +
    ".isp-cx{max-width:520px;margin:0 auto;padding:max(16px,env(safe-area-inset-top)) 16px 28px;display:grid;gap:14px}" +
    ".isp-ok{background:#E7F6EC;color:#146C34;font-weight:600;border-radius:12px;padding:10px 14px}" +
    ".isp-cab{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}" +
    ".isp-chip{color:#fff;font-size:13px;font-weight:600;padding:5px 12px;border-radius:99px}" +
    ".isp-ov h2{margin:0;font-size:26px;line-height:1.15}" +
    ".isp-fol{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}" +
    ".isp-fol button{border:1px solid #D5DCE8;border-radius:14px;background:#fff;padding:0;overflow:hidden;cursor:pointer;text-align:left;font:inherit;color:inherit}" +
    ".isp-fol img{width:100%;height:170px;object-fit:cover;object-position:top;display:block}" +
    ".isp-fol span{display:block;font-size:12px;font-weight:600;padding:7px 9px}" +
    ".isp-ck{display:flex;gap:12px;align-items:center;border:1.5px solid #D5DCE8;background:#fff;border-radius:14px;padding:14px;font-size:16px;font-weight:600;cursor:pointer}" +
    ".isp-ck.on{border-color:#1A63E8;background:#F2F7FF}.isp-ck.mal{border-color:#D93A2B;background:#FFF5F4}" +
    ".isp-ck input{width:24px;height:24px;flex:none;accent-color:#1A63E8}" +
    ".isp-b{min-height:54px;border-radius:14px;font-size:17px;font-weight:600;cursor:pointer;font-family:inherit}" +
    ".isp-b.az{border:0;background:#1A63E8;color:#fff}.isp-b.az:disabled{background:#A9C3EA;cursor:not-allowed}" +
    ".isp-b.ve{border:1.5px solid #D93A2B;background:#fff;color:#C22E20}.isp-b.vm{border:0;background:#D93A2B;color:#fff}" +
    ".isp-b.ci{border:1.5px dashed #8B97AB;background:#F6F8FB;color:#0B1B33}" +
    ".isp-ov textarea{width:100%;box-sizing:border-box;min-height:110px;border:1.5px solid #D5DCE8;border-radius:14px;padding:12px;font-size:16px;font-family:inherit}" +
    ".isp-aviso{background:#FFF5E6;color:#7A4A00;border-radius:12px;padding:12px;font-size:14px}" +
    ".isp-err{color:#B42318;font-weight:600}" +
    ".isp-zoom{position:fixed;inset:0;z-index:9100;background:#0B1B33;overflow:auto;display:flex;flex-direction:column}" +
    ".isp-zoom img{width:100%;max-width:1200px;margin:0 auto;background:#fff}" +
    ".isp-zoom button{position:sticky;top:0;margin:10px;align-self:flex-end;min-height:44px;padding:0 18px;border:0;border-radius:12px;background:#fff;font-weight:600;font-size:16px}" +
    ".isp-docs{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}" +
    ".isp-doc{display:flex;gap:12px;align-items:center;border:1px solid #D5DCE8;border-radius:14px;padding:12px}" +
    ".isp-pdf{width:44px;height:54px;border-radius:8px;background:#FDE8E6;color:#C22E20;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;flex:none}";
  document.head.appendChild(s);
}
function ispCorEst(est) { return est === "pnf" ? "#6D28D9" : "#0B3D91"; }
function ispNomeEst(id) { var e = (window.ESTS || []).find(function (x) { return x.id === id; }); return e ? (e.short_name || e.name) : id; }
function ispUUID() { return window.ptoUUID ? ptoUUID() : String(Date.now()) + Math.random().toString(16).slice(2, 10); }
async function ispUrls(caminhos, seg, balde) {
  if (!caminhos.length) return [];
  var r = await sb.storage.from(balde || ISP_BUCKET).createSignedUrls(caminhos, seg || 900);
  if (r.error) throw r.error;
  return (r.data || []).map(function (x) { return x.signedUrl; });
}

/* ---------- Colaborador: ecrã obrigatório depois da entrada ---------- */
// Chamado depois de picar, ao abrir o Início do colaborador e ao abrir o Ponto. Não faz nada se não houver confirmação por fazer.
async function ispVerificar(est) {
  est = est || window.EST;
  if (ISP.aberto || !est || !window.sb) return;
  var r = await sb.rpc("msb_isp_pendente", {p_estacao: est});
  if (r.error || !r.data || ISP.aberto) return;   // sem a função na base de dados ou nada por fazer: segue sem ecrã
  ISP.aberto = true; ISP.P = r.data; ISP.est = est; ISP.tabela = false; ISP.placard = false; ISP.modo = "ver"; ISP.foto = null; ISP.erro = "";
  ISP.urls = []; ISP.pags = [];
  try {
    var fic = r.data.ficheiros || [], u = await ispUrls(fic.map(function (f) { return f.caminho; }), 900, "msb-originais");
    for (var i = 0; i < fic.length; i++) { var pg = u[i] ? await ispPdfImagens(u[i]) : []; ISP.pags.push(pg); ISP.urls.push(pg[0] || ""); }
  } catch (e) { /* sem imagem: o colaborador confirma pelo que vê na bomba */ }
  ispCss();
  var ov = document.createElement("div"); ov.className = "isp-ov"; ov.id = "ispOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Confirmação semanal ISP");
  document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
  ispDesenhar();
}
function ispFechar() {
  var ov = document.getElementById("ispOv"); if (ov) ov.remove();
  document.documentElement.style.overflow = ""; ISP.aberto = false;
}
function ispDesenhar() {
  var ov = document.getElementById("ispOv"); if (!ov) return;
  var P = ISP.P, est = ISP.est, fic = P.ficheiros || [], h;
  var cab = "<div class='isp-cab'><span class='isp-chip' style='background:" + ispCorEst(est) + "'>" + esc(ispNomeEst(est)) + "</span><span class='mut f13'>" +
    esc(new Date(P.dia + "T12:00:00").toLocaleDateString("pt-PT", {weekday: "long", day: "2-digit", month: "2-digit", year: "numeric"})) + "</span></div>";
  var err = ISP.erro ? "<div class='isp-err' role='alert'>✖ " + esc(ISP.erro) + "</div>" : "";
  if (ISP.modo === "feito") {
    h = "<div class='isp-cx' style='min-height:90vh;align-content:center;text-align:center'>" +
      "<div style='font-size:64px;line-height:1'>" + (ISP.res.resposta === "confirmado" ? "✅" : "📨") + "</div>" +
      "<h2>" + (ISP.res.resposta === "confirmado" ? "Obrigado, " + esc(ISP.res.nome) : "Aviso enviado") + "</h2>" +
      "<p class='m0' style='font-size:16px'>" + (ISP.res.resposta === "confirmado" ? "Afixação ISP confirmada às " + esc(ISP.res.hora) + "." : "O administrador recebeu a sua resposta às " + esc(ISP.res.hora) + ".") + "</p>" +
      "<button class='isp-b az' id='ispCont'>Continuar</button></div>";
  } else if (ISP.modo === "falta") {
    h = "<div class='isp-cx'>" + cab + "<h2>O que falta?</h2><p class='m0'>Marque o que <b>está</b> bem. O que ficar por marcar segue como em falta.</p>" +
      ispCk("ispT", ISP.tabela, "A tabela ISP + desconto está afixada na bomba", true) + ispCk("ispP", ISP.placard, "O ISP está atualizado no placard", true) +
      "<label style='display:grid;gap:6px;font-weight:600'>Explique o que falta (obrigatório)<textarea id='ispNota' maxlength='500' placeholder='Ex.: a folha da bomba 3 ainda é a antiga'>" + esc(ISP.nota || "") + "</textarea></label>" +
      "<label class='isp-b ci' style='display:flex;align-items:center;justify-content:center;gap:8px'>📷 " + (ISP.foto ? "Foto escolhida · trocar" : "Tirar foto (opcional)") +
      "<input type='file' id='ispFoto' accept='image/*' capture='environment' hidden></label>" +
      "<div class='isp-aviso'>O administrador recebe já um aviso com a sua resposta.</div>" + err +
      "<button class='isp-b vm' id='ispEnviar'" + (ISP.aEnviar ? " disabled" : "") + ">" + (ISP.aEnviar ? "A enviar…" : "Enviar aviso") + "</button>" +
      "<button class='lk' id='ispVoltar' style='min-height:44px'>← Voltar</button></div>";
  } else {
    h = "<div class='isp-cx'><div class='isp-ok'>✔ Entrada registada</div>" + cab +
      "<h2>Confirmação semanal ISP</h2><p class='m0'>" + esc(ISPR.MOTIVOS[P.motivo] || "") + ". Confirme que as folhas em vigor estão afixadas. Toque numa imagem para a ver em grande.</p>" +
      (fic.length ? "<div class='isp-fol'>" + fic.map(function (f, i) {
        return "<button data-isp-zoom='" + i + "'>" + (ISP.urls[i] ? "<img src='" + esc(ISP.urls[i]) + "' alt='" + esc(f.nome || "Folha " + (i + 1)) + "'>" : "<div style='height:170px;display:flex;align-items:center;justify-content:center' class='mut'>Sem imagem</div>") +
          "<span>" + esc(f.nome || "Folha " + (i + 1)) + "</span></button>"; }).join("") + "</div>" : "") +
      (P.em_vigor ? "<span class='mut f13'>Em vigor a partir de " + esc(dmy(P.em_vigor)) + "</span>" : "") +
      ispCk("ispT", ISP.tabela, "A tabela ISP + desconto está afixada na bomba") + ispCk("ispP", ISP.placard, "O ISP está atualizado no placard") + err +
      "<button class='isp-b az' id='ispConf'" + (ISPR.podeConfirmar(ISP.tabela, ISP.placard) && !ISP.aEnviar ? "" : " disabled") + ">" + (ISP.aEnviar ? "A enviar…" : "Confirmo") + "</button>" +
      "<button class='isp-b ve' id='ispFalta'>Não está / falta algo</button>" +
      "<span class='mut f13' style='text-align:center'>«Confirmo» só fica ativo com as duas marcadas.</span></div>";
  }
  ov.innerHTML = h;
  var q = function (id) { return document.getElementById(id); };
  ["ispT", "ispP"].forEach(function (id) { var c = q(id); if (c) c.onchange = function () { if (id === "ispT") ISP.tabela = c.checked; else ISP.placard = c.checked; ISP.erro = ""; ispGuardarNota(); ispDesenhar(); }; });
  ov.querySelectorAll("[data-isp-zoom]").forEach(function (b) { b.onclick = function () { ispZoom(+b.dataset.ispZoom); }; });
  if (q("ispConf")) q("ispConf").onclick = function () { ispEnviar(); };
  if (q("ispFalta")) q("ispFalta").onclick = function () { ISP.modo = "falta"; ISP.erro = ""; ispDesenhar(); };
  if (q("ispVoltar")) q("ispVoltar").onclick = function () { ispGuardarNota(); ISP.modo = "ver"; ISP.erro = ""; ispDesenhar(); };
  if (q("ispEnviar")) q("ispEnviar").onclick = function () { ispGuardarNota(); ispEnviar(); };
  if (q("ispFoto")) q("ispFoto").onchange = function () { ispGuardarNota(); ISP.foto = this.files && this.files[0] || null; ispDesenhar(); };
  if (q("ispCont")) q("ispCont").onclick = ispFechar;
  ov.scrollTop = 0;
}
function ispGuardarNota() { var n = document.getElementById("ispNota"); if (n) ISP.nota = n.value; }
function ispCk(id, on, txt, falta) {
  return "<label class='isp-ck" + (on ? " on" : falta ? " mal" : "") + "'><input type='checkbox' id='" + id + "'" + (on ? " checked" : "") + "><span>" + esc(txt) + "</span></label>";
}
// páginas de um PDF como imagens (para o telemóvel ler bem, sem abrir outra app)
async function ispPdfImagens(url) {
  if (window.carregarPdfJsCBOS) await carregarPdfJsCBOS();
  if (!window.pdfjsLib) return [];
  var doc = await pdfjsLib.getDocument({url: url, isEvalSupported: false}).promise, out = [];
  for (var p = 1; p <= Math.min(doc.numPages, 4); p++) {
    var pg = await doc.getPage(p), v0 = pg.getViewport({scale: 1}), vp = pg.getViewport({scale: Math.min(3, 1600 / Math.max(v0.width, v0.height))});
    var c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    await pg.render({canvasContext: g, viewport: vp}).promise;
    out.push(c.toDataURL("image/jpeg", 0.85));
  }
  return out;
}
function ispZoom(i, lista) {
  var L = lista || (ISP.pags && ISP.pags[i]) || [ISP.urls[i]]; L = L.filter(Boolean); if (!L.length) return;
  var z = document.createElement("div"); z.className = "isp-zoom";
  z.innerHTML = "<button>Fechar ✕</button>" + L.map(function (u) { return "<img src='" + esc(u) + "' alt='Documento em grande'>"; }).join("");
  z.querySelector("button").onclick = function () { z.remove(); };
  document.body.appendChild(z);
}
async function ispReduzir(f, max) {
  var img;
  try { img = await createImageBitmap(f, {imageOrientation: "from-image"}); }
  catch (e) { img = await new Promise(function (ok, ko) { var i = new Image(), u = URL.createObjectURL(f); i.onload = function () { URL.revokeObjectURL(u); ok(i); }; i.onerror = function () { URL.revokeObjectURL(u); ko(new Error("Não foi possível abrir a imagem.")); }; i.src = u; }); }
  var d = ISPR.dimensoes(img.width, img.height, max), c = document.createElement("canvas"); c.width = d.w; c.height = d.h;
  var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, d.w, d.h); g.drawImage(img, 0, 0, d.w, d.h); if (img.close) img.close();
  return await new Promise(function (ok, ko) { c.toBlob(function (b) { b ? ok(b) : ko(new Error("Não foi possível preparar a imagem.")); }, "image/jpeg", 0.85); });
}
async function ispEnviar() {
  if (ISP.aEnviar) return;
  var v = ISPR.validar(ISP.tabela, ISP.placard, ISP.nota);
  if (!v.ok) { ISP.erro = v.erro; ispDesenhar(); return; }
  ISP.aEnviar = true; ISP.erro = ""; ispDesenhar();
  try {
    var foto = null;
    if (v.resposta === "falta" && ISP.foto) {
      var b = await ispReduzir(ISP.foto, 1600); foto = ISP.est + "/fotos/" + ispUUID() + ".jpg";
      var up = await sb.storage.from(ISP_BUCKET).upload(foto, b, {contentType: "image/jpeg", upsert: false});
      if (up.error) throw up.error;
    }
    var r = await sb.rpc("msb_isp_responder", {p_estacao: ISP.est, p_tabela: ISP.tabela, p_placard: ISP.placard, p_nota: v.resposta === "falta" ? (ISP.nota || "") : "", p_foto: foto});
    if (r.error) throw r.error;
    ISP.res = r.data; ISP.modo = "feito";
  } catch (e) {
    var m = falhou(e);
    if (/já respondeu|nenhuma confirmação/i.test(m)) { ISP.aEnviar = false; ispFechar(); status(true, m); return; }
    ISP.erro = m;
  }
  ISP.aEnviar = false; ispDesenhar();
}

/* ---------- Administrador: Combustível → ENSE → Afixação ISP ---------- */
async function carregarIsp() {
  var box = document.getElementById("ispCorpo"); if (!box) return;
  ispCss();
  box.innerHTML = "<div class='mut'>A carregar…</div>";
  var est = EST, hoje = ISPR.hoje(), longe = new Date(Date.now() + 90 * 864e5).toLocaleDateString("sv-SE");
  try {
    var r = await Promise.all([
      sb.rpc("msb_isp_docs", {p_estacao: est, p_dia: hoje}),
      sb.rpc("msb_isp_docs", {p_estacao: est, p_dia: longe}),
      sb.from("msb_isp_confirmacoes").select("*").eq("estacao", est).order("dia", {ascending: false}).limit(30)
    ]);
    r.forEach(function (x) { if (x.error) throw x.error; });
    if (est !== EST) return;
    var D = r[0].data || [], P = (r[1].data || []).filter(function (f) { return f.em_vigor > hoje; }), C = r[2].data || [];
    var doc = function (f, prox) {
      return "<div class='isp-doc'><div class='isp-pdf'>PDF</div><div style='flex:1;min-width:0'><b>" + esc(f.nome) + "</b><div class='mut f13'>" +
        (prox ? "Entra em vigor a " : "Em vigor desde ") + dmy(f.em_vigor) + " · " + esc(f.titulo || "") + "</div></div>" +
        "<button class='btn' data-isp-pdf='" + esc(f.caminho) + "'>Abrir PDF</button></div>";
    };
    var h = "<section class='card cx18'><h3 class='m0'>Documentos em vigor · " + esc(ispNomeEst(est)) + "</h3>" +
      (D.length ? "<div class='isp-docs'>" + D.map(function (f) { return doc(f); }).join("") + "</div>" : "<p class='mut m0'>Ainda não chegou nenhuma FlashRede de ISP a esta estação.</p>") +
      (P.length ? "<h4 class='m0'>Próximos</h4><div class='isp-docs'>" + P.map(function (f) { return doc(f, true); }).join("") + "</div>" : "") +
      "<p class='mut nota'>Chegam sozinhos das FlashRede do Espaço Repsol, as mesmas que o OCTAN AI manda imprimir.</p></section>" +
      "<section class='card cx18'><h3 class='m0'>Confirmações dos funcionários · " + esc(ispNomeEst(est)) + "</h3>" +
      (C.length ? "<div class='sc'><table class='t'><thead><tr><th class='l'>Dia</th><th class='l'>Funcionário</th><th>Hora</th><th>Afixado</th><th class='l'>Nota / foto</th></tr></thead><tbody>" + C.map(function (c) {
        var s = ISPR.estado(c), txt = {confirmado: "✅ Sim", falta: "⚠️ Falta " + ISPR.faltas(c).join(" e "), sem_resposta: "⏳ Sem resposta", pendente: "⏳ À espera"}[s];
        var nota = s === "falta" ? c.nota : s === "sem_resposta" ? "Alerta às " + ispHora(c.alerta_em) : "";
        return "<tr><td class='l'>" + esc(new Date(c.dia + "T12:00:00").toLocaleDateString("pt-PT", {weekday: "short", day: "2-digit", month: "2-digit"})) + "</td><td class='l'>" + esc(c.respondido_nome || "—") + "</td><td>" +
          (c.respondido_em ? ispHora(c.respondido_em) : "—") + "</td><td>" + esc(txt) + "</td><td class='l'>" + esc(nota || (c.foto ? "" : "—")) + (c.foto ? " <button class='mini' data-isp-foto='" + esc(c.foto) + "'>Ver foto</button>" : "") + "</td></tr>"; }).join("") + "</tbody></table></div>"
        : "<p class='mut m0'>Ainda sem confirmações. O pedido aparece na primeira entrada no ponto de cada segunda-feira e no dia em que entram documentos novos.</p>") + "</section>";
    box.innerHTML = h;
    box.querySelectorAll("[data-isp-pdf]").forEach(function (b) { b.onclick = function () { ispAbrirPdf(b.dataset.ispPdf, b); }; });
    box.querySelectorAll("[data-isp-foto]").forEach(function (b) { b.onclick = async function () {
      try { var u = await ispUrls([b.dataset.ispFoto], 600); ispZoom(0, u); } catch (e) { status(false, "⚠ " + falhou(e)); } }; });
  } catch (e) { box.innerHTML = "<section class='card'><p class='bad m0'>✖ " + esc(/msb_isp|does not exist|schema cache|42P01|PGRST20/i.test(falhou(e) + (e && e.code || "")) ? "A Afixação ISP ainda não está ativa na base de dados." : falhou(e)) + "</p></section>"; }
}
function ispHora(t) { return t ? new Date(t).toLocaleTimeString("pt-PT", {timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit"}) : "—"; }
// abre o PDF original numa janela nova (a janela abre-se já no toque, para o telemóvel não a bloquear)
async function ispAbrirPdf(caminho, b) {
  var w = window.open("", "_blank");
  b.disabled = true;
  try { var u = await ispUrls([caminho], 600, "msb-originais"); if (w) w.location = u[0]; else location.href = u[0]; }
  catch (e) { if (w) w.close(); status(false, "⚠ " + falhou(e)); }
  b.disabled = false;
}

if (typeof module !== "undefined") module.exports = ISPR;
