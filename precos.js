/* mystationbox · preços semanais da Repsol para a ENSE (03/11/2026).
 * O PDF «Alterações Preços.PDF» (SGP_DADOS_MESTRE@repsol.com, ao sábado) traz o preço de referência e o preço reduzido
 * de cada combustível e a data de entrada em vigor. Na ENSE (Balcão Único → Comercialização → Registo de preços praticados)
 * comunica-se o **Preço Reduzido (c/IVA)** — confirmado com o registo da ENSE de 02/11/2026.
 * Aqui: ler o PDF (MOTOR.lerPrecosRepsol, igual ao Python), guardar o original, mostrar o quadro para a ENSE com a semana
 * anterior e marcar como comunicado (quem e quando). As garrafas de gás não vêm no PDF: na ENSE ficam como estão. */
"use strict";
var PRE_ORDEM = ["Gasóleo rodoviário submetido a processo de aditivação suplementar", "Gasóleo simples", "Gasolina I.O. 95 submetido a processo de aditivação suplementar", "Gasolina I.O. 98 submetido a processo de aditivação suplementar", "Gasolina simples 95"];
var PRE_CURTO = {"Gasóleo rodoviário submetido a processo de aditivação suplementar": "Gasóleo aditivado", "Gasóleo simples": "Gasóleo simples", "Gasolina I.O. 95 submetido a processo de aditivação suplementar": "Gasolina 95 aditivada", "Gasolina I.O. 98 submetido a processo de aditivação suplementar": "Gasolina 98 aditivada", "Gasolina simples 95": "Gasolina simples 95", "GPL Auto": "GPL Auto (Autogás)", "Gasóleo 100% Renovável - B100": "Diesel Nexa 100% renovável"};
var PRE_CAMPOS = PRE_ORDEM;   // campos desta estação: os que aparecem nos PDF guardados (Penafiel tem também GPL Auto e Nexa)
function camposDe(L) { var v = {}; L.forEach(function (x) { (x.produtos || []).forEach(function (p) { if (p.ense) v[p.ense] = 1; }); });
  var o = PRE_ORDEM.filter(function (c) { return v[c]; }); Object.keys(v).forEach(function (c) { if (o.indexOf(c) < 0) o.push(c); }); return o.length ? o : PRE_ORDEM; }
var PRE_ALERTA = 100;   // variação semanal acima de 0,100 €/L → aviso
function m3(v) { return v == null ? "—" : (v / 1000).toFixed(3).replace(".", ","); }
function m4(v) { return v == null ? "—" : (v / 1000).toFixed(4).replace(".", ","); }
function porCampo(prods) { var o = {}; (prods || []).forEach(function (p) { if (p.ense) o[p.ense] = p.preco; }); return o; }
function ehPrecosPdf(txt) { return /ZRPT_PRECOS_DESCONTO/.test(txt); }

async function lerPdfPrecos(f) {
  var bytes = new Uint8Array(await f.arrayBuffer()), pags = await MOTOR.pdfPaginas(bytes, inflar);
  var L = []; pags.forEach(function (p) { p.forEach(function (l) { L.push(l); }); });
  var r = MOTOR.lerPrecosRepsol(L), est = ESTS.find(function (x) { return x.id === EST; }) || {};
  if (!est.posto_repsol) throw new Error("A estação aberta não tem o posto Repsol configurado: não posso confirmar que o PDF é dela.");
  if (r.posto && r.posto !== est.posto_repsol) {
    var outra = ESTS.find(function (x) { return x.posto_repsol === r.posto; });
    throw new Error("Este PDF é do posto " + r.posto + (outra ? " (" + outra.name + ")" : "") + ". Mude a estação no cabeçalho e carregue de novo.");
  }
  return {r: r, bytes: bytes};
}

