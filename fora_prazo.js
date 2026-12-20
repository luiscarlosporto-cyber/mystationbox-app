/* mystationbox · Stock → Fora de prazo (20/12/2026, pedido do dono: «documento para a contabilidade de artigos fora de prazo:
 * artigo, quantidade, preço de compra sem IVA calculado pelo preço de venda, margem 40 %, e somatório; scan ou manual»).
 * Só administrador. Lê o código (câmara de artigos.js ou leitor USB) ou procura pelo nome no catálogo do CBOS da estação aberta;
 * artigo sem preço no catálogo pede o preço à mão. O rascunho fica neste aparelho até se gravar. Gravar dá um número
 * (FP-ST-2026-001) e o servidor recalcula o total (msb_fora_prazo_gravar); o documento não se apaga, anula-se com motivo.
 * PDF com a assinatura do mapa de kms (msb_kms_config). Regras e PDF em fora_prazo_regras.js. */
"use strict";
var FPZ = {est: null, envios: {}, emailContab: "", linhas: [], dia: null, res: null, msg: "", pedido: 0, temp: null, docs: [], iva: {}, assin: null, nomeAssin: "", gravando: false};

function fpzChave() { return "msb_fpz_" + EST; }
function fpzGuardar() { try { localStorage.setItem(fpzChave(), JSON.stringify({linhas: FPZ.linhas, dia: FPZ.dia})); } catch (e) { /* sem armazenamento: fica só em memória */ } }
function fpzLerRascunho() {
  var r = null; try { r = JSON.parse(localStorage.getItem(fpzChave()) || "null"); } catch (e) { r = null; }
  FPZ.linhas = r && Array.isArray(r.linhas) ? r.linhas : []; FPZ.dia = (r && r.dia) || new Date().toLocaleDateString("sv-SE");
}

async function carregarForaPrazo() {
  var box = $("#fpzCorpo"); if (!box || !ADMIN) return;
  if (FPZ.est !== EST) { FPZ.est = EST; FPZ.res = null; FPZ.msg = ""; fpzLerRascunho(); }
  box.innerHTML = "<section class='card' style='padding:14px 16px'><h2 style='margin:0 0 4px'>Artigos fora de prazo</h2>" +
    "<p class='mut' style='margin:0 0 10px;font-size:13px'>Leia o código ou procure pelo nome. O custo é o preço de venda sem IVA × " + (100 - FORA_PRAZO.MARGEM) + " % (margem " + FORA_PRAZO.MARGEM + " %).</p>" +
    "<div style='display:flex;gap:8px'><input id='fpzTxt' type='search' autocomplete='off' enterkeyhint='search' placeholder='Nome, código CBOS ou código de barras' aria-label='Procurar artigo' style='flex:1;min-width:0;font-size:17px;min-height:48px'>" +
    "<button id='fpzCam' class='btn p' style='min-width:56px;min-height:48px' aria-label='Ler código de barras com a câmara'>📷</button></div>" +
    "<div id='fpzCamBox'></div><div id='fpzRes' class='pilha8' style='margin-top:8px'></div>" +
    "<button class='lk' id='fpzManual' style='margin-top:6px'>+ Artigo que não está no catálogo</button></section>" +
    "<section class='card' style='padding:14px 16px' id='fpzLista'></section>" +
    "<section class='card' style='padding:14px 16px'><h3 style='margin:0 0 8px'>Documentos feitos</h3><div id='fpzDocs' class='mut'>A carregar…</div></section>";
  var i = $("#fpzTxt");
  i.oninput = function () { clearTimeout(FPZ.temp); var v = i.value; FPZ.temp = setTimeout(function () { fpzPesquisar(v, false); }, 300); };
  i.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); clearTimeout(FPZ.temp); fpzPesquisar(i.value, true); } };   // leitor USB acaba em Enter
  $("#fpzCam").onclick = function () { CAM ? camParar() : camAbrir("#fpzCamBox", "#fpzCam", function (t) { $("#fpzTxt").value = t; fpzPesquisar(t, true); }, true); };
  $("#fpzManual").onclick = fpzManual;
  fpzDesenharRes(); fpzDesenhar();
  await fpzCarregarDados();
}

