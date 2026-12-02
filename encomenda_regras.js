/* mystationbox · Nota de encomenda por email (dono, 02/12/2026: «quero um layout mais profissional», tabela aprovada).
 * Regras sem ecrã, usadas pela app (pré-visualização) e pela Edge Function msb-encomenda-email (envio), que tem uma cópia
 * igual deste ficheiro (app/testes/encomenda.js confirma). Faz o número, o assunto, o email em HTML com tabela,
 * a versão em texto e o PDF (pdf-lib, recebido como argumento). */
"use strict";
var ENCOMENDA = (function () {
  var SIGLA = {sto: "ST", pnf: "PN"}, AZUL = "#0B3D91";
  /* iguais a FORN.EMPRESA (app/testes/encomenda.js confirma); a Edge Function não tem o fornecedores_regras.js */
  var EMPRESA = {sto: {nome: "Porto João & Nunes, Lda.", estacao: "Estação de Serviço Repsol Santo Tirso (E1344)", nif: "515786217"},
                 pnf: {nome: "Porto & Nunes, Lda.", estacao: "Estação de Serviço Repsol Penafiel Circular (E1346)", nif: "517959054"}};
  var LOJA = {sto: "Repsol Santo Tirso", pnf: "Repsol Penafiel Circular"}, ASSINATURA = "Luís Carlos";
  /* nomes que o fornecedor usa, só no que lhe é enviado (dono, 02/12/2026: «na lista café, mas no email Café Gold»):
   * na Delta, o café ao quilo vai como «CAFÉ GOLD». A lista da app fica como está. */
  var NOMES = [{forn: /DELTA/i, artigo: /^\s*CAF[ÉE](\s|$)/i, unidade: "kg", nome: "CAFÉ GOLD"}];
  function paraEnvio(fornNome, itens) {
    return (itens || []).map(function (i) {
      var r = NOMES.find(function (x) { return x.forn.test(fornNome || "") && (i.unidade || "") === x.unidade && x.artigo.test(i.nome || ""); });
      return r ? Object.assign({}, i, {nome: r.nome}) : i;
    });
  }
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return {"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c]; }); }
  function qtdTxt(q) { var n = Number(q); return (Math.round(n * 100) / 100).toString().replace(".", ","); }
  /* «ST-2026-0014»: sigla da estação, ano e n.º de ordem das notas enviadas nesse ano */
  function numero(est, ano, n) { return (SIGLA[est] || String(est).toUpperCase()) + "-" + ano + "-" + String(n).padStart(4, "0"); }
  function dataPT(iso) { var p = String(iso).slice(0, 10).split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  /* d = {numero, data (AAAA-MM-DD), empresa: {nome, estacao, nif}, loja, fornecedor, itens: [{poscode, nome, qtd, unidade}], nota, assinatura} */
  function assunto(d) { return "Nota de encomenda N.º " + d.numero + " · " + d.loja; }
  function totais(d) {
    var u = {};
    d.itens.forEach(function (i) { var k = i.unidade || "un."; u[k] = (u[k] || 0) + Number(i.qtd || 0); });
    return d.itens.length + (d.itens.length === 1 ? " artigo" : " artigos") + " · " + Object.keys(u).map(function (k) { return qtdTxt(u[k]) + " " + k; }).join(" + ");
  }
  function html(d) {
    var td = "padding:8px 10px;border-bottom:1px solid #E5E7EB;", th = "background:" + AZUL + ";color:#ffffff;text-align:left;padding:8px 10px;font-size:12px;font-weight:bold;";
    var cel = function (r, v) { return "<td style='font-size:13px;color:#6B7280;padding:2px 14px 2px 0;vertical-align:top'>" + r + "</td><td style='font-size:13px;padding:2px 0;vertical-align:top'>" + v + "</td>"; };
    return "<!DOCTYPE html><html lang='pt'><head><meta charset='utf-8'><title>" + esc(assunto(d)) + "</title></head>" +
      "<body style='margin:0;padding:16px;background:#EEF1F5;font-family:Arial,Helvetica,sans-serif;color:#1F2937'>" +
      "<table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='max-width:640px;margin:0 auto;background:#ffffff;border-radius:6px;border-collapse:collapse'>" +
      "<tr><td style='background:" + AZUL + ";color:#ffffff;padding:18px 24px'><table role='presentation' width='100%' cellspacing='0' cellpadding='0'><tr>" +
      "<td style='font-size:20px;font-weight:bold;color:#ffffff'>Nota de encomenda</td><td style='text-align:right;font-size:13px;color:#ffffff'>N.º " + esc(d.numero) + "<br>" + dataPT(d.data) + "</td></tr></table></td></tr>" +
      "<tr><td style='padding:20px 24px;font-size:14px;line-height:1.55'>Bom dia,<br>Solicitamos o fornecimento dos artigos abaixo indicados." +
      "<table role='presentation' cellspacing='0' cellpadding='0' style='margin:14px 0;background:#F4F7FB;border-radius:6px;width:100%'><tr><td style='padding:12px 14px'><table role='presentation' cellspacing='0' cellpadding='0'>" +
      "<tr>" + cel("Cliente", "<b>" + esc(d.empresa.nome) + "</b>") + "</tr><tr>" + cel("NIF", esc(d.empresa.nif)) + "</tr><tr>" + cel("Local de entrega", esc(d.empresa.estacao)) + "</tr><tr>" + cel("Fornecedor", esc(d.fornecedor)) + "</tr>" +
      "</table></td></tr></table>" +
      "<table cellspacing='0' cellpadding='0' style='width:100%;border-collapse:collapse;font-size:13.5px'><thead><tr><th style='" + th + "width:28px'>#</th><th style='" + th + "'>Código</th><th style='" + th + "'>Artigo</th><th style='" + th + "text-align:center'>Quantidade</th></tr></thead><tbody>" +
      d.itens.map(function (i, k) {
        var bg = k % 2 ? "background:#F9FAFB;" : "";
        return "<tr><td style='" + td + bg + "'>" + (k + 1) + "</td><td style='" + td + bg + "color:#6B7280;font-family:Consolas,monospace;white-space:nowrap'>" + esc(i.poscode || "—") + "</td><td style='" + td + bg + "'>" + esc(i.nome) + "</td>" +
          "<td style='" + td + bg + "text-align:center;font-weight:bold;white-space:nowrap'>" + qtdTxt(i.qtd) + " " + esc(i.unidade || "un.") + "</td></tr>";
      }).join("") + "</tbody></table>" +
      "<div style='font-size:12.5px;color:#6B7280;text-align:right;margin-top:4px'>" + esc(totais(d)) + "</div>" +
      (d.nota ? "<p style='margin:14px 0 0;padding:10px 12px;background:#FFF7ED;border-radius:6px'><b>Nota:</b> " + esc(d.nota) + "</p>" : "") +
      "<p style='margin:14px 0 0'>Agradecemos a confirmação da encomenda e da data prevista de entrega.</p>" +
      "<p style='margin:18px 0 0;font-size:13px;line-height:1.5'>Com os melhores cumprimentos,<br><b>" + esc(d.assinatura || "") + "</b><br>" + esc(d.empresa.nome) + " · " + esc(d.loja) + "</p></td></tr>" +
      "<tr><td style='border-top:1px solid #E5E7EB;padding:10px 24px;font-size:11px;color:#9CA3AF'>Segue em anexo a nota de encomenda em PDF.</td></tr></table></body></html>";
  }
  function texto(d) {
    return "Bom dia,\n\nSolicitamos o fornecimento dos artigos abaixo indicados.\n\nNota de encomenda N.º " + d.numero + " · " + dataPT(d.data) +
      "\nCliente: " + d.empresa.nome + " · NIF " + d.empresa.nif + "\nLocal de entrega: " + d.empresa.estacao + "\nFornecedor: " + d.fornecedor + "\n\n" +
      d.itens.map(function (i, k) { return (k + 1) + ". " + (i.poscode ? i.poscode + " · " : "") + i.nome + " · " + qtdTxt(i.qtd) + " " + (i.unidade || "un."); }).join("\n") +
      "\n\n" + totais(d) + (d.nota ? "\n\nNota: " + d.nota : "") + "\n\nAgradecemos a confirmação da encomenda e da data prevista de entrega.\n\nCom os melhores cumprimentos,\n" + (d.assinatura || "") + "\n" + d.empresa.nome + " · " + d.loja;
  }
  /* PDF A4 da nota (P = pdf-lib) */
  async function pdf(P, d) {
    var doc = await P.PDFDocument.create(), F = await doc.embedFont(P.StandardFonts.Helvetica), B = await doc.embedFont(P.StandardFonts.HelveticaBold);
    var W = 595.28, x0 = 48, x1 = W - 48, az = P.rgb(0.043, 0.239, 0.569), cinz = P.rgb(0.42, 0.45, 0.5), preto = P.rgb(0.12, 0.16, 0.22), fundo = P.rgb(0.957, 0.969, 0.984), br = P.rgb(1, 1, 1);
    var safe = function (t) { return String(t).replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•…€]/g, "?"); };
    var pg = doc.addPage([W, 841.89]), y = 800, pag = 1;
    var txt = function (t, x, s, f, c) { pg.drawText(safe(t), {x: x, y: y, size: s, font: f || F, color: c || preto}); };
    var dir = function (t, xr, s, f, c) { t = safe(t); pg.drawText(t, {x: xr - (f || F).widthOfTextAtSize(t, s), y: y, size: s, font: f || F, color: c || preto}); };
    var corta = function (t, w, s) { t = safe(t); while (t.length > 1 && F.widthOfTextAtSize(t, s) > w) t = t.slice(0, -2) + "…"; return t; };
    pg.drawRectangle({x: 0, y: 770, width: W, height: 72, color: az});
    y = 800; txt("Nota de encomenda", x0, 22, B, br); dir("N.º " + d.numero, x1, 12, B, br); y -= 18; dir(dataPT(d.data), x1, 11, F, br);
    y = 735;
    pg.drawRectangle({x: x0, y: y - 62, width: x1 - x0, height: 76, color: fundo});
    [["Cliente", d.empresa.nome], ["NIF", d.empresa.nif], ["Local de entrega", d.empresa.estacao], ["Fornecedor", d.fornecedor]].forEach(function (l) { txt(l[0], x0 + 12, 9, F, cinz); txt(l[1], x0 + 110, 10, l[0] === "Cliente" ? B : F); y -= 17; });
    y -= 22;
    var cab = function () { pg.drawRectangle({x: x0, y: y - 6, width: x1 - x0, height: 20, color: az}); txt("#", x0 + 8, 9, B, br); txt("Código", x0 + 32, 9, B, br); txt("Artigo", x0 + 110, 9, B, br); dir("Quantidade", x1 - 10, 9, B, br); y -= 22; };
    cab();
    d.itens.forEach(function (i, k) {
      if (y < 110) { pg = doc.addPage([W, 841.89]); pag++; y = 800; cab(); }
      if (k % 2) pg.drawRectangle({x: x0, y: y - 6, width: x1 - x0, height: 19, color: fundo});
      txt(String(k + 1), x0 + 8, 10); txt(i.poscode || "—", x0 + 32, 10, F, cinz); txt(corta(i.nome, 300, 10), x0 + 110, 10); dir(qtdTxt(i.qtd) + " " + (i.unidade || "un."), x1 - 10, 10, B);
      y -= 19;
    });
    pg.drawLine({start: {x: x0, y: y + 12}, end: {x: x1, y: y + 12}, thickness: 1, color: az}); y -= 4;
    dir(totais(d), x1 - 10, 9, F, cinz); y -= 26;
    if (d.nota) { txt("Nota: " + corta(d.nota, x1 - x0 - 30, 10), x0, 10); y -= 22; }
    txt("Agradecemos a confirmação da encomenda e da data prevista de entrega.", x0, 10); y -= 30;
    txt("Com os melhores cumprimentos,", x0, 10); y -= 14; txt(d.assinatura || "", x0, 10, B); y -= 14; txt(d.empresa.nome + " · " + d.loja, x0, 10, F, cinz);
    doc.getPages().forEach(function (p, k) { p.drawText(safe("Nota de encomenda N.º " + d.numero + " · página " + (k + 1) + " de " + pag), {x: x0, y: 30, size: 8, font: F, color: cinz}); });
    return doc.save();
  }
  return {paraEnvio: paraEnvio, EMPRESA: EMPRESA, LOJA: LOJA, ASSINATURA: ASSINATURA, numero: numero, assunto: assunto, html: html, texto: texto, pdf: pdf, totais: totais, qtdTxt: qtdTxt, dataPT: dataPT};
})();
if (typeof module !== "undefined") module.exports = ENCOMENDA;
if (typeof globalThis !== "undefined") globalThis.ENCOMENDA = ENCOMENDA;
