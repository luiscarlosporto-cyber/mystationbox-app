/* mystationbox · Pedidos de tabaco dos funcionários na encomenda de tabaco (dono, 02/12/2026, «Aprovo»).
 * Liga as Compras sugeridas (msb_faltas_itens) à encomenda por aprovar do módulo de stock (orders, estado «pendente»).
 * Regras em tabaco_juntar.js. Antes de mexer, lê a encomenda outra vez da base de dados; só grava se continuar por aprovar.
 * Se o módulo de stock tiver alterações por gravar nessa encomenda, não mexe (avisa). Depois pede ao módulo para recarregar. */
"use strict";
var TABP = {cat: {}, est: null, regra: null, maq: {}};

/* categoria, nome e volume dos artigos do stock, por código CBOS; e a regra da máquina da estação aberta */
async function tabpArtigos(cods) {
  if (TABP.est !== EST) {
    TABP.est = EST; TABP.maq = {};
    var c = await sb.from("msb_config").select("maquina").eq("estacao", EST).maybeSingle();
    TABP.regra = c.data && c.data.maquina && Array.isArray(c.data.maquina.categorias) ? c.data.maquina : null;
  }
  var falta = cods.filter(function (c) { return /^59/.test(c) && !TABP.cat[c]; });
  if (falta.length) {
    var r = await sb.from("products").select("id,repsol_code,name,category,volume_size").in("repsol_code", falta);
    (r.data || []).forEach(function (x) { TABP.cat[x.repsol_code] = x; });
  }
  var ids = cods.map(function (c) { return TABP.cat[c] && TABP.cat[c].id; }).filter(function (id) { return id && !(id in TABP.maq); });
  if (ids.length) {
    var m = await sb.from("product_company").select("product_id,maquina").eq("company_id", EST).in("product_id", ids);
    ids.forEach(function (id) { TABP.maq[id] = false; });
    (m.data || []).forEach(function (x) { TABP.maq[x.product_id] = !!x.maquina; });
  }
  return TABP.cat;
}
function tabpMaquina(poscode) { var p = TABP.cat[poscode]; return !!p && TABACO.naMaquina(TABP.regra, p.category, poscode, TABP.maq[p.id]); }
/* grupo da encomenda de tabaco; null se não for tabaco ou se for da máquina (nunca entra na encomenda) */
function tabpGrupo(poscode) { var p = TABP.cat[poscode]; return p && !tabpMaquina(poscode) ? TABACO.grupo(p.category) : null; }
function tabpFrame() { try { var f = $("#nexFrame"); return f && f.contentWindow; } catch (e) { return null; } }
function tabpModuloOcupado() { var w = tabpFrame(); try { return !!(w && w.eval("typeof ordDirty !== 'undefined' && ordDirty")); } catch (e) { return false; } }
function tabpRecarregarModulo() { var w = tabpFrame(); try { if (w && w.eval("typeof loadOrders")) w.eval("loadOrders()"); } catch (e) { if (typeof NEX_EST !== "undefined") NEX_EST = null; } }

/* junta os itens (msb_faltas_itens com poscode, nome e quem) às encomendas por aprovar; devolve {juntados, ja, espera, erro} */
async function tabpJuntar(itens, est) {
  var out = {juntados: 0, ja: 0, espera: 0, erro: null};
  if (tabpModuloOcupado()) { out.erro = "A encomenda de tabaco tem alterações por gravar no módulo de stock. Aprove ou grave primeiro e tente de novo."; return out; }
  await tabpArtigos(itens.map(function (i) { return i.poscode; }).filter(Boolean));
  var enc = await sb.from("orders").select("id,status,created_at,lines").eq("status", "pendente").eq("company_id", est);
  if (enc.error) { out.erro = falhou(enc.error); return out; }
  var E = enc.data || [];
  for (var k = 0; k < itens.length; k++) {
    var i = itens[k], p = TABP.cat[i.poscode], g = p && TABACO.grupo(p.category);
    if (!g) continue;
    var o = TABACO.encomendaPara(E, g), upd = {decisao: "tabaco", decidido_em: new Date().toISOString(), decidido_por: (typeof sugQuem === "function" ? sugQuem() : "administrador")};
    if (o) {
      var r = TABACO.juntar(o.lines, {repsol_code: i.poscode, nome: p.name || i.nome, categoria: p.category, volume_size: p.volume_size, quem: i.quem || ""});
      if (r.estado === "juntado") {
        var w = await sb.from("orders").update({lines: r.linhas}).eq("id", o.id).eq("status", "pendente").select("id");
        if (w.error || !(w.data || []).length) { out.erro = w.error ? falhou(w.error) : "A encomenda de tabaco deixou de estar por aprovar."; break; }
        o.lines = r.linhas; out.juntados++;
      } else out.ja++;
      Object.assign(upd, {tabaco_order: String(o.id), tabaco_estado: r.estado, tabaco_qtd: r.qtd});
    } else { Object.assign(upd, {tabaco_order: null, tabaco_estado: null, tabaco_qtd: null}); out.espera++; }
    var u = await sb.from("msb_faltas_itens").update(upd).eq("id", i.id);
    if (u.error) { out.erro = falhou(u.error); break; }
    Object.assign(i, upd);
  }
  tabpRecarregarModulo();
  return out;
}
/* encomenda nova só com os pedidos (dono, 02/12/2026: «fazer encomenda só… criar»): uma encomenda por aprovar do grupo g,
   com os artigos pedidos a 1 volume / 1 unidade, como a encomenda manual do módulo de stock. Se entretanto já houver uma
   por aprovar desse grupo, junta-os a essa (tabpJuntar), para nunca ficarem duas. */