async function fpzCarregarDados() {
  try {
    var q = await Promise.all([
      sb.from("msb_fora_prazo").select("id,numero,dia,margem,linhas,total_c,criado_por_nome,criado_em,anulado_em,anulado_motivo").eq("estacao", EST).order("id", {ascending: false}).limit(50),
      sb.from("msb_artigo_iva").select("poscode,taxa").eq("estacao", EST),
      sb.from("msb_kms_config").select("dados,assinatura").eq("id", 1).maybeSingle(),
      sb.from("msb_fora_prazo_envios").select("fora_prazo_id,para,estado,erro,criado_em").eq("estacao", EST).order("id", {ascending: false}).limit(200)]);
    if (q[0].error) throw q[0].error;
    FPZ.docs = q[0].data || [];
    FPZ.iva = {}; (q[1].data || []).forEach(function (x) { FPZ.iva[x.poscode] = x.taxa; });
    FPZ.assin = q[2].data && q[2].data.assinatura || null; FPZ.nomeAssin = q[2].data && q[2].data.dados && q[2].data.dados.nome || "";
    FPZ.emailContab = q[2].data && q[2].data.dados && q[2].data.dados.email_contab || "";
    FPZ.envios = {}; (q[3].data || []).forEach(function (x) { (FPZ.envios[x.fora_prazo_id] = FPZ.envios[x.fora_prazo_id] || []).push(x); });
  } catch (e) { var d = $("#fpzDocs"); if (d) d.innerHTML = "<span class='bad'>⚠ " + esc(falhou(e)) + "</span>"; return; }
  fpzDesenharDocs();
}

/* procura no catálogo da estação aberta; direto=true (câmara/Enter) junta logo se o código de barras der um só artigo */
async function fpzPesquisar(t, direto) {
  t = String(t || "").trim(); var n = ++FPZ.pedido;
  if (t.length < 2) { FPZ.res = null; FPZ.msg = ""; return fpzDesenharRes(); }
  FPZ.msg = "A procurar…"; fpzDesenharRes();
  var r = await sb.rpc("msb_artigos_pesquisar", {p_estacao: EST, p_texto: t});
  if (n !== FPZ.pedido) return;
  if (r.error) { FPZ.res = null; FPZ.msg = "⚠ " + falhou(r.error); return fpzDesenharRes(); }
  var L = r.data || [], porBarras = L.filter(function (a) { return a.cod_barras; });
  FPZ.msg = "";
  if (direto && porBarras.length === 1) { FPZ.res = null; $("#fpzTxt").value = ""; fpzDesenharRes(); return fpzJuntar(porBarras[0], porBarras[0].quantidade || 1); }
  FPZ.res = L; fpzDesenharRes();
  if (direto && !L.length) { FPZ.msg = "❌ «" + t + "» não está no catálogo do CBOS desta estação. Use «+ Artigo que não está no catálogo»."; fpzDesenharRes(); }
}
function fpzDesenharRes() {
  var box = $("#fpzRes"); if (!box) return;
  if (FPZ.msg) { box.innerHTML = "<div class='mut'>" + esc(FPZ.msg) + "</div>"; return; }
  if (!FPZ.res) { box.innerHTML = ""; return; }
  if (!FPZ.res.length) { box.innerHTML = "<div class='mut'>Nenhum artigo encontrado.</div>"; return; }
  box.innerHTML = FPZ.res.slice(0, 15).map(function (a, k) {
    var cx = a.quantidade > 1 ? " · caixa de " + a.quantidade : "";
    return "<button class='btn fpz-res' data-k='" + k + "' style='text-align:left;justify-content:flex-start;min-height:48px;width:100%'><span><b>" + esc(a.nome) + "</b><br><span class='mut' style='font-size:12px'>" +
      (a.pvp_c != null && a.pvp_c < 9999 ? fmt(a.pvp_c) + " €" : "sem preço") + " · CBOS " + esc(a.poscode) + cx + "</span></span></button>";
  }).join("");
  box.querySelectorAll(".fpz-res").forEach(function (b) { b.onclick = function () { var a = FPZ.res[+b.dataset.k]; FPZ.res = null; $("#fpzTxt").value = ""; fpzDesenharRes(); fpzJuntar(a, a.cod_barras && a.quantidade > 1 ? a.quantidade : 1); }; });
}

