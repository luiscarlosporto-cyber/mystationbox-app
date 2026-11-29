/* Envio do pedido ao fornecedor (dono, 29/11/2026: «em cada fornecedor quero criar opção envio por email, WhatsApp, etc.»).
   Monta a mensagem e a ligação que abre o email, o WhatsApp ou o telefone com tudo escrito; quem envia é o dono.
   Testes: node app/testes/fornecedores.js */
"use strict";
var FORN = (function () {
  var ENVIO = {email: "📧 Email", whatsapp: "💬 WhatsApp", telefone: "📞 Telefone", outro: "Outro"};
  /* número para o WhatsApp: só algarismos; 9 algarismos portugueses ganham o 351 à frente */
  function numeroWa(t) {
    var d = String(t || "").replace(/\D/g, "");
    if (d.length === 9) d = "351" + d;
    return d.length >= 11 && d.length <= 15 ? d : "";
  }
  function qtdTxt(q) { return String(Math.round(Number(q) * 100) / 100).replace(".", ","); }
  function mensagem(loja, itens, nota) {
    return "Bom dia,\n\nPedido para a Repsol " + loja + ":\n" + itens.map(function (i) { return "- " + (i.qtd ? qtdTxt(i.qtd) + " " + (i.unidade || "un.") + " " : "") + i.nome + (i.poscode ? " (" + i.poscode + ")" : ""); }).join("\n") +
      (nota ? "\n\n" + nota : "") + "\n\nObrigado.";
  }
  /* {url, rotulo} conforme a forma de envio do fornecedor; null se faltar o contacto */
  function ligacao(f, assunto, texto) {
    var modo = f.envio || "email";
    if (modo === "whatsapp") { var n = numeroWa(f.whatsapp); return n ? {url: "https://wa.me/" + n + "?text=" + encodeURIComponent(texto), rotulo: "💬 Enviar por WhatsApp"} : null; }
    if (modo === "email") return f.email ? {url: "mailto:" + f.email + "?subject=" + encodeURIComponent(assunto) + "&body=" + encodeURIComponent(texto), rotulo: "📧 Enviar por email"} : null;
    if (modo === "telefone") { var t = String(f.contacto || "").replace(/[^\d+]/g, ""); return t.length >= 9 ? {url: "tel:" + t, rotulo: "📞 Ligar " + f.contacto} : null; }
    return null;
  }
  /* artigos marcados «Encomendar», por fornecedor (os sem fornecedor ficam em «0») */
  function porFornecedor(itens) {
    var g = {};
    itens.filter(function (i) { return i.decisao === "encomendar"; }).forEach(function (i) { var k = i.fornecedor_id || 0; (g[k] = g[k] || []).push(i); });
    return g;
  }
  return {qtdTxt: qtdTxt, ENVIO: ENVIO, numeroWa: numeroWa, mensagem: mensagem, ligacao: ligacao, porFornecedor: porFornecedor};
})();
if (typeof module !== "undefined") module.exports = FORN;
