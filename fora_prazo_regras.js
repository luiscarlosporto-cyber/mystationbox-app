/* mystationbox · Artigos fora de prazo: regras e PDF para a contabilidade (20/12/2026, pedido do dono).
 * Custo de compra sem IVA estimado pelo preço de venda: custo = PVP sem IVA × (100 − margem) %. Margem 40 % (dono, 20/12/2026).
 * A mesma conta está no servidor (msb_fora_prazo_gravar), que é quem grava o total: app/testes/fora_prazo.js confirma os números.
 * Não usa nada da página: o PDF recebe a biblioteca pdf-lib e os dados. */
(function (raiz) {
  "use strict";
  var MARGEM = 40, TAXAS = [6, 13, 23];
  var EMPRESA = {sto: {nome: "Porto João & Nunes, Lda.", posto: "Estação de Serviço Repsol Santo Tirso (E1344)", nif: "515786217", sigla: "ST"},
                 pnf: {nome: "Porto & Nunes, Lda.", posto: "Estação de Serviço Repsol Penafiel Circular (E1346)", nif: "517959054", sigla: "PN"}};
  /* em cêntimos, arredondado ao cêntimo (como round() do Postgres para valores positivos) */
  function custo(pvp_c, iva, qtd, margem) {
    var m = margem == null ? MARGEM : margem;
    return Math.round(pvp_c * (100 - m) * (qtd || 1) / (100 + iva));
  }
  /* IVA proposto quando o artigo ainda não tem taxa guardada: a maioria 23 %; águas 13 % (dono, 20/12/2026) */
  function ivaSugerido(nome) { var t = String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase(); return /(^|[^A-Z])AGUAS?([^A-Z]|$)/.test(t) ? 13 : 23; }
  function totais(linhas, margem) {
    var t = {n: 0, un: 0, c: 0};
    (linhas || []).forEach(function (l) { t.n++; t.un += l.qtd; t.c += custo(l.pvp_c, l.iva, l.qtd, margem); });
    return t;
  }
  function euros(c) { var s = (Math.abs(c) / 100).toFixed(2).split("."); return (c < 0 ? "-" : "") + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + s[1]; }
  function dmy(iso) { return iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4); }

  /* d = {estacao, numero, dia "AAAA-MM-DD", margem, linhas [{nome, cod, validade "AAAA-MM-DD"|null, qtd, pvp_c, iva, manual, custo_un_c, total_c}], total_c,
   *      assin (data URL PNG ou null), nome_assin, marca (bytes PNG ou null), gerado, anulado (texto ou null)} → bytes do PDF A4 */
  async function pdf(P, d) {
    var doc = await P.PDFDocument.create(), F = await doc.embedFont(P.StandardFonts.Helvetica), B = await doc.embedFont(P.StandardFonts.HelveticaBold);
    var mm = function (v) { return v * 72 / 25.4; }, W = 210, H = 297, e = EMPRESA[d.estacao] || {nome: d.estacao, posto: "", nif: ""};
    var azul = P.rgb(0.039, 0.239, 0.569), cinz = P.rgb(0.42, 0.45, 0.5), esc0 = P.rgb(0.1, 0.13, 0.17), claro = P.rgb(0.953, 0.957, 0.965), linha = P.rgb(0.85, 0.87, 0.9), verm = P.rgb(0.75, 0.1, 0.1);
    var limpa = function (s) { return String(s == null ? "" : s).replace(/[\u00a0\u202f]/g, " ").replace(/[^\x20-\x7E\xA0-\xFF€]/g, ""); };
    var pg, y, nPag = 0;
    var txt = function (s, x, yy, o) { o = o || {}; var f = o.b ? B : F, sz = o.t || 8.5, t = limpa(s);
      if (o.max) while (t.length > 3 && f.widthOfTextAtSize(t, sz) > mm(o.max)) t = t.slice(0, -2) + ".";
      var w = f.widthOfTextAtSize(t, sz); pg.drawText(t, {x: mm(x) - (o.dir ? w : o.mid ? w / 2 : 0), y: mm(H - yy), size: sz, font: f, color: o.c || esc0}); };
    var ret = function (x, yy, w, h, cor) { pg.drawRectangle({x: mm(x), y: mm(H - yy - h), width: mm(w), height: mm(h), color: cor}); };
    var X = {art: 14, cod: 74, val: 100, qtd: 128, pvp: 146, iva: 160, cun: 180, tot: 196};
    var cabecalho = function () {
      pg = doc.addPage([mm(W), mm(H)]); nPag++;
      ret(0, 0, W, 22, azul);
      txt("Artigos fora de prazo", 14, 10, {b: 1, t: 15, c: P.rgb(1, 1, 1)});
      txt("Abate de existências para a contabilidade", 14, 16.5, {t: 8.5, c: P.rgb(0.85, 0.9, 1)});
      txt("N.º " + d.numero, W - 14, 10, {b: 1, t: 11, c: P.rgb(1, 1, 1), dir: 1});
      txt("Data: " + dmy(d.dia), W - 14, 16.5, {t: 9, c: P.rgb(1, 1, 1), dir: 1});
      y = 31;
      txt(e.nome, 14, y, {b: 1, t: 10}); txt("NIF " + e.nif, W - 14, y, {dir: 1}); y += 5;
      txt(e.posto, 14, y, {c: cinz}); y += 9;
      if (d.anulado) { ret(14, y - 5, W - 28, 8, P.rgb(1, 0.92, 0.92)); txt("DOCUMENTO ANULADO: " + d.anulado, 16, y, {b: 1, c: verm, max: W - 34}); y += 9; }
      ret(14, y - 4.5, W - 28, 7, claro);
      txt("Artigo", X.art + 1, y, {b: 1, t: 7.5, c: cinz}); txt("Código", X.cod, y, {b: 1, t: 7.5, c: cinz}); txt("Validade", X.val, y, {b: 1, t: 7.5, c: cinz});
      txt("Qtd", X.qtd + 6, y, {b: 1, t: 7.5, c: cinz, dir: 1}); txt("PVP c/IVA", X.pvp + 4, y, {b: 1, t: 7.5, c: cinz, dir: 1});
      txt("IVA", X.iva + 2, y, {b: 1, t: 7.5, c: cinz, dir: 1}); txt("Custo un.", X.cun, y, {b: 1, t: 7.5, c: cinz, dir: 1});
      txt("Total", X.tot, y, {b: 1, t: 7.5, c: cinz, dir: 1}); y += 7;
    };
    cabecalho();
    d.linhas.forEach(function (l) {
      if (y > H - 70) { txt("continua na página seguinte", W - 14, H - 12, {t: 7, c: cinz, dir: 1}); cabecalho(); }
      txt(l.nome + (l.manual ? " *" : ""), X.art + 1, y, {max: X.cod - X.art - 3});
      txt(l.cod || "", X.cod, y, {t: 7, c: cinz, max: X.val - X.cod - 2}); txt(l.validade ? dmy(l.validade) : "", X.val, y, {t: 7.5});
      txt(String(l.qtd), X.qtd + 6, y, {dir: 1}); txt(euros(l.pvp_c), X.pvp + 4, y, {dir: 1}); txt(l.iva + "%", X.iva + 2, y, {dir: 1, c: cinz});
      txt(euros(l.custo_un_c != null ? l.custo_un_c : custo(l.pvp_c, l.iva, 1, d.margem)), X.cun, y, {dir: 1});
      txt(euros(l.total_c != null ? l.total_c : custo(l.pvp_c, l.iva, l.qtd, d.margem)), X.tot, y, {dir: 1, b: 1});
      pg.drawLine({start: {x: mm(14), y: mm(H - y - 2)}, end: {x: mm(W - 14), y: mm(H - y - 2)}, thickness: 0.3, color: linha});
      y += 6.2;
    });
    var t = totais(d.linhas, d.margem), tot = d.total_c != null ? d.total_c : t.c;
    y += 2; ret(110, y - 5, W - 124, 9, claro);
    txt("Total sem IVA (" + t.un + " un.)", 113, y + 0.5, {b: 1, t: 9.5}); txt(euros(tot) + " €", W - 16, y + 0.5, {b: 1, t: 11, c: azul, dir: 1}); y += 11;
    txt("Custo de compra sem IVA estimado pelo preço de venda: PVP sem IVA × " + (100 - d.margem) + "% (margem de " + d.margem + "%).", 14, y, {t: 7.5, c: cinz}); y += 4.5;
    if (d.linhas.some(function (l) { return l.manual; })) { txt("* preço de venda introduzido à mão (artigo sem preço no catálogo).", 14, y, {t: 7.5, c: cinz}); y += 4.5; }
    /* assinatura (a mesma do mapa de kms) */
    var ya = Math.max(y + 8, H - 62);
    txt("O responsável", 162, ya, {t: 7.5, c: cinz, mid: 1});
    if (d.assin) { try { var png = await doc.embedPng(d.assin), sw = 56, sh = sw * png.height / png.width; if (sh > 24) { sh = 24; sw = sh * png.width / png.height; }
      pg.drawImage(png, {x: mm(162 - sw / 2), y: mm(H - (ya + 3 + sh)), width: mm(sw), height: mm(sh)}); } catch (x) { /* sem assinatura */ } }
    pg.drawLine({start: {x: mm(130), y: mm(H - ya - 29)}, end: {x: mm(194), y: mm(H - ya - 29)}, thickness: 0.5, color: cinz});
    if (d.nome_assin) txt(d.nome_assin, 162, ya + 33, {t: 7, c: cinz, mid: 1});
    /* rodapé em todas as páginas */
    var pags = doc.getPages();
    for (var i = 0; i < pags.length; i++) {
      pg = pags[i];
      txt("gerado em " + d.gerado + (pags.length > 1 ? " · página " + (i + 1) + " de " + pags.length : ""), W - 14, H - 6, {t: 6.5, c: cinz, dir: 1});
      var feito = false;
      if (d.marca) { try { var im = await doc.embedPng(d.marca), hh = 7 * 1.7; pg.drawImage(im, {x: mm(14), y: mm(6) - 2.5, width: hh * im.width / im.height, height: hh}); feito = true; } catch (x) { /* texto */ } }
      if (!feito) { pg.drawText("mystation", {x: mm(14), y: mm(6), size: 7, font: B, color: azul}); pg.drawText("box", {x: mm(14) + B.widthOfTextAtSize("mystation", 7), y: mm(6), size: 7, font: B, color: P.rgb(0.1, 0.39, 0.91)}); }
    }
    return doc.save();
  }
  /* assunto e texto do email à contabilidade (o servidor usa estes; d como em pdf(), mais nome_assin) */
  function email(d) {
    var e = EMPRESA[d.estacao] || {nome: "", posto: ""}, t = totais(d.linhas, d.margem), tot = d.total_c != null ? d.total_c : t.c;
    return {
      assunto: "Artigos fora de prazo " + d.numero + " · " + e.nome,
      texto: "Bom dia,\n\nSegue em anexo o documento de artigos fora de prazo n.º " + d.numero + ", de " + dmy(d.dia) + ", da " + e.posto + ": " +
        t.n + " artigo" + (t.n > 1 ? "s" : "") + ", " + t.un + " unidades, custo total sem IVA de " + euros(tot) + " €.\n\nCumprimentos,\n" + (d.nome_assin ? d.nome_assin + "\n" : "") + e.nome,
      ficheiro: "Fora_de_prazo_" + d.numero + ".pdf",
    };
  }
  raiz.FORA_PRAZO = {MARGEM: MARGEM, TAXAS: TAXAS, EMPRESA: EMPRESA, custo: custo, ivaSugerido: ivaSugerido, totais: totais, euros: euros, pdf: pdf, email: email};
})(typeof globalThis !== "undefined" ? globalThis : window);