/* o preço 99,99 € do catálogo é marcador de «sem preço», não preço real */
function fpzPrecoValido(c) { return c != null && c > 0 && c < 9999; }
async function fpzJuntar(a, q) {
  var l = FPZ.linhas.filter(function (x) { return x.poscode && x.poscode === a.poscode; })[0];
  if (l) { l.qtd += q; return fpzMudou(); }
  var pvp = a.pvp_c, manual = false;
  if (!fpzPrecoValido(pvp)) {
    pvp = await fpzPedirPreco(a.nome); if (pvp == null) return; manual = true;
  }
  FPZ.linhas.push({poscode: a.poscode, cod: a.cod_barras || a.poscode, nome: a.nome, validade: null, qtd: q, pvp_c: pvp, iva: FPZ.iva[a.poscode] || FORA_PRAZO.ivaSugerido(a.nome), manual: manual});
  fpzMudou();
}
async function fpzPedirPreco(nome) {
  var v = await msbPergunta("«" + nome + "» não tem preço no catálogo. Preço de venda ao público, com IVA (ex.: 1,50):", "", "Usar este preço");
  if (v == null) return null;
  var c = Math.round(parseFloat(String(v).replace(/\s/g, "").replace(",", ".")) * 100);
  if (!(c > 0 && c < 999900)) { msbErro("Preço inválido."); return null; }
  return c;
}
async function fpzManual() {
  var nome = await msbPergunta("Nome do artigo:", "", "Seguinte"); if (nome == null) return;
  nome = String(nome).trim(); if (nome.length < 2) return msbErro("Escreva o nome do artigo.");
  var pvp = await fpzPedirPreco(nome); if (pvp == null) return;
  FPZ.linhas.push({poscode: null, cod: null, nome: nome.slice(0, 120), validade: null, qtd: 1, pvp_c: pvp, iva: FORA_PRAZO.ivaSugerido(nome), manual: true});
  fpzMudou();
}
function fpzMudou() { fpzGuardar(); fpzDesenhar(); }

function fpzDesenhar() {
  var box = $("#fpzLista"); if (!box) return;
  var t = FORA_PRAZO.totais(FPZ.linhas);
  if (!FPZ.linhas.length) { box.innerHTML = "<h3 style='margin:0 0 6px'>Lista</h3><div class='mut'>Ainda não há artigos. Leia o primeiro código.</div><div id='fpzMsg'></div>"; return; }
  box.innerHTML = "<h3 style='margin:0 0 6px'>Lista (" + t.n + " artigo" + (t.n > 1 ? "s" : "") + ")</h3>" +
    FPZ.linhas.map(function (l, k) {
      var cu = FORA_PRAZO.custo(l.pvp_c, l.iva, 1), ct = FORA_PRAZO.custo(l.pvp_c, l.iva, l.qtd);
      return "<div class='fpz-linha' style='border-top:1px solid var(--linha,#e5e7eb);padding:10px 0'>" +
        "<div style='display:flex;justify-content:space-between;gap:8px;align-items:flex-start'><b style='font-size:15px'>" + esc(l.nome) + "</b>" +
        "<button class='lk risco fpz-x' data-k='" + k + "' aria-label='Tirar " + esc(l.nome) + "'>✕</button></div>" +
        "<div style='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px'>" +
        "<button class='btn fpz-pvp' data-k='" + k + "' style='min-height:40px'>PVP " + fmt(l.pvp_c) + " €" + (l.manual ? " ✏️" : "") + "</button>" +
        "<select class='fpz-iva' data-k='" + k + "' aria-label='Taxa de IVA' style='min-height:40px'>" + FORA_PRAZO.TAXAS.map(function (x) { return "<option value='" + x + "'" + (x === l.iva ? " selected" : "") + ">IVA " + x + " %</option>"; }).join("") + "</select>" +
        "<label style='display:flex;align-items:center;gap:4px;font-size:13px'>Validade <input type='date' class='fpz-val' data-k='" + k + "' value='" + esc(l.validade || "") + "' aria-label='Data de validade' style='min-height:40px'></label>" +
        "<span style='margin-left:auto;display:flex;align-items:center;gap:6px'><button class='btn fpz-menos' data-k='" + k + "' style='min-width:44px;min-height:44px' aria-label='Menos um'>−</button>" +
        "<b style='min-width:28px;text-align:center;font-size:18px'>" + l.qtd + "</b><button class='btn fpz-mais' data-k='" + k + "' style='min-width:44px;min-height:44px' aria-label='Mais um'>+</button></span></div>" +
        "<div class='mut' style='font-size:12px;margin-top:4px'>Custo " + fmt(cu) + " € × " + l.qtd + " = <b>" + fmt(ct) + " €</b>" + (l.cod ? " · " + esc(l.cod) : "") + "</div></div>";
    }).join("") +
    "<div style='background:#F3F6FB;border-radius:12px;padding:12px;display:flex;justify-content:space-between;align-items:baseline;margin:8px 0'><span class='mut'>" + t.un + " unidades · custo sem IVA</span><b style='font-size:22px'>" + fmt(t.c) + " €</b></div>" +
    "<label style='display:flex;align-items:center;gap:8px;margin:6px 0 10px'>Data do abate <input type='date' id='fpzDia' value='" + esc(FPZ.dia) + "' style='min-height:44px'></label>" +
    "<div class='pilha8'><button class='btn p g' id='fpzGravar'>📄 Gravar e gerar o PDF</button><button class='lk risco' id='fpzLimpar'>Limpar a lista</button></div><div id='fpzMsg'></div>";
  var linha = function (b) { return FPZ.linhas[+b.dataset.k]; };
  box.querySelectorAll(".fpz-mais").forEach(function (b) { b.onclick = function () { linha(b).qtd++; fpzMudou(); }; });
  box.querySelectorAll(".fpz-menos").forEach(function (b) { b.onclick = function () { var l = linha(b); if (l.qtd > 1) { l.qtd--; fpzMudou(); } }; });
  box.querySelectorAll(".fpz-x").forEach(function (b) { b.onclick = function () { FPZ.linhas.splice(+b.dataset.k, 1); fpzMudou(); }; });
  box.querySelectorAll(".fpz-iva").forEach(function (s) { s.onchange = function () { var l = FPZ.linhas[+s.dataset.k]; l.iva = +s.value; if (l.poscode) FPZ.iva[l.poscode] = l.iva; fpzMudou(); }; });
  box.querySelectorAll(".fpz-val").forEach(function (s) { s.onchange = function () { FPZ.linhas[+s.dataset.k].validade = s.value || null; fpzGuardar(); }; });
  box.querySelectorAll(".fpz-pvp").forEach(function (b) { b.onclick = async function () { var l = linha(b), c = await fpzPedirPreco(l.nome); if (c == null) return; l.pvp_c = c; l.manual = true; fpzMudou(); }; });
  $("#fpzDia").onchange = function () { FPZ.dia = this.value; fpzGuardar(); };
  $("#fpzLimpar").onclick = async function () { if (await msbConfirma("Tirar todos os artigos da lista? (nada está gravado)", "Limpar")) { FPZ.linhas = []; fpzMudou(); } };
  $("#fpzGravar").onclick = fpzGravar;
}

