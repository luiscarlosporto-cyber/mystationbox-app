/* mystationbox · Tabaco numa só encomenda (dono, 02/12/2026, aprovado com autorização para mexer nas encomendas do stock).
 * Os pedidos de tabaco dos funcionários (Compras sugeridas) entram na encomenda por aprovar do módulo de stock (tabela
 * orders, estado «pendente»), em vez de irem para a lista de compras. Regras sem ecrã, iguais às do módulo de stock:
 * grupo «aquecido» (tabaco aquecido e cigarros eletrónicos → LOGISTA) e «tabaco» (o resto → ADELAIDE); ao volume os
 * cigarros, onças, tabaco aquecido, cigarros eletrónicos e cigarrilhas (volume de 10, ou o do artigo).
 * juntar(linhas, pedido): se o artigo já está na encomenda com quantidade, não mexe («ja»); se está a 0 ou não está,
 * fica com 1 volume / 1 unidade e o nome de quem pediu («juntado»). Nunca baixa nem tira. */
"use strict";
var TABACO = (function () {
  var AQUECIDO = ["Tabaco aquecido", "Cigarros eletrónicos"], TODAS = ["Cigarros", "Onças", "Tabaco aquecido", "Cigarros eletrónicos", "Cigarrilhas", "Latas", "Sacos"];
  var AO_VOLUME = ["Cigarros", "Onças", "Tabaco aquecido", "Cigarros eletrónicos", "Cigarrilhas"];
  function grupo(cat) { return AQUECIDO.indexOf(cat) >= 0 ? "aquecido" : TODAS.indexOf(cat) >= 0 ? "tabaco" : null; }
  function fornecedor(g) { return g === "aquecido" ? "LOGISTA" : g === "tabaco" ? "ADELAIDE SOUSA FERREIRA" : null; }
  function grupoDaEncomenda(o) { var l = (o && o.lines || [])[0]; return l ? grupo(l.category) || "tabaco" : null; }
  /* a encomenda por aprovar do grupo, a mais recente; null se não houver */
  function encomendaPara(encomendas, g) {
    return (encomendas || []).filter(function (o) { return o.status === "pendente" && grupoDaEncomenda(o) === g; })
      .sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); })[0] || null;
  }
  /* pedido = {repsol_code, nome, categoria, volume_size, quem} */
  function juntar(linhas, p) {
    var L = (linhas || []).map(function (l) { return Object.assign({}, l); }), i = L.findIndex(function (l) { return String(l.repsol_code) === String(p.repsol_code); });
    var vol = AO_VOLUME.indexOf(p.categoria) >= 0, unit = vol ? "volumes" : "unidades";
    if (i >= 0 && Number(L[i].qty) > 0) return {linhas: L, estado: "ja", qtd: Number(L[i].qty), unidade: L[i].unit || unit};
    if (i >= 0) { L[i].qty = 1; L[i].pedido_por = p.quem || ""; return {linhas: L, estado: "juntado", qtd: 1, unidade: L[i].unit || unit}; }
    var dias = (L[0] || {}).days || 7;
    L.push({id: "r" + p.repsol_code, repsol_code: String(p.repsol_code), name: p.nome, category: p.categoria, unit: unit, vol_size: vol ? (+p.volume_size || 10) : null,
      top: false, counted: 0, need: 0, suggested: 0, qty: 1, days: dias, rate: 0, manual: true, pedido_por: p.quem || ""});
    return {linhas: L, estado: "juntado", qtd: 1, unidade: unit};
  }
  /* tabaco da máquina (dono, 02/12/2026: «na encomenda da Adelaide, em Penafiel, o tabaco da máquina nunca entra»): a mesma
   * regra do módulo de stock (naMaquina): marcado à mão no artigo da estação, ou da categoria da máquina e fora da lista «fora»
   * (msb_config.maquina da estação: {categorias, fora}). */
  function naMaquina(regra, cat, code, marcado) {
    return !!marcado || !!(regra && (regra.categorias || []).indexOf(cat) >= 0 && (regra.fora || []).indexOf(String(code)) < 0);
  }
  /* Contagem de stock na encomenda (dono, 06/12/2026): numa encomenda das vendas, cada artigo contado passa a pedir só o que
   * falta, precisa − contado (unidades), sem o acerto da encomenda anterior (a contagem já diz o que há). contagem = {id do
   * artigo: {vol, un}} (count_lines do módulo de stock). Linhas mudadas à mão (qty ≠ sugerido) ficam com a quantidade e
   * levam a sugestão nova. Devolve {linhas, mudou: [{nome, antes, depois, contado, mao}]}. */
  // Contagem gravada pelo módulo de stock (msb_stock_contagens.contagem = {código de barras: quantidade lida})
  // → unidades por artigo, como o módulo faz (findCode/kindOf/qtyOf): maço = 1, volume = maços do volume.
  function contagemUnidades(contagem, produtos, codigos) {
    var P = produtos || [], B = {}, R = {};
    (codigos || []).forEach(function (b) { B[String(b.barcode).trim()] = b; });
    Object.keys(contagem || {}).forEach(function (c0) {
      var n = +contagem[c0] || 0; if (n <= 0) return;
      var c = String(c0).trim(), b = B[c], volSz = function (p) { return +p.volume_size || 10; };
      var p = P.find(function (x) { return String(x.barcode || "").trim() === c || String(x.volume_barcode || "").trim() === c; }) ||
        (b && P.find(function (x) { return x.id === b.product_id; }));
      if (!p) return;
      var q;
      if (String(p.barcode || "").trim() === c) q = 1;
      else if (String(p.volume_barcode || "").trim() === c) q = volSz(p);
      else q = b && b.qty > 1 ? (b.product_id === p.id ? +b.qty : volSz(p)) : 1;
      R[p.id] = R[p.id] || {vol: 0, un: 0}; R[p.id].un += n * q;
    });
    return R;
  }
  function ajustarContagem(linhas, contagem, quando) {
    var mudou = [];
    var L = (linhas || []).map(function (l0) {
      var c = contagem && contagem[l0.id]; if (!c) return Object.assign({}, l0);
      var l = Object.assign({}, l0), per = +l.vol_size || 1, un = (+c.vol || 0) * per + (+c.un || 0);
      var q = Math.max(0, Math.ceil(((+l.need || 0) - un) / per - 1e-9));
      var mao = l.qty_antes_contagem === undefined ? +l.qty !== +l.suggested : !!l.mao_contagem, antes = l.qty_antes_contagem === undefined ? +l.qty : +l.qty_antes_contagem;
      l.qty_antes_contagem = antes; l.mao_contagem = mao; l.counted = un; l.contado_em = quando || null; l.carry = 0; l.adj = Math.round(((+l.need || 0) - un) / per * 1000) / 1000;
      l.suggested = q; if (!mao) l.qty = q;
      if (antes !== q) mudou.push({nome: l.name, antes: antes, depois: q, contado: un, mao: mao});
      return l;
    });
    return {linhas: L, mudou: mudou};
  }
  function qtdTxt(q, unidade) { return q + " " + (unidade === "volumes" ? (q === 1 ? "volume" : "volumes") : (q === 1 ? "unidade" : "unidades")); }
  return {contagemUnidades: contagemUnidades, ajustarContagem: ajustarContagem, naMaquina: naMaquina, grupo: grupo, fornecedor: fornecedor, grupoDaEncomenda: grupoDaEncomenda, encomendaPara: encomendaPara, juntar: juntar, qtdTxt: qtdTxt};
})();
if (typeof module !== "undefined") module.exports = TABACO;
if (typeof globalThis !== "undefined") globalThis.TABACO = TABACO;
