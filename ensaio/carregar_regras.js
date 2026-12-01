/* mystationbox · Carregar (Bloco 2 das pontas da auditoria, 29/11/2026, «Siga»): resumo ficheiro a ficheiro do que o reconhecimento
 * (tipoFicheiro e as provas de carregarFicheiros, areas.js) decidiu. Uma linha por ficheiro: o que é e onde se vê; os recusados no fim.
 * Os leitores de cada documento continuam a confirmar a estação e a recusar o que não bate certo (a mensagem deles aparece na página).
 * Testes: node app/testes/carregar.js */
"use strict";
(function (raiz) {
  var TIPOS = {
    pdf: ["Documento da Repsol (liquidação, fatura, nota de crédito)", "rep", "Repsol e Multibanco"],
    precos: ["Tabela de preços ENSE", "pre", "Preços ENSE"],
    cbos: ["Turno por formas de cobrança (CBOS)", "luc", "Lucro (margens)"],
    folha: ["Folha de fecho do CBOS", "car", "Carregar documentos"],
    xls: ["Folha de turno", "reg", "Registo diário"],
    fatura: ["Fatura digitalizada", "dig", "Digitalizar fatura"],
    foto: ["Fotografia de talão ou fecho", "reg", "Registo diário"],
    tms: ["Fecho mensal TMS", "tms", "Fecho mensal TMS"],
    vendas: ["Relatório de vendas (Excel)", "va", "Relatório de vendas"],
    trf: ["Créditos por transferência", "rep", "Repsol e Multibanco"],
    ext: ["Extrato do banco", "ban", "Banco"],
    cat: ["Catálogo do CBOS", "art", "Artigos"],
    fad: ["Fatura da Adelaide", "fad", "Faturas da Adelaide"],
    hcb: ["Entradas de combustível", "comb", "Receções de combustível"]
  };
  var UM = {xls: "uma folha de turno", foto: "uma fotografia", vendas: "um relatório de vendas"};   // estes leem-se um de cada vez
  function resumo(G) {
    var L = [], fim = [];
    Object.keys(TIPOS).forEach(function (k) {
      (G[k] || []).forEach(function (nome, i) {
        var t = TIPOS[k];
        if (UM[k] && i > 0) L.push({nome: nome, tom: "az", tipo: "Fica para depois: só se lê " + UM[k] + " de cada vez", pg: "", onde: ""});
        else L.push({nome: nome, tom: "ok", tipo: t[0], pg: t[1], onde: t[2]});
      });
    });
    (G.csv || []).forEach(function (nome) { fim.push({nome: nome, tom: "at", tipo: "Recusado: o relatório de vendas tem de ser em Excel (.xlsx), o CSV não diz a estação", pg: "", onde: ""}); });
    (G[""] || []).forEach(function (nome) { fim.push({nome: nome, tom: "at", tipo: "Não reconhecido: não foi gravado", pg: "", onde: ""}); });
    return L.concat(fim);
  }
  var CARREGAR = {resumo: resumo, TIPOS: TIPOS};
  if (typeof module !== "undefined" && module.exports) module.exports = CARREGAR; else raiz.CARREGAR = CARREGAR;
})(this);