async function fpzGravar() {
  if (FPZ.gravando || !FPZ.linhas.length) return;
  var t = FORA_PRAZO.totais(FPZ.linhas);
  if (!FPZ.dia) return msbErro("Escolha a data do abate.");
  if (!await msbConfirma("Gravar " + t.n + " artigo(s), " + t.un + " unidades, custo " + fmt(t.c) + " € sem IVA, com data " + FPZ.dia.split("-").reverse().join("/") + "? Depois de gravado tem número e não se muda (pode anular-se).", "Gravar")) return;
  FPZ.gravando = true; $("#fpzMsg").innerHTML = "<span class='mut'>A gravar…</span>";
  var r = await sb.rpc("msb_fora_prazo_gravar", {p_estacao: EST, p_dia: FPZ.dia, p_linhas: FPZ.linhas});
  FPZ.gravando = false;
  if (r.error) { $("#fpzMsg").innerHTML = "<span class='bad'>✖ " + esc(falhou(r.error)) + "</span>"; return; }
  var doc = r.data;
  FPZ.linhas = []; FPZ.dia = new Date().toLocaleDateString("sv-SE"); fpzGuardar();
  await fpzCarregarDados(); fpzDesenhar();
  var m = $("#fpzMsg"); if (m) m.innerHTML = "<span class='ok'>✔ Gravado com o n.º " + esc(doc.numero) + ". O PDF está em «Documentos feitos».</span>";
  fpzPdf(doc, true);
}

