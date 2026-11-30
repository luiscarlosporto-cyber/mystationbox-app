/* mystationbox · PDF do mapa de quilómetros (30/11/2026). Uma só fonte para o ecrã (app/kms.js, botão «PDF para a
 * contabilidade») e para o envio automático no servidor (supabase/functions/msb-kms-email, que leva uma cópia igual deste
 * ficheiro: app/testes/kms.js confirma que são iguais). Não usa nada da página: recebe a biblioteca pdf-lib e os dados.
 * d = {cfg, mes "AAAA-MM", viatura, dias {"AAAA-MM-DD": "m"|"t"}, km, eur, assin (data URL PNG ou null),
 *      marca (bytes do PNG da marca ou null), gerado ("dd/mm/aaaa, hh:mm")}. Devolve os bytes do PDF (A4 ao alto). */
(function (raiz) {
  "use strict";
  var MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  function diasDoMes(M) { var n = new Date(Date.UTC(+M.slice(0, 4), +M.slice(5, 7), 0)).getUTCDate(), r = []; for (var i = 1; i <= n; i++) r.push(M + "-" + String(i).padStart(2, "0")); return r; }
  function dmy(iso) { return iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4); }
  function euros(c) { var s = (Math.abs(c) / 100).toFixed(2).split("."); return (c < 0 ? "-" : "") + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + s[1]; }
  /* Proposta automática (a mesma regra do ecrã, app/kms.js): todos os dias úteis (seg–sex sem feriados nacionais),
   * manhã ou tarde ao acaso; viatura dos meses ímpares/pares. Usada pelo servidor quando o mapa não foi gravado (decisão
   * do dono, 30/11/2026: grava a proposta e envia). Os feriados municipais não entram. */
  function pascoa(a) { var b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4, g = Math.floor((c + 8) / 25), h = Math.floor((c - g + 1) / 3), i = (19 * b + c - e - h + 15) % 30, k = Math.floor(d / 4), l = d % 4, m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * m + 22 * l) / 451), mes = Math.floor((i + m - 7 * n + 114) / 31), dia = ((i + m - 7 * n + 114) % 31) + 1; return new Date(Date.UTC(a, mes - 1, dia)); }
  function feriados(a) {
    var p = pascoa(a), mais = function (n) { return new Date(p.getTime() + n * 864e5).toISOString().slice(0, 10); }, f = {};
    ["01-01", "04-25", "05-01", "06-10", "08-15", "10-05", "11-01", "12-01", "12-08", "12-25"].forEach(function (x) { f[a + "-" + x] = 1; });
    f[mais(-2)] = 1; f[mais(60)] = 1; return f;
  }
  function proposta(M, cfg, rnd) {
    rnd = rnd || Math.random; var fer = feriados(+M.slice(0, 4)), dias = {};
    diasDoMes(M).forEach(function (x) { var w = new Date(x + "T12:00:00Z").getUTCDay(); if (w > 0 && w < 6 && !fer[x]) dias[x] = rnd() < 0.5 ? "m" : "t"; });
    return {viatura: +M.slice(5, 7) % 2 ? cfg.viaturas.impar : cfg.viaturas.par, dias: dias, km: cfg.km_dia, eur: +cfg.euro_km};
  }
  function totais(d) { var n = Object.keys(d.dias).length; return {n: n, km: n * d.km, eur: Math.round(n * d.km * d.eur * 100)}; }

  async function fazer(P, d) {
    var doc = await P.PDFDocument.create(), F = await doc.embedFont(P.StandardFonts.Helvetica), B = await doc.embedFont(P.StandardFonts.HelveticaBold);
    var mm = function (v) { return v * 72 / 25.4; }, W = 210, H = 297, pg = doc.addPage([mm(W), mm(H)]), c = d.cfg, M = d.mes, t = totais(d);
    var azul = P.rgb(0, 0.231, 0.361), lar = P.rgb(0.953, 0.424, 0.129), cinz = P.rgb(0.42, 0.45, 0.5), esc0 = P.rgb(0.1, 0.13, 0.17), claro = P.rgb(0.953, 0.957, 0.965), linha = P.rgb(0.82, 0.84, 0.87);
    var limpa = function (s) { return String(s).replace(/[  ]/g, " ").replace(/[^\x20-\x7E\xA0-\xFF€]/g, ""); };
    var txt = function (s, x, y, o) { o = o || {}; var f = o.b ? B : F, sz = o.t || 8, w = f.widthOfTextAtSize(limpa(s), sz); pg.drawText(limpa(s), {x: mm(x) - (o.dir ? w : o.mid ? w / 2 : 0), y: mm(H - y), size: sz, font: f, color: o.c || esc0}); };
    var ret = function (x, y, w, h, cor) { pg.drawRectangle({x: mm(x), y: mm(H - y - h), width: mm(w), height: mm(h), color: cor}); };
    var horas = function (p) { return p === "m" ? c.manha : c.tarde; };
    var mesNome = MESES[+M.slice(5, 7) - 1];
    ret(0, 0, W, 20, azul); ret(0, 20, W, 1.2, lar);
    txt("Mapa de quilómetros", 12, 9.5, {b: 1, t: 15, c: P.rgb(1, 1, 1)}); txt("Deslocações em viatura própria ao serviço da empresa", 12, 15.5, {t: 8.5, c: P.rgb(1, 0.78, 0.6)});
    txt("Mês: " + mesNome.toUpperCase() + "   Ano: " + M.slice(0, 4), W - 12, 9.5, {b: 1, t: 11, c: P.rgb(1, 1, 1), dir: 1}); txt("Viatura: " + d.viatura, W - 12, 15.5, {t: 9, c: P.rgb(1, 1, 1), dir: 1});
    var y = 29;
    txt("Empresa:", 12, y, {b: 1}); txt(c.empresa, 30, y); txt("NIPC: " + c.nipc, W - 12, y, {dir: 1}); y += 5;
    txt("Morada:", 12, y, {b: 1}); txt(c.morada, 30, y); y += 8;
    /* tabela */
    var X = [12, 21, 41, 53, 73, 85, 105, 117, 137, 149, 186, 198], cab = ["Dia", "Origem", "Partida", "Destino", "Chegada", "Origem", "Partida", "Destino", "Chegada", "Justificação", "Nº kms"];
    ret(12, y - 4, 186, 6.5, claro);
    cab.forEach(function (h, i) { txt(h, i === 10 ? X[11] - 1 : X[i] + 1, y, {b: 1, t: 7, c: cinz, dir: i === 10}); });
    y += 6;
    diasDoMes(M).forEach(function (dia) { var p = d.dias[dia], h = p ? horas(p) : null;
      pg.drawLine({start: {x: mm(12), y: mm(H - y - 1.8)}, end: {x: mm(198), y: mm(H - y - 1.8)}, thickness: 0.3, color: linha});
      txt(String(+dia.slice(8)), X[0] + 1, y, {t: 7.5});
      if (h) { [c.origem, h[0], c.destino, h[1], c.destino, h[2], c.origem, h[3], c.justificacao].forEach(function (v, i) { txt(v, X[i + 1] + 1, y, {t: i === 8 ? 6.6 : 7.2}); });
        txt(String(d.km), X[11] - 1, y, {t: 7.5, b: 1, dir: 1}); }
      y += 5.6; });
    y += 3;
    txt("Total de km:", 150, y, {b: 1, t: 9}); txt(String(t.km), 198, y, {b: 1, t: 9, dir: 1}); y += 5.5;
    txt("Valor por km, conforme portaria: " + String(d.eur.toFixed(2)).replace(".", ",") + " €", 12, y, {t: 8.5, c: cinz});
    txt("Total recebido:", 150, y, {b: 1, t: 9}); txt(euros(t.eur) + " €", 198, y, {b: 1, t: 10, dir: 1, c: azul}); y += 9;
    /* recebido por */
    ret(12, y - 4.5, 186, 46, claro);
    txt("Recebido por", 15, y, {b: 1, t: 9, c: azul}); y += 6;
    var ya = y;
    txt("Nome: " + c.nome, 15, y); y += 5.5; txt("Nº fiscal: " + c.nif, 15, y); y += 5.5;
    txt("Morada: " + c.morada.replace(/ (\d{4}-\d{3})/, " · $1"), 15, y, {t: 7.5}); y += 5.5;
    txt("Viatura: " + d.viatura + ((c.nomes_viaturas || {})[d.viatura] ? " (" + c.nomes_viaturas[d.viatura] + ")" : ""), 15, y);
    txt("Data: " + dmy(diasDoMes(M).pop()), 15, y + 5.5);
    txt("Assinatura", 154, ya, {t: 7.5, c: cinz, mid: 1});
    if (d.assin) { var png = await doc.embedPng(d.assin), sw = 56, sh = sw * png.height / png.width; if (sh > 26) { sh = 26; sw = sh * png.width / png.height; }
      pg.drawImage(png, {x: mm(154 - sw / 2), y: mm(H - (ya + 3 + sh)), width: mm(sw), height: mm(sh)}); }
    pg.drawLine({start: {x: mm(122), y: mm(H - ya - 30)}, end: {x: mm(186), y: mm(H - ya - 30)}, thickness: 0.5, color: cinz});
    txt(c.nome, 154, ya + 33.5, {t: 7, c: cinz, mid: 1});
    txt("gerado em " + d.gerado, W - 12, H - 6, {t: 6.5, c: cinz, dir: 1});
    /* marca no rodapé (como marcaPdf em combustivel.js): imagem, ou o nome em texto se a imagem faltar */
    var tm = 7, mx = mm(12), my = mm(6), feito = false;
    if (d.marca) { try { var im = await doc.embedPng(d.marca), hh = tm * 1.7; pg.drawImage(im, {x: mx, y: my - tm * 0.35, width: hh * im.width / im.height, height: hh}); feito = true; } catch (e) { /* segue com texto */ } }
    if (!feito) { var az = P.rgb(0.039, 0.173, 0.278);
      pg.drawText("mystation", {x: mx, y: my, size: tm, font: B, color: az}); mx += B.widthOfTextAtSize("mystation", tm);
      pg.drawText("box", {x: mx, y: my, size: tm, font: B, color: lar}); }
    return doc.save();
  }
  /* Assunto e texto do email à contabilidade (o servidor usa estes; o ecrã mostra-os) */
  function email(d) {
    var t = totais(d), nm = MESES[+d.mes.slice(5, 7) - 1] + " de " + d.mes.slice(0, 4);
    return {
      assunto: "Mapa de quilómetros · " + nm + " · " + d.cfg.nome,
      texto: "Bom dia,\n\nSegue em anexo o mapa de quilómetros de " + nm + " (" + t.n + " dias, " + t.km + " km, " + euros(t.eur) + " €), viatura " + d.viatura + ".\n\nCumprimentos,\n" + d.cfg.nome + "\n" + d.cfg.empresa,
      ficheiro: "Mapa_kms_" + d.mes + "_" + String(d.viatura).replace(/\W/g, "") + ".pdf",
    };
  }
  raiz.KMS_PDF = {fazer: fazer, email: email, totais: totais, diasDoMes: diasDoMes, feriados: feriados, proposta: proposta};
})(typeof globalThis !== "undefined" ? globalThis : window);
