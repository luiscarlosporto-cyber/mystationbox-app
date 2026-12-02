/* mystationbox · Compras → Encomendas a fornecedores (dono, 02/12/2026: «sempre que envio, por email ou mensagem, a lista
 * fica com número de encomenda e numa secção própria»). Só administrador. Mostra as listas já enviadas (msb_compras_listas,
 * estado «enviada») com o número, a data, o fornecedor, os artigos, por onde seguiu e se a mercadoria já chegou.
 * «👁 Ver» e «📄 PDF» refazem a nota de encomenda com encomenda_regras.js; «✓ Recebida» grava recebida_em/recebida_por
 * (a única coisa que a base de dados deixa mudar numa lista enviada). */
"use strict";
var EFN = {mes: null, forn: "", q: "", L: null, F: []};

function efnMeses() {
  var h = new Date().toLocaleDateString("en-CA", {timeZone: "Europe/Lisbon"}).slice(0, 7), L = [], p = h.split("-"), a = +p[0], m = +p[1];
  for (var k = 0; k < 12; k++) { L.push(a + "-" + String(m).padStart(2, "0")); m--; if (!m) { m = 12; a--; } }
  return L;
}
function efnMesTxt(m) { return new Date(m + "-15").toLocaleDateString("pt-PT", {month: "long", year: "numeric"}); }
function efnData(t) { return t ? new Date(t).toLocaleString("pt-PT", {timeZone: "Europe/Lisbon", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"}) : ""; }

async function carregarEncomendasForn() {
  var box = $("#efnCorpo"); if (!box) return;
  if (!ADMIN || window.GESTOR) { box.innerHTML = "<div class='card p14'>Só o administrador vê as encomendas a fornecedores.</div>"; return; }
  if (!EFN.mes) EFN.mes = efnMeses()[0];
  box.innerHTML = "<div class='card p14 mut'>A carregar…</div>";
  try {
    var de = EFN.mes + "-01", p = EFN.mes.split("-"), ate = (+p[1] === 12 ? (+p[0] + 1) + "-01" : p[0] + "-" + String(+p[1] + 1).padStart(2, "0")) + "-01";
    var q = await Promise.all([
      sb.from("msb_compras_listas").select("id,fornecedor_id,nota,enviada_em,canal,numero,email_para,recebida_em,msb_compras_itens(id,poscode,nome,qtd,unidade,tirado_em)")
        .eq("estacao", EST).eq("estado", "enviada").gte("enviada_em", de).lt("enviada_em", ate).order("enviada_em", {ascending: false}),
      sb.from("msb_fornecedores").select("id,nome").eq("estacao", EST)
    ]);
    if (q[0].error) throw q[0].error;
    EFN.L = q[0].data || []; EFN.F = q[1].data || [];
  } catch (e) { box.innerHTML = "<div class='card msgErr p12'>✖ " + esc(falhou(e)) + "</div>"; return; }
  efnDesenhar();
}
function efnItens(l) { return (l.msb_compras_itens || []).filter(function (i) { return !i.tirado_em; }).sort(function (a, b) { return a.id - b.id; }); }
function efnFornNome(id) { return (EFN.F.find(function (f) { return f.id === id; }) || {nome: "?"}).nome; }
function efnNota(l) {
  return {numero: l.numero || "sem número", data: new Date(l.enviada_em).toLocaleDateString("en-CA", {timeZone: "Europe/Lisbon"}), empresa: ENCOMENDA.EMPRESA[EST], loja: ENCOMENDA.LOJA[EST] || EST,
    fornecedor: efnFornNome(l.fornecedor_id), itens: ENCOMENDA.paraEnvio(efnFornNome(l.fornecedor_id), efnItens(l)), nota: l.nota, assinatura: ENCOMENDA.ASSINATURA};
}
function efnDesenhar() {
  var box = $("#efnCorpo"); if (!box || !EFN.L) return;
  var est = (ESTS.find(function (e) { return e.id === EST; }) || {}).short_name || EST, q = EFN.q.trim().toLowerCase();
  var L = EFN.L.filter(function (l) {
    if (EFN.forn && l.fornecedor_id !== +EFN.forn) return false;
    if (!q) return true;
    return (l.numero || "").toLowerCase().indexOf(q) >= 0 || efnItens(l).some(function (i) { return (i.nome + " " + (i.poscode || "")).toLowerCase().indexOf(q) >= 0; });
  });
  var porChegar = EFN.L.filter(function (l) { return !l.recebida_em; }).length;
  var fs = {}; EFN.L.forEach(function (l) { fs[l.fornecedor_id] = 1; });
  var h = "<section class='card p14'><div class='lcf-topo'><h2 class='m0'>📦 Encomendas enviadas a fornecedores · " + esc(est) + "</h2><button class='btn' id='efnIrLcf'>🧾 Nova encomenda a fornecedor</button></div>" +
    "<p class='mut nota'>Tudo o que foi enviado, por email, WhatsApp ou SMS, cada envio com o seu número. Quando a mercadoria chegar, carregue em «✓ Recebida».</p>" +
    "<div class='efn-filt'><select id='efnMes' aria-label='Mês'>" + efnMeses().map(function (m) { return "<option value='" + m + "'" + (m === EFN.mes ? " selected" : "") + ">" + efnMesTxt(m) + "</option>"; }).join("") + "</select>" +
    "<select id='efnForn' aria-label='Fornecedor'><option value=''>Todos os fornecedores</option>" + Object.keys(fs).map(function (id) { return "<option value='" + id + "'" + (String(EFN.forn) === id ? " selected" : "") + ">" + esc(efnFornNome(+id)) + "</option>"; }).join("") + "</select>" +
    "<input id='efnQ' placeholder='Procurar artigo ou n.º' value='" + esc(EFN.q) + "'></div>" +
    "<p class='m0 f13'>" + EFN.L.length + (EFN.L.length === 1 ? " encomenda" : " encomendas") + " em " + efnMesTxt(EFN.mes) + (porChegar ? " · <b>" + porChegar + " por chegar</b>" : "") + "</p></section>";
  if (!L.length) h += "<section class='card p14 mut'>" + (EFN.L.length ? "Nenhuma encomenda com estes filtros." : "Nenhuma encomenda enviada neste mês.") + "</section>";
  else h += "<section class='card p14'><div class='sc'><table class='t w100 efn-t'><thead><tr><th>N.º</th><th>Data</th><th>Fornecedor</th><th>Artigos</th><th>Enviada por</th><th>Estado</th><th></th></tr></thead><tbody>" +
    L.map(function (l) {
      var I = efnItens(l), via = FORN.ENVIO[l.canal] || l.canal || "—";
      return "<tr><td class='efn-n'>" + esc(l.numero || "—") + "</td><td>" + efnData(l.enviada_em) + "</td><td><b>" + esc(efnFornNome(l.fornecedor_id)) + "</b></td>" +
        "<td>" + I.length + (I.length === 1 ? " artigo" : " artigos") + "<div class='mut f13'>" + esc(I.slice(0, 3).map(function (i) { return i.nome; }).join(", ") + (I.length > 3 ? "…" : "")) + "</div></td>" +
        "<td>" + esc(via) + (l.email_para ? "<div class='mut f13'>" + esc(l.email_para) + "</div>" : "") + "</td>" +
        "<td>" + (l.recebida_em ? "<span class='sugNa'>✓ Recebida " + efnData(l.recebida_em).slice(0, 5) + "</span>" : "<span class='efn-esp'>⏳ Por chegar</span>") + "</td>" +
        "<td class='efn-b'><button class='mini' data-ver='" + l.id + "'>👁 Ver</button><button class='mini' data-pdf='" + l.id + "'>📄 PDF</button>" +
        (efnPodePartilhar() ? "<button class='mini' data-part='" + l.id + "'>📤 Partilhar PDF</button>" : "") +
        (l.recebida_em ? "<button class='lk' data-desfaz='" + l.id + "'>desfazer</button>" : "<button class='mini az' data-rec='" + l.id + "'>✓ Recebida</button>") + "</td></tr>";
    }).join("") + "</tbody></table></div></section>";
  box.innerHTML = h;
  $("#efnIrLcf").onclick = function () { ir("lcf"); };
  $("#efnMes").onchange = function () { EFN.mes = this.value; carregarEncomendasForn(); };
  $("#efnForn").onchange = function () { EFN.forn = this.value; efnDesenhar(); };
  $("#efnQ").oninput = function () { EFN.q = this.value; var p = this.selectionStart; efnDesenhar(); var n = $("#efnQ"); n.focus(); n.setSelectionRange(p, p); };
  var lista = function (id) { return EFN.L.find(function (l) { return l.id === +id; }); };
  box.querySelectorAll("[data-ver]").forEach(function (b) { b.onclick = function () { efnVer(lista(b.dataset.ver)); }; });
  box.querySelectorAll("[data-pdf]").forEach(function (b) { b.onclick = function () { efnPdf(lista(b.dataset.pdf), b); }; });
  box.querySelectorAll("[data-part]").forEach(function (b) { b.onclick = function () { efnPdf(lista(b.dataset.part), b, true); }; });
  box.querySelectorAll("[data-rec]").forEach(function (b) { b.onclick = function () { efnRecebida(lista(b.dataset.rec), true); }; });
  box.querySelectorAll("[data-desfaz]").forEach(function (b) { b.onclick = function () { if (window.confirm("Voltar a pôr esta encomenda como «por chegar»?")) efnRecebida(lista(b.dataset.desfaz), false); }; });
}
function efnVer(l) {
  var d = efnNota(l), dl = document.createElement("dialog"); dl.className = "avDlg"; document.body.appendChild(dl);
  dl.innerHTML = "<div class='avDlg-cab'><b>Nota de encomenda N.º " + esc(d.numero) + "</b><button class='np-x' aria-label='Fechar'>✕</button></div><div class='avDlg-corpo'>" +
    "<p class='mut f13 m0'>Enviada " + efnData(l.enviada_em) + " por " + esc(FORN.ENVIO[l.canal] || l.canal || "—") + (l.email_para ? " para " + esc(l.email_para) : "") + "</p>" +
    "<iframe class='lcf-prev' title='Nota de encomenda' sandbox></iframe></div>";
  dl.querySelector("iframe").srcdoc = ENCOMENDA.html(d);
  dl.querySelector(".np-x").onclick = function () { dl.close(); dl.remove(); };
  dl.showModal();
}
/* 📤 Partilhar PDF (02/12/2026): no telemóvel, manda a nota em PDF para o WhatsApp do fornecedor (o mesmo layout do email) */
function efnPodePartilhar() { try { return !!(navigator.canShare && navigator.canShare({files: [new File(["x"], "x.pdf", {type: "application/pdf"})]})); } catch (e) { return false; } }
async function efnPdf(l, b, partilhar) {
  b.disabled = true;
  try {
    await carregarPdfLib(); var d = efnNota(l), bytes = await ENCOMENDA.pdf(window.PDFLib, d);
    if (partilhar) {
      var fx = new File([bytes], "Nota_de_encomenda_" + (l.numero || l.id) + ".pdf", {type: "application/pdf"});
      try { await navigator.share({files: [fx], title: ENCOMENDA.assunto(d), text: ENCOMENDA.assunto(d)}); b.disabled = false; return; }
      catch (e) { if (e && e.name === "AbortError") { b.disabled = false; return; } }   // sem partilha: descarrega
    }
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], {type: "application/pdf"})); a.download = "Nota_de_encomenda_" + (l.numero || l.id) + ".pdf";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  } catch (e) { status(false, "⚠ " + falhou(e)); }
  b.disabled = false;
}
async function efnRecebida(l, sim) {
  var v = sim ? {recebida_em: new Date().toISOString(), recebida_por: EU.id} : {recebida_em: null, recebida_por: null};
  var r = await sb.from("msb_compras_listas").update(v).eq("id", l.id).eq("estado", "enviada");
  if (r.error) return status(false, "⚠ " + falhou(r.error));
  l.recebida_em = v.recebida_em; efnDesenhar();
}