function fpzDesenharDocs() {
  var box = $("#fpzDocs"); if (!box) return;
  if (!FPZ.docs.length) { box.innerHTML = "Ainda não há documentos nesta estação."; return; }
  box.classList.remove("mut");
  box.innerHTML = FPZ.docs.map(function (d, k) {
    var un = d.linhas.reduce(function (s, l) { return s + l.qtd; }, 0);
    return "<div style='border-top:1px solid var(--linha,#e5e7eb);padding:10px 0'><div style='display:flex;justify-content:space-between;gap:8px'><b>" + esc(d.numero) + "</b><b>" + fmt(d.total_c) + " €</b></div>" +
      "<div class='mut' style='font-size:13px'>" + d.dia.split("-").reverse().join("/") + " · " + d.linhas.length + " artigos, " + un + " un. · " + esc(d.criado_por_nome || "") + "</div>" +
      (d.anulado_em ? "<div class='bad' style='font-size:13px'>❌ Anulado: " + esc(d.anulado_motivo || "") + "</div>" : fpzEnvioTxt(d.id)) +
      "<div class='bar' style='margin-top:6px'><button class='btn mini fpz-pdf' data-k='" + k + "'>📄 PDF</button>" +
      (d.anulado_em ? "" : "<button class='btn mini fpz-env' data-k='" + k + "'>📧 " + (fpzEnviado(d.id) ? "Enviar outra vez" : "Enviar à contabilidade") + "</button>") +
      (d.anulado_em ? "" : "<button class='lk risco fpz-anular' data-k='" + k + "'>Anular</button>") + "</div></div>";
  }).join("");
  box.querySelectorAll(".fpz-pdf").forEach(function (b) { b.onclick = function () { fpzPdf(FPZ.docs[+b.dataset.k], true); }; });
  box.querySelectorAll(".fpz-env").forEach(function (b) { b.onclick = function () { fpzEnviar(FPZ.docs[+b.dataset.k], b); }; });
  box.querySelectorAll(".fpz-anular").forEach(function (b) { b.onclick = async function () {
    var d = FPZ.docs[+b.dataset.k], m = await msbPergunta("Anular o documento " + d.numero + "? Fica guardado, marcado como anulado. Motivo:", "", "Anular");
    if (m == null) return;
    var r = await sb.rpc("msb_fora_prazo_anular", {p_id: d.id, p_motivo: m});
    if (r.error) return msbErro(falhou(r.error));
    await fpzCarregarDados();
  }; });
}

function fpzEnviado(id) { return (FPZ.envios[id] || []).filter(function (e) { return e.estado === "enviado"; })[0]; }
function fpzEnvioTxt(id) {
  var ok = fpzEnviado(id), ult = (FPZ.envios[id] || [])[0];
  var q = function (t) { return new Date(t).toLocaleString("pt-PT", {day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"}).replace(",", ""); };
  return (ok ? "<div class='ok' style='font-size:13px'>✅ Enviado à contabilidade a " + q(ok.criado_em) + " (" + esc(ok.para) + ")</div>" : "") +
    (ult && ult.estado === "falhou" ? "<div class='bad' style='font-size:13px'>❌ Último envio falhou (" + q(ult.criado_em) + "): " + esc(ult.erro || "") + "</div>" : "");
}
async function fpzEnviar(d, b) {
  var para = FPZ.emailContab || "a contabilidade";
  if (!await msbConfirma((fpzEnviado(d.id) ? "Este documento já foi enviado. Enviar outra vez " : "Enviar ") + "o " + d.numero + " (" + fmt(d.total_c) + " €) para " + para + ", com cópia para si?", "Enviar")) return;
  b.disabled = true; b.textContent = "A enviar…";
  var erro = null;
  try {
    var r = await sb.functions.invoke("msb-fora-prazo-email", {body: {id: d.id}});
    if (r.error) { try { erro = (await r.error.context.json()).erro; } catch (e) { erro = falhou(r.error); } }
    else if (!(r.data && r.data.ok)) erro = (r.data && r.data.erro) || "Resposta inesperada do servidor.";
  } catch (e) { erro = falhou(e); }
  await fpzCarregarDados();
  if (erro) msbErro(erro); else if (window.msbAviso) msbAviso("✔ Enviado para " + para + ".");
}
var fpzMarca = null;
async function fpzPdf(d, partilhar) {
  try {
    await carregarPdfLib();
    if (!fpzMarca) { try { fpzMarca = new Uint8Array(await (await fetch("marca_pdf.png")).arrayBuffer()); } catch (e) { fpzMarca = null; } }
    var bytes = await FORA_PRAZO.pdf(window.PDFLib, {estacao: EST, numero: d.numero, dia: d.dia, margem: d.margem, linhas: d.linhas, total_c: d.total_c,
      assin: FPZ.assin, nome_assin: FPZ.nomeAssin, marca: fpzMarca, gerado: new Date().toLocaleString("pt-PT"),
      anulado: d.anulado_em ? (d.anulado_motivo || "sem motivo") : null});
    var nome = "Fora_de_prazo_" + d.numero + ".pdf";
    if (partilhar && fpzPodePartilhar()) {
      try { await navigator.share({files: [new File([bytes], nome, {type: "application/pdf"})], title: "Artigos fora de prazo " + d.numero, text: "Artigos fora de prazo " + d.numero + " (" + fmt(d.total_c) + " € sem IVA)."}); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], {type: "application/pdf"})); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  } catch (e) { msbErro("Não consegui fazer o PDF: " + falhou(e)); }
}
function fpzPodePartilhar() { try { return !!(navigator.canShare && navigator.canShare({files: [new File(["x"], "x.pdf", {type: "application/pdf"})]})); } catch (e) { return false; } }