async function tabpCriarSo(itens, est, g) {
  if (tabpModuloOcupado()) return {erro: "A encomenda de tabaco tem alterações por gravar no módulo de stock. Aprove ou grave primeiro e tente de novo."};
  await tabpArtigos(itens.map(function (i) { return i.poscode; }).filter(Boolean));
  var I = itens.filter(function (i) { return tabpGrupo(i.poscode) === g; });
  if (!I.length) return {erro: "Não há pedidos deste fornecedor."};
  var enc = await sb.from("orders").select("id,status,created_at,lines").eq("status", "pendente").eq("company_id", est);
  if (enc.error) return {erro: falhou(enc.error)};
  if (TABACO.encomendaPara(enc.data || [], g)) return tabpJuntar(I, est);
  var L = [];
  I.forEach(function (i) { var p = TABP.cat[i.poscode]; L = TABACO.juntar(L, {repsol_code: i.poscode, nome: p.name || i.nome, categoria: p.category, volume_size: p.volume_size, quem: i.quem || ""}).linhas; });
  var r = await sb.from("orders").insert({company_id: est, operator: "Manual", notes: "Pedidos dos funcionários (Compras sugeridas)", lines: L, count_lines: []}).select("id").single();
  if (r.error) return {erro: falhou(r.error)};
  for (var k = 0; k < I.length; k++) {
    var upd = {decisao: "tabaco", decidido_em: new Date().toISOString(), decidido_por: (typeof sugQuem === "function" ? sugQuem() : "administrador"), tabaco_order: String(r.data.id), tabaco_estado: "juntado", tabaco_qtd: 1};
    var u = await sb.from("msb_faltas_itens").update(upd).eq("id", I[k].id); if (u.error) return {erro: falhou(u.error)};
    Object.assign(I[k], upd);
  }
  tabpRecarregarModulo();
  return {juntados: I.length, ja: 0, espera: 0, nova: true};
}
function tabpResumo(o) {
  var t = [];
  if (o.nova) return "Encomenda de tabaco criada com " + o.juntados + (o.juntados === 1 ? " pedido" : " pedidos") + ": está em Compras → Tabaco por aprovar";
  if (o.juntados) t.push(o.juntados + (o.juntados === 1 ? " juntado à encomenda de tabaco" : " juntados à encomenda de tabaco"));
  if (o.ja) t.push(o.ja + " já estava" + (o.ja === 1 ? "" : "m") + " na encomenda");
  if (o.espera) t.push(o.espera + " à espera da encomenda das vendas");
  return t.join(" · ");
}

/* Tabaco por aprovar (página do módulo de stock): aviso dos pedidos à espera e marca 🙋 nas linhas pedidas por funcionários */
async function tabpAvisoEspera(d) {
  var sec = d && d.getElementById("tab-count"); if (!sec) return;
  var r = await sb.from("msb_faltas_itens").select("id,poscode,nome,msb_faltas_listas(quem)").eq("estacao", EST).eq("decisao", "tabaco").is("tabaco_order", null);
  var I = (r.data || []).map(function (x) { return Object.assign({}, x, {quem: (x.msb_faltas_listas || {}).quem || ""}); });
  await tabpArtigos(I.map(function (i) { return i.poscode; }).filter(Boolean));
  var enc = await sb.from("orders").select("id,status,created_at,lines").eq("status", "pendente").eq("company_id", EST);
  var E = enc.data || [], prontos = I.filter(function (i) { var g = tabpGrupo(i.poscode); return g && TABACO.encomendaPara(E, g); });
  var av = d.getElementById("msbTabEspera");
  if (!prontos.length) { if (av) av.remove(); return; }
  if (!av) { av = d.createElement("div"); av.id = "msbTabEspera"; av.className = "card"; sec.insertBefore(av, sec.firstChild); }
  av.style.cssText = "border:2px solid var(--g,#0B3D91);display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between";
  av.innerHTML = "<div><b>🙋 " + prontos.length + (prontos.length === 1 ? " pedido dos funcionários por juntar" : " pedidos dos funcionários por juntar") + "</b><div style='font-size:13px;opacity:.75'>" +
    prontos.slice(0, 6).map(function (i) { return esc(i.nome) + (i.quem ? " (" + esc(i.quem) + ")" : ""); }).join(", ") + (prontos.length > 6 ? "…" : "") + "</div></div>";
  var b = d.createElement("button"); b.className = "btn"; b.textContent = "Juntar à encomenda"; b.style.cssText = "min-height:44px";
  b.onclick = async function () { b.disabled = true; b.textContent = "A juntar…"; var o = await tabpJuntar(prontos, EST); if (o.erro) { b.disabled = false; b.textContent = "Juntar à encomenda"; window.alert(o.erro); } else av.remove(); };
  av.appendChild(b);
}
function tabpMarcas(d) {
  var w = d && d.defaultView, card = d && d.getElementById("ordCard"); if (!w || !card) return;
  var L; try { L = w.eval("(orders[ordIdx]||{}).lines||[]"); } catch (e) { return; }
  var por = {}; L.forEach(function (l) { if (l.pedido_por !== undefined) por[l.name] = l.pedido_por; });
  Array.prototype.forEach.call(card.querySelectorAll(".pname"), function (n) {
    var nome = (n.firstChild && n.firstChild.textContent || "").trim();
    if (!(nome in por) || n.querySelector(".msbPed")) return;
    var s = d.createElement("span"); s.className = "badge msbPed"; s.style.cssText = "background:#FEF3C7;color:#92400E";
    s.textContent = "🙋 pedido" + (por[nome] ? " por " + por[nome] : " por funcionário"); n.appendChild(d.createTextNode(" ")); n.appendChild(s);
  });
}
