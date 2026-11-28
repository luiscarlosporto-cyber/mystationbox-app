/* mystationbox · Definições → Regras por módulo (Fase 2 da auditoria de 28/11/2026, «Definições tratar» do dono). Só administrador.
 * As regras continuam a viver em cada módulo (onde já são usadas e testadas); esta página junta-as num só sítio e abre cada uma
 * no sítio certo, já com o ecrã posicionado. Não grava nada. */
"use strict";
var REGRAS = [
  {g: "Dinheiro", n: "Margens, bónus do combustível, taxas de exploração e custos fixos", d: "Margem por litro e por categoria da loja, taxas de Loja e Lavagem por mês, custos fixos.", p: "mrg"},
  {g: "Dinheiro", n: "Regras do banco", d: "Como se classifica cada movimento do extrato (aprendidas com o que já classificou).", p: "ban"},
  {g: "Dinheiro", n: "Mapa de kms do gerente", d: "Viaturas, dias e assinatura do mapa para a contabilidade.", p: "kms"},
  {g: "Artigos e stock", n: "Catálogo do CBOS", d: "Artigos, PVP e códigos de barras (ficheiro exportCatalog do CBOS).", p: "art", procura: "Catálogo do CBOS"},
  {g: "Artigos e stock", n: "Produtos e códigos do stock de tabaco", d: "Produtos, códigos e fornecedor de cada artigo do módulo de stock.", p: "prod"},
  {g: "Artigos e stock", n: "Configuração do stock", d: "Ligação do módulo de stock à base de dados.", p: "cfg"},
  {g: "Equipa", n: "Ponto Digital", d: "Local de cada estação (GPS), tolerâncias e lembretes.", p: "pto", procura: "Definições do Ponto Digital"},
  {g: "Equipa", n: "Fardamento", d: "Peças, tamanhos e pedidos da equipa.", p: "fdm"},
  {g: "Equipa", n: "Formação e segurança", d: "Cursos, percursos e extintores.", p: "fsa"},
  {g: "Operação", n: "Avarias: prestadores e modelos de email", d: "Quem trata cada tipo de avaria em cada estação e o email que lhe é enviado.", p: "avg", botao: "#avgPrest"}   // o mesmo botão «Prestadores» da Gestão de avarias
];
function carregarRegras() {
  var box = $("#rgrCorpo"); if (!box) return;
  var gr = "", h = "<p class='rod'>Cada regra continua no seu módulo. Aqui estão todas juntas: carregar numa abre-a no sítio certo, na estação escolhida no topo.</p>";
  REGRAS.forEach(function (r, i) {
    if (r.g !== gr) { h += (gr ? "</div>" : "") + "<h2 class='pnZona'>" + esc(r.g) + "</h2><div class='rgrGr'>"; gr = r.g; }
    h += "<button class='rgrL' data-i='" + i + "'><b>" + esc(r.n) + "</b><span class='mut'>" + esc(r.d) + "</span></button>";
  });
  box.innerHTML = h + "</div>";
  $$("#rgrCorpo [data-i]").forEach(function (b) { b.onclick = function () { abrirRegra(REGRAS[+b.dataset.i]); }; });
}
/* abre a página e, quando o bloco da regra aparecer, leva o ecrã até ele (no máximo 8 segundos à espera) */
function abrirRegra(r) {
  ir(r.p);
  if (!r.procura && !r.botao) return;
  var n = 0;
  (function procura() {
    if (r.botao) { var bt = document.querySelector(r.botao); if (bt) return bt.click(); if (++n < 40) setTimeout(procura, 200); return; }
    var v = document.getElementById("v-" + (VISTA_DA[r.p] || r.p)), alvo = null;
    if (v) Array.prototype.some.call(v.querySelectorAll("h2,h3,b"), function (e) { if (e.textContent.indexOf(r.procura) >= 0) { alvo = e; return true; } return false; });
    if (alvo) { (alvo.closest(".card") || alvo).scrollIntoView({block: "start", behavior: "smooth"}); return; }
    if (++n < 40) setTimeout(procura, 200);
  })();
}