async function importarPrecos(f) {
  if (PAGINA !== "pre") ir("pre");
  var box = $("#preMsg"); box.hidden = false; box.className = "aviso"; box.innerHTML = "⏳ A ler " + esc(f.name) + "…";
  try {
    var x = await lerPdfPrecos(f), r = x.r, erros = r.verificacoes.filter(function (v) { return v.nivel === "erro"; });
    if (erros.length) { box.innerHTML = "<b>❌ " + esc(f.name) + ": não foi gravado.</b>" + erros.map(function (e) { return "<div>• " + esc(e.texto) + "</div>"; }).join(""); return; }
    var ex = await sb.from("msb_precos").select("dia,estado,produtos").eq("estacao", EST).eq("dia", r.vigor).maybeSingle();
    if (ex.error) throw ex.error;
    if (ex.data && ex.data.estado === "comunicado") {
      var igual = JSON.stringify(porCampo(ex.data.produtos)) === JSON.stringify(porCampo(r.produtos));
      box.innerHTML = (igual ? "✔ Os preços em vigor a " + dmy(r.vigor) + " já estão registados e comunicados à ENSE (iguais a este PDF)." : "<b>⚠ Já há preços em vigor a " + dmy(r.vigor) + " comunicados à ENSE, diferentes deste PDF.</b> Não foram substituídos. Confirme qual é o PDF certo com a Repsol.");
      carregarPrecos(); return;
    }
    var h = await sha(x.bytes), caminho = EST + "/precos/precos_" + r.vigor + "_" + h + ".pdf";
    await guardarOriginal(caminho, new Blob([x.bytes], {type: "application/pdf"}), "application/pdf");
    var g = await sb.from("msb_precos").upsert({estacao: EST, dia: r.vigor, hora: r.hora || "00:00", produtos: r.produtos, original: caminho, hash: h, fonte: f.name}, {onConflict: "estacao,dia"});
    if (g.error) throw g.error;
    box.className = "msgOk"; box.innerHTML = "✔ Preços em vigor a " + dmy(r.vigor) + " às " + esc(r.hora) + " guardados (" + r.produtos.length + " combustíveis).";
    carregarPrecos();
  } catch (e) { box.className = "aviso"; box.innerHTML = "<div class='bad'>✖ " + esc(f.name) + ": " + esc(falhou(e)) + "</div>"; }
}

async function carregarPrecos() {
  var corpo = $("#preCorpo"); corpo.innerHTML = "<div class='mut'>A carregar…</div>";
  try {
    var q = await sb.from("msb_precos").select("dia,hora,produtos,estado,ense,comunicado_em,comunicado_por,original,fonte,aprovado_em,aprovado_por,ense_tentado_em,ense_erro").eq("estacao", EST).order("dia", {ascending: false}).limit(26);
    if (q.error) throw q.error;
    var L = q.data || [];
    if (!L.length) { corpo.innerHTML = "<div class='card p14'><b>Ainda não há preços guardados.</b><p class='mut'>Carregue o PDF «Alterações Preços» que a Repsol envia ao sábado (📄 aqui em cima ou 📥 Carregar no cabeçalho).</p></div>"; return; }
    PRE_CAMPOS = camposDe(L);
    var h = "", pend = L.filter(function (x) { return x.estado !== "comunicado"; }).sort(function (a, b) { return a.dia < b.dia ? -1 : 1; });
    pend.forEach(function (x) { h += quadroENSE(x, L); });
    h += "<div class='card p14'><h2>📋 Histórico de preços <span class='mut' style='font-weight:400;font-size:13px'>Preço Reduzido c/IVA, €/L</span></h2><div class='sc'><table><thead><tr><th class='l'>Em vigor</th>" +
      PRE_CAMPOS.map(function (c) { return "<th>" + esc(PRE_CURTO[c]) + "</th>"; }).join("") + "<th class='l'>ENSE</th><th></th></tr></thead><tbody>" +
      L.map(function (x, i) { var p = porCampo(x.produtos), a = L[i + 1] ? porCampo(L[i + 1].produtos) : {};
        return "<tr><td class='l'>" + dmy(x.dia) + " " + esc(x.hora || "") + "</td>" + PRE_CAMPOS.map(function (c) { var d = a[c] != null && p[c] != null ? p[c] - a[c] : null;
          return "<td class='n'>" + m3(p[c]) + (d ? " <small style='color:" + (d > 0 ? "var(--bad)" : "var(--ok)") + "'>" + (d > 0 ? "▲" : "▼") + "</small>" : "") + "</td>"; }).join("") +
          "<td class='l'>" + (x.estado === "comunicado" ? "<span class='ok'>✔ " + (x.comunicado_em ? new Date(x.comunicado_em).toLocaleDateString("pt-PT") : "") + "</span>" + (x.comunicado_por ? " <small class='mut'>" + esc(x.comunicado_por) + "</small>" : "") : "<b style='color:var(--laranja)'>⏳ por comunicar</b>") + "</td>" +
          "<td>" + (x.original ? "<button class='mini' data-orig='" + esc(x.original) + "'>PDF</button>" : "") + "</td></tr>"; }).join("") + "</tbody></table></div>" +
      "<p class='mut' style='margin:6px 0 0;font-size:13px'>" + (L.some(function (x) { return (x.produtos || []).some(function (p) { return p.fora; }); }) ? "O AdBlue a granel vem no PDF mas não se comunica à ENSE. " : "") + "▲ subiu · ▼ desceu face à semana anterior. As garrafas de gás não vêm no PDF da Repsol: na ENSE ficam com o último valor registado.</p></div>";
    corpo.innerHTML = h;
    $$("#preCorpo [data-orig]").forEach(function (b) { b.onclick = function () { abrirOriginal(b.dataset.orig); }; });
    $$("#preCorpo [data-verpdf]").forEach(function (b) { b.onclick = function () { verPdfAqui(b); }; });
    $$("#preCorpo [data-apr]").forEach(function (b) { b.onclick = function () { aprovarOctan(b.dataset.apr); }; });
    $$("#preCorpo [data-com]").forEach(function (b) { b.onclick = function () { marcarComunicado(b.dataset.com, L.find(function (x) { return x.dia === b.dataset.com; })); }; });
  } catch (e) { corpo.innerHTML = "<div class='bad'>" + esc(falhou(e)) + "</div>"; }
}

