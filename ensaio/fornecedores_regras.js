/* Envio do pedido ao fornecedor (dono, 29/11/2026: «em cada fornecedor quero criar opção envio por email, WhatsApp, etc.»).
   Monta a mensagem e a ligação que abre o email, o WhatsApp ou o telefone com tudo escrito; quem envia é o dono.
   Testes: node app/testes/fornecedores.js */
"use strict";
var FORN = (function () {
  var ENVIO = {email: "📧 Email", whatsapp: "💬 WhatsApp", sms: "📱 SMS", telefone: "📞 Telefone", outro: "Outro"};
  /* dados da empresa que alguns fornecedores pedem no corpo da mensagem (Macos por SMS, dono 29/11/2026). NIF iguais aos dos
     leitores de faturas (adelaide_ler.js, faturas_ler.js). */
  var EMPRESA = {sto: {nome: "Porto João & Nunes, Lda.", estacao: "Estação de Serviço Repsol Santo Tirso (E1344)", nif: "515786217"},
                 pnf: {nome: "Porto & Nunes, Lda.", estacao: "Estação de Serviço Repsol Penafiel Circular (E1346)", nif: "517959054"}};
  /* número para o WhatsApp: só algarismos; 9 algarismos portugueses ganham o 351 à frente */
  function numeroWa(t) {
    var d = String(t || "").replace(/\D/g, "");
    if (d.length === 9) d = "351" + d;
    return d.length >= 11 && d.length <= 15 ? d : "";
  }
  function qtdTxt(q) { return String(Math.round(Number(q) * 100) / 100).replace(".", ","); }
  /* numero (02/12/2026): a nota de encomenda N.º, também por WhatsApp e SMS */
  function mensagem(loja, itens, nota, empresa, numero) {
    var e = empresa ? empresa.nome + "\n" + empresa.estacao + "\nNIF " + empresa.nif + "\n\n" : "";
    return "Bom dia,\n\n" + (numero ? "Nota de encomenda N.º " + numero + "\n\n" : "") + e + "Pedido para a Repsol " + loja + ":\n" + itens.map(function (i) { return "- " + (i.qtd ? qtdTxt(i.qtd) + " " + (i.unidade || "un.") + " " : "") + i.nome + (i.poscode ? " (" + i.poscode + ")" : ""); }).join("\n") +
      (nota ? "\n\n" + nota : "") + "\n\nObrigado.";
  }
  /* Artigos que vão sempre juntos (dono, 02/12/2026): na DELTA, por cada 5 kg de café, 900 copos de café pequenos,
   * 900 palhetas e 1 kg de açúcar. acompanhamentos(nomeFornecedor, itens) → [{nome, qtd, unidade}] que a lista tem de ter;
   * itens = artigos da lista (os tirados já fora). Menos de 5 kg de café também leva um conjunto. */
  var JUNTOS = [{forn: /DELTA/i, artigo: /CAF[ÉE]/i, unidade: "kg", porCada: 5,
    juntar: [{nome: "COPOS CAFÉ PEQUENOS", qtd: 900, unidade: "un."}, {nome: "PALHETAS", qtd: 900, unidade: "un."}, {nome: "AÇÚCAR", qtd: 1, unidade: "kg"}]}];
  /* Tabaco (dono, 02/12/2026: «estes artigos são sempre da Logista»): a mesma divisão do módulo de stock (SUP_B):
   * tabaco aquecido e cigarros eletrónicos (recargas) → LOGISTA; o resto do tabaco → ADELAIDE SOUSA FERREIRA.
   * fornTabaco(categoria do artigo no stock) → padrão do nome do fornecedor, ou null se não for tabaco. */
  var TAB_LOGISTA = ["Tabaco aquecido", "Cigarros eletrónicos"], TAB_ADELAIDE = ["Cigarros", "Cigarrilhas", "Onças", "Latas", "Sacos"];
  function fornTabaco(cat) { return TAB_LOGISTA.indexOf(cat) >= 0 ? /LOGISTA/i : TAB_ADELAIDE.indexOf(cat) >= 0 ? /ADELAIDE/i : null; }
  function acompanhamentos(fornNome, itens) {
    var out = [];
    JUNTOS.forEach(function (r) {
      if (!r.forn.test(fornNome || "")) return;
      var nomes = r.juntar.map(function (j) { return j.nome; });
      var kg = (itens || []).filter(function (i) { return r.artigo.test(i.nome) && nomes.indexOf(String(i.nome).toUpperCase()) < 0 && (i.unidade || "") === r.unidade; })
        .reduce(function (t, i) { return t + Number(i.qtd || 0); }, 0);
      if (!(kg > 0)) return;
      var n = Math.ceil(kg / r.porCada - 1e-9);
      r.juntar.forEach(function (j) { out.push({nome: j.nome, qtd: j.qtd * n, unidade: j.unidade}); });
    });
    return out;
  }
  /* {url, rotulo} conforme a forma de envio do fornecedor; null se faltar o contacto */
  function ligacao(f, assunto, texto) {
    var modo = f.envio || "email";
    if (modo === "whatsapp") { var n = numeroWa(f.whatsapp); return n ? {url: "https://wa.me/" + n + "?text=" + encodeURIComponent(texto), rotulo: "💬 Enviar por WhatsApp"} : null; }
    if (modo === "sms") { var m = numeroWa(f.whatsapp); return m ? {url: "sms:+" + m + "?&body=" + encodeURIComponent(texto), rotulo: "📱 Enviar por SMS"} : null; }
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
  return {fornTabaco: fornTabaco, acompanhamentos: acompanhamentos, qtdTxt: qtdTxt, EMPRESA: EMPRESA, ENVIO: ENVIO, numeroWa: numeroWa, mensagem: mensagem, ligacao: ligacao, porFornecedor: porFornecedor};
})();
if (typeof module !== "undefined") module.exports = FORN;
