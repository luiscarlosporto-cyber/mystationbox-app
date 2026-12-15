/* mystationbox · Botão «voltar» do telemóvel (15/12/2026, dono: «Sempre que faço retroceder no telemóvel, o aplicativo fecha» → «sim...e no iphone?»).
 * A app é uma só página: sem isto, o «voltar» do Android não tinha para onde ir e fechava a app. Agora:
 *   1. cada mudança de página fica no histórico (marcar() em areas.js chama voltarRegistar) e «voltar» leva à página anterior;
 *   2. o que estiver aberto por cima (janelas <dialog>, Mais, Procurar, Novo, pormenores do quadro, «Chegou gás») fecha primeiro;
 *   3. os ecrãs obrigatórios (contagem do gás e do café, confirmação do ISP) não fecham: aparece «Termine primeiro este ecrã»;
 *   4. no fundo do histórico pede confirmação: «Toque outra vez em voltar para sair» (2 segundos).
 * iPhone e iPad (sem botão «voltar» na app instalada): aparece um botão ‹ no topo, que faz o mesmo. */
"use strict";
var VOLTAR = {ini: false, ignorar: false, saindo: 0};
(function () {
  if (!window.history || !history.pushState) return;
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var aviso = function (t) { if (window.msbAviso) msbAviso(t, false); };
  var estado = function () { return history.state || {}; };
  var botaoIOS = function () {
    if (!IOS) return;
    var b = document.getElementById("bVolta"), topo = document.getElementById("bTopo");
    if (!b && topo) {
      b = document.createElement("button"); b.id = "bVolta"; b.setAttribute("aria-label", "Voltar"); b.textContent = "‹";
      b.onclick = function () { history.back(); };
      topo.insertBefore(b, topo.firstChild);
    }
    if (b) b.hidden = !(estado().n > 0);
  };
  window.voltarRegistar = function (pg) {
    if (VOLTAR.ignorar) { botaoIOS(); return; }
    try {
      if (!VOLTAR.ini) { VOLTAR.ini = true; history.replaceState({guarda: 1}, ""); history.pushState({msb: pg, n: 0}, ""); botaoIOS(); return; }
      var st = estado();
      if (st.msb === pg) return;
      history.pushState({msb: pg, n: (st.n || 0) + 1}, "");
    } catch (e) { /* sem histórico: fica como antes */ }
    botaoIOS();
  };
  var repor = function () { try { history.pushState({msb: window.PAGINA, n: (estado().n || 0) + 1}, ""); } catch (e) { /* sem histórico */ } };
  window.addEventListener("popstate", function (e) {
    var st = e.state || {};
    if (st.fscEcra) return;   // ecrã completo da formação: trata-se em cursos.js
    // 3) ecrãs obrigatórios
    var gc = document.getElementById("gcOv"), isp = document.getElementById("ispOv");
    if (isp || (gc && gc.getAttribute("aria-label") !== "Chegou gás")) { repor(); aviso("Termine primeiro este ecrã."); return; }
    // 2) o que está aberto por cima
    if (gc && window.gcFechar) { gcFechar(); repor(); return; }
    var dl = document.querySelectorAll("dialog[open]");
    if (dl.length) { try { dl[dl.length - 1].close(); } catch (x) { dl[dl.length - 1].remove(); } repor(); return; }
    var sob = document.querySelector("#bMais, #bPesq, #bNovoM, .fse-fundo, .msbat-ov, #gcMinhasOv");
    if (sob) { sob.remove(); repor(); return; }
    if (document.querySelector(".fsc-ecra")) return;   // fecha-se sozinho (cursos.js)
    // 4) fundo do histórico: confirmar a saída
    if (st.guarda) {
      if (Date.now() - VOLTAR.saindo < 2000) { history.back(); return; }   // segundo toque: sai
      VOLTAR.saindo = Date.now(); repor(); aviso("Toque outra vez em voltar para sair."); return;
    }
    // 1) página anterior
    if (st.msb && st.msb !== window.PAGINA && window.msbIr) {
      VOLTAR.ignorar = true;
      try { msbIr(st.msb); } finally { VOLTAR.ignorar = false; }
    }
    botaoIOS();
  });
})();
