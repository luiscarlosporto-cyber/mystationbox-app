/* mystationbox · Stock → Preços do catálogo (ficheiro precos_catalogo.js; precos.js é o dos preços ENSE)
 * Antes: (16/12/2026, dono: «opção para consultar preços do catálogo, nome, código de barras
 * com função ler… só para administrador»). Só leitura do catálogo do CBOS já carregado: preço nas duas estações lado a lado,
 * preço anterior, todos os códigos de barras e o fornecedor das Compras. Pesquisa e câmara iguais às de Artigos (msb_artigos_pesquisar,
 * camAbrir de artigos.js). Sem preço de custo: o catálogo do CBOS não o tem. */
"use strict";
var PRC = {t: "", res: null, msg: "", pedido: 0, temp: null};
var PRC_EST = [["sto", "ST", "Santo Tirso", "#0B3D91"], ["pnf", "PN", "Penafiel", "#6D28D9"]];

function carregarPrecosCat() {   // nome próprio: carregarPrecos é dos preços ENSE (app/precos.js)
  var box = $("#prcCorpo"); if (!box || !ADMIN) return;
  box.innerHTML = "<section class='card' style='padding:14px 16px'><h2 style='margin:0 0 10px'>Preços do catálogo</h2>" +
    "<div style='display:flex;gap:8px'><input id='prcTxt' type='search' autocomplete='off' enterkeyhint='search' placeholder='Nome, código CBOS ou código de barras' aria-label='Pesquisar preço' style='flex:1;min-width:0;font-size:17px;min-height:48px'>" +
    "<button id='prcCam' class='btn p' style='min-width:56px;min-height:48px' aria-label='Ler código de barras com a câmara'>📷</button></div>" +
    "<div id='prcCamBox'></div><p class='mut' id='prcCat' style='margin:8px 0 0;font-size:13px'></p></section><div id='prcRes' class='pilha8'></div>";
  var i = $("#prcTxt"); i.value = PRC.t;
  i.oninput = function () { clearTimeout(PRC.temp); var v = i.value; PRC.temp = setTimeout(function () { prcPesquisar(v); }, 300); };
  i.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); clearTimeout(PRC.temp); prcPesquisar(i.value); } };   // leitor USB
  $("#prcCam").onclick = function () { CAM ? camParar() : prcCamAbrir(); };
  prcDesenhar(); prcCatData();
  if (PRC.abrirCam) { PRC.abrirCam = false; prcCamAbrir(); } else if (matchMedia("(pointer:fine)").matches) i.focus();
}
function prcCamAbrir() { camAbrir("#prcCamBox", "#prcCam", function (txt) { $("#prcTxt").value = txt; prcPesquisar(txt); }); }
async function prcCatData() {
  var r = await sb.from("msb_catalogo_cbos").select("estacao,importado_em").order("importado_em", {ascending: false}).limit(1);
  var el = $("#prcCat"); if (el && r.data && r.data[0]) el.textContent = "Catálogo atualizado a " + new Date(r.data[0].importado_em).toLocaleDateString("pt-PT") + ".";
}

async function prcPesquisar(t) {
  PRC.t = t = String(t || "").trim(); var n = ++PRC.pedido;
  if (t.length < 2) { PRC.res = null; PRC.msg = ""; return prcDesenhar(); }
  PRC.msg = "A procurar…"; prcDesenhar();
  try {
    // os códigos CBOS são os mesmos nas duas estações: procura em cada uma e junta (um artigo pode existir só numa)
    var R = await Promise.all(PRC_EST.map(function (e) { return sb.rpc("msb_artigos_pesquisar", {p_estacao: e[0], p_texto: t}); }));
    R.forEach(function (r) { if (r.error) throw r.error; });
    if (n !== PRC.pedido) return;
    var vistos = {}, L = [], porBarras = null;
    R.forEach(function (r) { (r.data || []).forEach(function (a) { if (a.cod_barras && !porBarras) porBarras = a.cod_barras; if (!vistos[a.poscode]) { vistos[a.poscode] = 1; L.push(a.poscode); } }); });
    L = L.slice(0, 40);
    if (!L.length) { PRC.res = []; PRC.porBarras = null; PRC.msg = ""; return prcDesenhar(); }
    var q = await Promise.all([
      sb.from("msb_catalogo_cbos").select("estacao,poscode,nome,categoria,estado,pvp_c,pvp_antes_c,importado_em").in("poscode", L),
      sb.from("msb_catalogo_barras").select("estacao,poscode,cod_barras,quantidade").in("poscode", L).eq("ativo", true),
      sb.from("msb_artigo_fornecedor").select("estacao,poscode,fornecedor_id").in("poscode", L),
      sb.from("msb_fornecedores").select("id,nome")]);
    q.forEach(function (r) { if (r.error) throw r.error; });
    if (n !== PRC.pedido) return;
    var forn = {}; (q[3].data || []).forEach(function (f) { forn[f.id] = f.nome; });
    PRC.res = L.map(function (pc) {
      var C = (q[0].data || []).filter(function (x) { return x.poscode === pc; }), B = {}, F = {};
      (q[1].data || []).forEach(function (x) { if (x.poscode === pc) B[x.cod_barras] = Math.max(B[x.cod_barras] || 1, x.quantidade || 1); });
      (q[2].data || []).forEach(function (x) { if (x.poscode === pc && forn[x.fornecedor_id]) F[forn[x.fornecedor_id]] = 1; });
      var est = {}; C.forEach(function (x) { est[x.estacao] = x; });
      var c0 = est[EST] || C[0] || {};
      return {poscode: pc, nome: c0.nome || pc, categoria: c0.categoria, est: est, barras: B, forn: Object.keys(F)};
    });
    PRC.porBarras = porBarras; PRC.msg = "";
  } catch (e) { if (n !== PRC.pedido) return; PRC.res = null; PRC.msg = "⚠ " + falhou(e); }
  prcDesenhar();
}

