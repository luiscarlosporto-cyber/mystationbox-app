/* Cartões no telemóvel (Bloco 3, 29/11/2026, «siga» do dono).
   Nas páginas de números (Caixa do mês, Conferências, Resultados), cada linha de tabela vira um cartão quando o ecrã é estreito:
   a primeira coluna é o título, as outras ficam «nome: valor». Não muda os dados nem o código que desenha as tabelas:
   cada célula recebe o nome da sua coluna (data-l) e o CSS (beta.css, «Cartões no telemóvel») faz o resto.
   «Ver como tabela» volta à tabela de sempre; a escolha fica guardada neste aparelho. */
(function () {
  var VISTAS = ["v-mes", "v-rep", "v-tms", "v-ban", "v-cdm", "v-luc", "v-dsp", "v-ptp", "v-comb", "v-fra", "v-div", "v-red", "v-va"];   // 12/12/2026: + Combustível, Fraude, Dívidas, Redução, Vendas por artigo
  var CHAVE = "msb_cartoes_tabela";

  function emTabela() { try { return localStorage.getItem(CHAVE) === "1"; } catch (e) { return false; } }
  function guardar(v) { try { localStorage.setItem(CHAVE, v ? "1" : "0"); } catch (e) { /* sem armazenamento: fica só nesta visita */ } }

  // Nomes das colunas; tabelas com cabeçalho em mais de uma linha ou células juntas ficam como estão.
  function nomes(t) {
    var h = t.tHead;
    if (!h || h.rows.length !== 1) return null;
    var c = h.rows[0].cells, n = [];
    for (var i = 0; i < c.length; i++) { if (c[i].colSpan > 1) return null; n.push(c[i].textContent.trim()); }
    return n.length >= 3 ? n : null;
  }

  function rotular(t) {
    var n = nomes(t);
    if (!n) return;
    var sc = t.closest(".sc");
    if (sc) sc.classList.add("cart");
    var corpos = [].slice.call(t.tBodies);
    if (t.tFoot) corpos.push(t.tFoot);
    corpos.forEach(function (b) {
      [].forEach.call(b.rows, function (r) {
        if (r.cells.length !== n.length) { r.classList.add("cart-larga"); return; }   // linha de aviso que ocupa a tabela toda
        [].forEach.call(r.cells, function (td, i) { if (td.getAttribute("data-l") !== n[i]) td.setAttribute("data-l", n[i]); });
      });
    });
  }

  function botao(v) {
    if (v.querySelector(".cartBtn")) return;
    var b = document.createElement("button");
    b.className = "lk cartBtn";
    b.type = "button";
    b.onclick = function () { guardar(!emTabela()); aplicar(); };
    v.insertBefore(b, v.firstChild);
  }

  function aplicar() {
    var t = emTabela();
    document.body.classList.toggle("cart-tabela", t);
    [].forEach.call(document.querySelectorAll(".cartBtn"), function (b) { b.textContent = t ? "▦ Ver como cartões" : "☰ Ver como tabela"; });
  }

  function ver(v) {
    var ts = v.querySelectorAll(".sc table");
    [].forEach.call(ts, rotular);
    if (v.querySelector(".sc.cart")) botao(v);
  }

  function iniciar() {
    VISTAS.forEach(function (id) {
      var v = document.getElementById(id);
      if (!v) return;
      ver(v);
      var pend = false;
      new MutationObserver(function () {
        if (pend) return;
        pend = true;
        requestAnimationFrame(function () { pend = false; ver(v); aplicar(); });
      }).observe(v, {childList: true, subtree: true});
    });
    aplicar();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