/* Quadro para preencher a ENSE: campo, valor a escrever (4 casas, como no formulário), semana anterior, diferença, avisos. */
function quadroENSE(x, L) {
  var ant = L.filter(function (y) { return y.dia < x.dia; })[0], p = porCampo(x.produtos), a = ant ? porCampo(ant.produtos) : {}, avisos = [];
  PRE_CAMPOS.forEach(function (c) { if (p[c] == null) avisos.push("Falta o preço de «" + PRE_CURTO[c] + "» no PDF."); else if (a[c] != null && Math.abs(p[c] - a[c]) > PRE_ALERTA) avisos.push(PRE_CURTO[c] + ": variação de " + m3(p[c] - a[c]) + " €/L numa semana. Confirme no PDF."); });
  var hoje = new Date().toISOString().slice(0, 10);
  if (x.dia < hoje) avisos.push("A data em vigor (" + dmy(x.dia) + ") já passou.");
  return "<div class='card' style='padding:14px;border:2px solid var(--laranja)'><h2>📝 Para comunicar à ENSE · em vigor a " + dmy(x.dia) + " " + esc(x.hora || "00:00") + "</h2>" +
    "<p class='mut' style='margin:0 0 6px;font-size:13px'>Balcão Único → Comercialização → Registo de preços praticados → + Novo registo → instalação → Criar. Data em vigor: <b>" + dmy(x.dia) + " " + esc(x.hora || "00:00") + "</b>.</p>" +
    // Um cartão por combustível (dono, 11/12/2026): o preço a gravar em grande, a semana anterior e a diferença; o nome longo da ENSE
    // e a linha do PDF ficam no detalhe. Assim lê-se no telemóvel sem arrastar a tabela.
    "<div class='preCartoes'>" + PRE_CAMPOS.map(function (c) { var pr = (x.produtos || []).find(function (y) { return y.ense === c; }) || {}, d = p[c] != null && a[c] != null ? p[c] - a[c] : null;
      return "<div class='preCartao'><b>" + esc(PRE_CURTO[c] || c) + "</b><b class='preNovo'>" + m4(p[c]) + "</b>" +
        "<span class='mut'>antes " + m3(a[c]) + "</span><span class='preDif " + (d > 0 ? "bad" : d < 0 ? "ok" : "mut") + "'>" + (d == null ? "—" : d > 0 ? "▲ +" + m3(d) : d < 0 ? "▼ " + m3(d) : "= 0,000") + "</span>" +
        "<details class='preDet'><summary>Nome na ENSE e linha do PDF</summary><div>" + esc(c) + "</div><div class='mut'>PDF: " + esc(pr.pdf || "—") + " · ref. " + m3(pr.ref) + "</div></details></div>"; }).join("") +
    "</div>" + (avisos.length ? avisos.map(function (t) { return "<div class='aviso mt6'>⚠ " + esc(t) + "</div>"; }).join("") : "<div class='msgOk mt6'>✔ Todos os campos com preço; variações normais face à semana anterior.</div>") +
    // O PDF da Repsol à mão para confrontar (dono, 12/12/2026): abrir noutra janela ou ver aqui, por baixo dos cartões.
    (x.original ? "<div class='bar mt8'><button class='btn' data-verpdf='" + esc(x.original) + "'>👁 Ver o PDF aqui</button><button class='btn' data-orig='" + esc(x.original) + "'>📄 Abrir PDF da Repsol</button></div><div class='prePdf'></div>" : "") +
    (ADMIN ? octanEstado(x) + "<div class='bar mt8'>" + octanBotao(x) + "<button class='btn' data-com='" + x.dia + "'>✔ Já gravei na ENSE</button></div>" : "") + "</div>";
}