function prcDesenhar() {
  var box = $("#prcRes"); if (!box) return;
  if (PRC.msg) { box.innerHTML = "<div class='mut'>" + esc(PRC.msg) + "</div>"; return; }
  if (!PRC.res) { box.innerHTML = "<div class='mut'>Escreva parte do nome, o código CBOS, ou leia o código de barras com o botão da câmara.</div>"; return; }
  if (!PRC.res.length) { box.innerHTML = "<div>❌ Nenhum artigo encontrado para «" + esc(PRC.t) + "».</div>"; return; }
  box.innerHTML = (PRC.porBarras ? "<div>✅ Encontrado pelo código de barras " + esc(PRC.porBarras) + "</div>" : "") + PRC.res.map(prcCartao).join("") +
    (PRC.res.length >= 40 ? "<div class='mut'>Mostram-se os primeiros 40. Escreva mais palavras para afinar.</div>" : "");
}

function prcCartao(a) {
  var p = PRC_EST.map(function (e) { var x = a.est[e[0]]; return x && x.pvp_c != null ? x.pvp_c : null; });
  var dif = p[0] != null && p[1] != null && p[0] !== p[1];
  var estado = PRC_EST.map(function (e) { var x = a.est[e[0]]; return x && x.estado; }).filter(Boolean)[0];
  var caixa = function (e) {
    var x = a.est[e[0]];
    var preco = x && x.pvp_c != null ? fmt(x.pvp_c) + " €" : "—";
    var antes = !x ? "não existe nesta estação" : x.pvp_antes_c != null && x.pvp_antes_c !== x.pvp_c ? "antes " + fmt(x.pvp_antes_c) + " € · " + new Date(x.importado_em).toLocaleDateString("pt-PT", {day: "2-digit", month: "2-digit"}) : "sem mudança";
    return "<div style='border-radius:12px;padding:10px;border:1.5px solid " + e[3] + "'><div style='font-size:12px;color:" + e[3] + ";font-weight:600'>" + e[1] + " · " + e[2] + "</div>" +
      "<div style='font-size:22px;font-weight:700;margin-top:2px'>" + preco + "</div><div class='mut' style='font-size:12px'>" + esc(antes) + "</div></div>";
  };
  var B = Object.keys(a.barras);
  return "<section class='card' style='padding:14px 16px;margin:0'>" +
    "<div style='font-weight:700;font-size:17px'>" + esc(a.nome) + "</div>" +
    "<div class='mut' style='font-size:13px;margin:2px 0 12px'>CBOS " + esc(a.poscode) + " · " + esc(CATALOGO_CBOS.familia(a.poscode)) + (estado ? " · " + esc(estado === "Fora do export" ? "fora do catálogo do CBOS" : estado) : "") + "</div>" +
    "<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px'>" + PRC_EST.map(caixa).join("") + "</div>" +
    (dif ? "<div style='background:#FFF4DB;color:#8A5A00;border-radius:10px;padding:8px 10px;font-size:13px;margin-top:8px'>⚠️ Preço diferente nas duas estações (" + fmt(Math.abs(p[0] - p[1])) + " €)</div>" : "") +
    "<div style='margin-top:12px;font-size:13px'><b>Códigos de barras</b><div class='mut' style='line-height:1.6'>" +
    (B.length ? B.map(function (c) { return esc(c) + " · " + (a.barras[c] > 1 ? "caixa de " + a.barras[c] : "1 unidade"); }).join("<br>") : "sem código de barras no CBOS") + "</div></div>" +
    (a.forn.length ? "<div style='margin-top:8px;font-size:13px'><span class='mut'>Fornecedor:</span> " + esc(a.forn.join(", ")) + "</div>" : "") +
    "</section>";
}
