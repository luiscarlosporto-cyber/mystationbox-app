/* mystationbox · Comunicações Repsol: regras puras (14/12/2026). Testes em app/testes/repsol_com.js. */
"use strict";
var RCOM = {
  SECCOES: {flashrede: "FlashRede", noticias: "Notícias", email: "Email Repsol"},
  seccao: function (s) { return RCOM.SECCOES[s] || s || ""; },
  // ids lidos por esta pessoa → {id: lido_em}
  mapaLidos: function (L) { var m = {}; (L || []).forEach(function (x) { m[x.com_id] = x.lido_em; }); return m; },
  // por ler: obrigatórios ainda sem leitura
  porLer: function (C, lidos) { return (C || []).filter(function (c) { return c.obrigatorio && !lidos[c.id]; }); },
  // filtro da lista do colaborador: «porler», «todos», «flashrede», «noticias», «email»
  filtrar: function (C, lidos, f) {
    if (f === "porler") return RCOM.porLer(C, lidos);
    if (f === "flashrede" || f === "noticias" || f === "email") return (C || []).filter(function (c) { return c.seccao === f; });
    return (C || []).slice();
  },
  estado: function (c, lidos) { return lidos[c.id] ? "lido" : c.obrigatorio ? "porler" : "consulta"; },
  // quadro do administrador: uma linha por comunicado obrigatório, uma coluna por pessoa da estação
  quadro: function (C, pessoas, L) {
    var m = {}; (L || []).forEach(function (x) { m[x.com_id + "|" + x.user_id] = x.lido_em; });
    return (C || []).filter(function (c) { return c.obrigatorio; }).map(function (c) {
      var cel = (pessoas || []).map(function (p) { return m[c.id + "|" + p.user_id] || null; });
      return {com: c, cel: cel, faltam: cel.filter(function (x) { return !x; }).length};
    });
  },
  totalEmFalta: function (Q) { return (Q || []).reduce(function (a, r) { return a + r.faltam; }, 0); },
  // primeira parte do texto, para o cartão
  resumo: function (t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); n = n || 160; return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; },
  // Resumo sem IA (dono, 14/12/2026: sem custos): as primeiras frases do próprio comunicado, sem saudações, fórmulas,
  // caminhos do site, títulos repetidos nem assinatura. Devolve até `n` frases (3); [] se não houver texto que sirva.
  SAUDACAO: /^(bom dia|boa tarde|boa noite|ol[aá]|car[oa]s?|estimad[oa]s?|exm[oa]s?\.?|prezad[oa]s?)\b[^.]{0,60}[,:!]?$/i,
  FIM: /^(obrigad[oa]|cumprimentos|melhores cumprimentos|com os melhores|atentamente|aviso legal|legal advertisement)\b/i,
  FORMULA: /^(é com (grande )?(entusiasmo|satisfação|prazer) que (partilhamos|informamos|comunicamos)( que)?|vimos por este meio (informar|comunicar)( que)?|informamos(-vos)? que|remetemos,? para vosso conhecimento,?|serve o presente para informar( que)?|gostar[ií]amos de informar( que)?)[,:]?\s*/i,
  // texto de um PDF: as linhas partidas pela paginação juntam-se em parágrafos (quebra só depois de pontuação ou em linhas curtas)
  juntarLinhas: function (t) {
    var L = String(t || "").replace(/\r/g, "").split("\n").map(function (l) { return l.replace(/\s+/g, " ").trim(); }), out = "";
    L.forEach(function (l, i) {
      if (!l) { out += "\n"; return; }
      var ant = i ? L[i - 1] : "";
      out += (!ant || /[.:!?;]$/.test(ant) || ant.length < 40 ? "\n" : " ") + l;
    });
    return out.replace(/\n{2,}/g, "\n").trim();
  },
  _simples: function (t) { return String(t || "").toLowerCase().replace(/[‐-―]/g, "-").replace(/\s+/g, " ").trim(); },
  resumoAuto: function (t, n, titulo) {
    n = n || 3;
    var tit = RCOM._simples(titulo), out = [];
    var linhas = String(t || "").replace(/\r/g, "").split(/\n+/).map(function (l) { return l.replace(/\s+/g, " ").trim(); });
    for (var i = 0; i < linhas.length && out.length < n; i++) {
      var l = linhas[i];
      if (!l || RCOM.SAUDACAO.test(l) || /^in[ií]cio\s*\//i.test(l) || /^flash\s*rede\b/i.test(l) || (tit && RCOM._simples(l) === tit) || !/[a-zà-ú]{3}/.test(l)) continue;
      if (RCOM.FIM.test(l)) break;
      var frases = l.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) || [l];
      for (var j = 0; j < frases.length && out.length < n; j++) {
        var f = frases[j].trim().replace(RCOM.FORMULA, "");
        if (f.length < 12 || RCOM.SAUDACAO.test(f)) continue;
        f = f.charAt(0).toUpperCase() + f.slice(1);
        out.push(f.length > 240 ? f.slice(0, 239).replace(/\s+\S*$/, "") + "…" : f);
      }
    }
    return out;
  },
  // o resumo a mostrar: o escrito pelo gerente (uma frase por linha) ou o automático
  resumoDe: function (c) {
    if (c && c.resumo && String(c.resumo).trim()) return String(c.resumo).split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 6);
    return RCOM.resumoAuto(c && c.texto, 3, c && c.titulo);
  },
  e_imagem: function (f) { return !!f && (f.tipo === "png" || f.tipo === "jpg" || /\.(png|jpe?g)$/i.test(f.original || "")); },
  dataPt: function (d) { return d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "—"; }
};
if (typeof module !== "undefined") module.exports = RCOM;