/* Mostra as páginas do PDF da Repsol dentro do quadro, por baixo dos cartões (como em cursos.js). Tocar outra vez esconde. */
async function verPdfAqui(b) {
  var alvo = b.closest(".card").querySelector(".prePdf");
  if (alvo.childNodes.length) { alvo.innerHTML = ""; b.textContent = "👁 Ver o PDF aqui"; return; }
  b.disabled = true; b.textContent = "A abrir…";
  try {
    var u = await sb.storage.from("msb-originais").createSignedUrl(b.dataset.verpdf, 600);
    if (u.error || !u.data) throw new Error("PDF não disponível.");
    await carregarPdfJsCBOS();
    var doc = await pdfjsLib.getDocument({url: u.data.signedUrl, isEvalSupported: false}).promise, larg = Math.min(alvo.clientWidth || 360, 900);
    for (var p = 1; p <= doc.numPages; p++) {
      var pg = await doc.getPage(p), v1 = pg.getViewport({scale: 1}), k = (larg / v1.width) * (window.devicePixelRatio || 1), vp = pg.getViewport({scale: k});
      var cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; cv.setAttribute("aria-label", "PDF da Repsol, página " + p + " de " + doc.numPages);
      await pg.render({canvasContext: cv.getContext("2d"), viewport: vp}).promise; alvo.appendChild(cv);
    }
    b.textContent = "Esconder o PDF";
  } catch (e) { b.textContent = "👁 Ver o PDF aqui"; status(false, "⚠ " + (e.message || falhou(e))); }
  b.disabled = false;
}

/* OCTAN AI: a aprovação aqui autoriza UMA gravação na ENSE; o PC grava na volta seguinte (6h-23h59, de 2 em 2 horas desde 21/11/2026) ou às 00:30 (16/11/2026). */
function octanEstado(x) {
  if (x.ense_erro) return "<div class='bad mt6'>❌ O OCTAN AI não confirmou a gravação: " + esc(x.ense_erro) + "<br>Vê na ENSE se ficou gravado antes de tentar outra vez.</div>";
  if (x.ense_tentado_em) return "<div class='aviso mt6'>⏳ O OCTAN AI está a gravar na ENSE.</div>";
  if (x.aprovado_em) return "<div class='aviso mt6'>⏳ Aprovado por " + esc(x.aprovado_por || "") + ". O OCTAN AI grava na ENSE na próxima volta (de dia, de 2 em 2 horas; à noite às 00:30), com o PC ligado.</div>";
  return "";
}
function octanBotao(x) {
  if (x.ense_erro) return "<button class='btn p' data-apr='" + x.dia + "'>↻ Verifiquei: tentar outra vez</button>";
  return x.aprovado_em ? "" : "<button class='btn p' data-apr='" + x.dia + "'>🤖 Aprovar: OCTAN AI grava na ENSE</button>";
}
/* A regra de aprovar preços para a ENSE, num só sítio (usada aqui e nos Avisos): quem e quando, apaga a tentativa
   anterior para o OCTAN AI voltar a tentar, e só se os preços ainda estiverem «lido». */
function aprovarPrecosENSE(est, dia) {
  return sb.from("msb_precos").update({aprovado_em: new Date().toISOString(), aprovado_por: (PERFIL && PERFIL.display_name) || "", ense_tentado_em: null, ense_erro: null}).eq("estacao", est).eq("dia", dia).eq("estado", "lido");
}
async function aprovarOctan(dia) {
  if (!await msbConfirma("Aprovas estes preços? O OCTAN AI vai gravá-los na ENSE com a data em vigor de " + dmy(dia) + ".", "Aprovar")) return;
  var r = await aprovarPrecosENSE(EST, dia);
  if (r.error) { status(false, falhou(r.error)); return; }
  status(true, "Aprovado ✓"); carregarPrecos();
}

async function marcarComunicado(dia, x) {
  if (!await msbConfirma("Confirma que os preços em vigor a " + dmy(dia) + " já foram gravados na ENSE, iguais ao quadro?", "Confirmar")) return;
  var r = await sb.from("msb_precos").update({estado: "comunicado", comunicado_em: new Date().toISOString(), comunicado_por: (PERFIL && PERFIL.display_name) || "", ense: {combustiveis: porCampo(x.produtos)}}).eq("estacao", EST).eq("dia", dia);
  if (r.error) { status(false, falhou(r.error)); return; }
  status(true, "Preços de " + dmy(dia) + " marcados como comunicados à ENSE ✓"); carregarPrecos();
}
$("#bPre").onclick = function () { $("#fPre").click(); };
$("#fPre").onchange = function () { var f = this.files[0]; this.value = ""; if (f) importarPrecos(f); };
