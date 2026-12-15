/* mystationbox · Gás e café por turno (dono, 14/12/2026). Regras em gas_cafe_regras.js (GCR).
 * Funcionário: ao picar a entrada e a saída abre um ecrã que só fecha depois de enviar: garrafas de gás cheias e numeradores do
 * moinho do café (msb_gc_pendente / msb_gc_contar). Também ao abrir o Início, se ficou por fazer. Sem avisos nem fotografias.
 * «Chegou gás» no Início: cheias entregues pelo fornecedor da estação (msb_gc_repor).
 * Administrador: Controlo → Gás e café (vista gcf): cada turno com o esperado, o contado e a diferença em euros (PVP do catálogo
 * do CBOS), o café em doses, as passagens de turno, o resumo por colaborador, as reposições (anular com motivo) e as regras
 * (margem e doses por artigo, a confirmar pelo dono). As vendas de cada turno vêm do OCTAN AI (msb_gc_vendas).
 * Usa do index.html: sb, EST, ESTS, esc, dmy, status, falhou, ADMIN; de ler_tudo.js: lerTudo; de areas.js: msbPergunta. */
"use strict";
var GC = {aberto: false, P: null, est: null, g: {}, n: {}, erro: "", aEnviar: false, feito: null};
var GCF = {est: null, D: null, dias: 15};

function gcCss() {
  if (document.getElementById("gcCss")) return;
  var s = document.createElement("style"); s.id = "gcCss";
  s.textContent = ".gc-ov{position:fixed;inset:0;z-index:9050;background:#F3F6FB;overflow-y:auto;-webkit-overflow-scrolling:touch}" +
    ".gc-cx{max-width:520px;margin:0 auto;padding:max(16px,env(safe-area-inset-top)) 16px 28px;display:grid;gap:14px}" +
    ".gc-ok{background:#E7F6EC;color:#146C34;font-weight:600;border-radius:12px;padding:10px 14px}" +
    ".gc-cab{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}" +
    ".gc-chip{color:#fff;font-size:13px;font-weight:600;padding:5px 12px;border-radius:99px}" +
    ".gc-ov h2{margin:0;font-size:26px;line-height:1.15}.gc-ov h3{margin:0 0 4px;font-size:17px}" +
    ".gc-bloco{background:#fff;border-radius:18px;padding:14px;display:grid;gap:4px;box-shadow:0 2px 8px rgba(10,30,70,.06)}" +
    ".gc-lin{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid #E3E9F2}" +
    ".gc-lin:first-of-type{border-top:0}.gc-lin span{flex:1;font-size:16px;font-weight:600}" +
    ".gc-stp{display:flex;align-items:center;gap:6px}" +
    ".gc-stp button{width:44px;height:44px;border-radius:12px;border:1.5px solid #D5DCE8;background:#F6F8FB;font-size:22px;font-weight:600;cursor:pointer;color:#0B1B33}" +
    ".gc-stp input{width:64px;height:44px;text-align:center;font-size:20px;font-weight:700;border:1.5px solid #D5DCE8;border-radius:12px;font-family:inherit}" +
    ".gc-num{width:150px;height:48px;text-align:right;font-size:20px;font-weight:700;border:1.5px solid #D5DCE8;border-radius:12px;padding:0 12px;font-family:inherit}" +
    ".gc-ov input:focus{outline:3px solid #A9C3EA;border-color:#1A63E8}" +
    ".gc-vaz{border-color:#F5B971!important;background:#FFF8EE}" +
    ".gc-b{min-height:54px;border-radius:14px;font-size:17px;font-weight:600;cursor:pointer;font-family:inherit;border:0;color:#fff}" +
    ".gc-b:disabled{opacity:.55;cursor:not-allowed}.gc-sec{background:#fff;color:#0B1B33;border:1.5px solid #D5DCE8}" +
    ".gc-err{color:#B42318;font-weight:600}" +
    ".gcf-tur{display:grid;gap:8px}.gcf-cab{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}" +
    ".gcf-tag{display:inline-block;font-size:13px;font-weight:700;border-radius:99px;padding:3px 10px;white-space:nowrap}" +
    ".gcf-ok{background:#E7F6EC;color:#146C34}.gcf-av{background:#FFF4E5;color:#9A5B00}.gcf-mau{background:#FDECEC;color:#B42318}.gcf-cin{background:#EEF2F7;color:#4A5A70}" +
    ".gcf-ln{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:14px}" +
    ".gcf-dz{width:70px}.gcf-tab td.n,.gcf-tab th.n{text-align:right}";
  document.head.appendChild(s);
}
function gcCor(est) { return est === "pnf" ? "#6D28D9" : "#0B3D91"; }
function gcNomeEst(id) { var e = (window.ESTS || []).find(function (x) { return x.id === id; }); return e ? (e.name || e.short_name) : id; }
function gcTurnoTxt(t) { return t === "t1" ? "Manhã" : "Tarde"; }
function gcEur(c) { return c == null ? "—" : (c / 100).toLocaleString("pt-PT", {minimumFractionDigits: 2, maximumFractionDigits: 2}).replace(/ /g, " ") + " €"; }
function gcQ(n) { return (Math.round(n * 100) / 100).toLocaleString("pt-PT").replace(/ /g, " "); }

/* ---------- Funcionário: contagem obrigatória depois de picar ---------- */
async function gcVerificar(est, momento) {
  est = est || window.EST;
  if (GC.aberto || !est || !window.sb) return;
  var ms = momento ? [momento] : ["saida", "entrada"];
  for (var i = 0; i < ms.length; i++) {
    var r = await sb.rpc("msb_gc_pendente", {p_estacao: est, p_momento: ms[i]});
    if (r.error || !r.data || GC.aberto) continue;   // sem a função na base de dados ou nada por fazer: segue sem ecrã
    GC.aberto = true; GC.P = r.data; GC.est = est; GC.g = {}; GC.n = {}; GC.erro = ""; GC.feito = null; GC.aEnviar = false;
    gcCss();
    var ov = document.createElement("div"); ov.className = "gc-ov"; ov.id = "gcOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Contagem do gás e do café");
    document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
    gcDesenhar();
    return;
  }
}
function gcFechar() { var ov = document.getElementById("gcOv"); if (ov) ov.remove(); document.documentElement.style.overflow = ""; GC.aberto = false; }
function gcLinhaGarrafa(g, val, pref) {
  return "<div class='gc-lin'><span>" + esc(g.nome) + "</span><div class='gc-stp'>" +
    "<button type='button' data-gc-mais='-1' data-gc-cod='" + esc(g.cod) + "' aria-label='Menos " + esc(g.nome) + "'>−</button>" +
    "<input id='" + pref + esc(g.cod) + "' data-gc-cod='" + esc(g.cod) + "' inputmode='numeric' autocomplete='off' value='" + esc(val == null ? "" : val) + "' placeholder='—' aria-label='" + esc(g.nome) + "'" + (val == null || val === "" ? " class='gc-vaz'" : "") + ">" +
    "<button type='button' data-gc-mais='1' data-gc-cod='" + esc(g.cod) + "' aria-label='Mais " + esc(g.nome) + "'>+</button></div></div>";
}
function gcLigarStp(ov, alvo) {
  ov.querySelectorAll("input[data-gc-cod]").forEach(function (i) { i.oninput = function () { alvo[i.dataset.gcCod] = i.value; i.classList.toggle("gc-vaz", i.value.trim() === ""); }; });
  ov.querySelectorAll("[data-gc-mais]").forEach(function (b) {
    b.onclick = function () {
      var i = ov.querySelector("input[data-gc-cod='" + b.dataset.gcCod + "']"), v = GCR.inteiro(i.value, 500);
      v = Math.max(0, (v == null ? 0 : v) + +b.dataset.gcMais); i.value = v; alvo[b.dataset.gcCod] = String(v); i.classList.remove("gc-vaz");
    };
  });
}
function gcDesenhar() {
  var ov = document.getElementById("gcOv"); if (!ov) return;
  var P = GC.P, ent = P.momento === "entrada", nome = ((window.PERFIL && PERFIL.display_name) || "").split(" ")[0];
  if (GC.feito) {
    ov.innerHTML = "<div class='gc-cx' style='min-height:90vh;align-content:center;text-align:center'><div style='font-size:64px;line-height:1'>✅</div>" +
      "<h2>Obrigado" + (GC.feito.nome ? ", " + esc(GC.feito.nome) : "") + "</h2><p class='m0' style='font-size:16px'>Contagem " + (ent ? "do início" : "do fim") + " do turno registada às " + esc(GC.feito.hora) + ".</p>" +
      "<button class='gc-b' id='gcCont' style='background:" + gcCor(GC.est) + "'>Continuar</button></div>";
    document.getElementById("gcCont").onclick = gcFechar;
    return;
  }
  ov.innerHTML = "<div class='gc-cx'><div class='gc-ok'>✔ " + (ent ? "Entrada" : "Saída") + " registada</div>" +
    "<div class='gc-cab'><span class='gc-chip' style='background:" + gcCor(GC.est) + "'>" + esc(gcNomeEst(GC.est)) + "</span><span class='mut f13'>Turno da " + (P.turno === "t1" ? "manhã" : "tarde") + (P.teste ? " · teste" : "") + "</span></div>" +
    "<h2>" + (ent ? "Início do turno" : "Fim do turno") + "</h2>" +
    "<p class='m0'>" + (nome ? esc(nome) + ", c" : "C") + "onte as garrafas de gás <b>cheias</b> e leia os numeradores do moinho do café. Este ecrã só fecha depois de enviar.</p>" +
    "<div class='gc-bloco'><h3>Garrafas cheias</h3>" + P.garrafas.map(function (g) { return gcLinhaGarrafa(g, GC.g[g.cod], "gcG"); }).join("") + "</div>" +
    "<div class='gc-bloco'><h3>Moinho do café</h3>" + P.numeradores.map(function (m) {
      return "<label class='gc-lin'><span>" + esc(P.numeradores.length > 1 ? "Numerador " + m.nome : m.nome) + "</span><input class='gc-num" + (GC.n[m.id] ? "" : " gc-vaz") + "' data-gc-num='" + esc(m.id) + "' inputmode='numeric' autocomplete='off' value='" + esc(GC.n[m.id] || "") + "' placeholder='0'></label>"; }).join("") + "</div>" +
    (GC.erro ? "<div class='gc-err' role='alert'>✖ " + esc(GC.erro) + "</div>" : "") +
    "<button class='gc-b' id='gcEnviar' style='background:" + gcCor(GC.est) + "'" + (GC.aEnviar ? " disabled" : "") + ">" + (GC.aEnviar ? "A enviar…" : "Enviar") + "</button></div>";
  gcLigarStp(ov, GC.g);
  ov.querySelectorAll("[data-gc-num]").forEach(function (i) { i.oninput = function () { GC.n[i.dataset.gcNum] = i.value; i.classList.toggle("gc-vaz", i.value.trim() === ""); }; });
  document.getElementById("gcEnviar").onclick = gcEnviar;
}
async function gcEnviar() {
  if (GC.aEnviar) return;
  var v = GCR.validarContagem(GC.P, GC.g, GC.n);
  if (!v.ok) { GC.erro = v.erro; gcDesenhar(); return; }
  GC.aEnviar = true; GC.erro = ""; gcDesenhar();
  var r = await sb.rpc("msb_gc_contar", {p_estacao: GC.est, p_momento: GC.P.momento, p_garrafas: v.garrafas, p_numeradores: v.numeradores});
  GC.aEnviar = false;
  if (r.error) {
    var m = falhou(r.error);
    if (/nenhuma contagem por fazer/i.test(m)) { gcFechar(); return; }   // já foi enviada noutro aparelho
    GC.erro = m;
  } else GC.feito = r.data;
  gcDesenhar();
}

/* ---------- Funcionário: cartão «Gás e café» no Início, página própria e «Chegou gás» ---------- */
/* 15/12/2026, dono: «mais perceptível e uma janela própria». O cartão mostra se o início e o fim do turno de hoje já foram contados
   e abre a página «Gás e café» (Início › Gás e café, vista gcm), onde se veem as contagens de 7 dias e se corrigem as de hoje e ontem. */
var GC_ICO = "<svg width='22' height='22' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 12c2-2.96 0-7-1-8 0 3.04-1.77 4.74-3 6-1.22 1.27-2 3.26-2 5a6 6 0 1 0 12 0c0-1.53-1.06-3.94-2-5-1.79 3-2.79 3-4 2z'/></svg>";
function gcCartaoHtml() { return "<div id='gcCartao'></div>"; }
/* garrafa de gás simples (15/12/2026, dono: «faz tu uma imagem simples»): ícone de traço branco, como os de «Falta isto» e «Avaria»;
   forma de garrafa compacta (pega com abertura, corpo arredondado, cinta e base), sem marca */
var GC_GARRAFA = "<svg width='26' height='26' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true' style='flex:none'>" +
  "<rect x='8.5' y='1.8' width='7' height='3.6' rx='1.8'/><path d='M5 12.5C5 8 8 5.4 12 5.4s7 2.6 7 7.1V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z'/>" +
  "<path d='M5 15.5h14'/><path d='M8 21v1.2M16 21v1.2'/></svg>";
function gcBotao() {   // opção B do dono (15/12/2026): terceiro botão ao lado de «Falta isto» e «Avaria» (app/colaborador.js, colAtalhos)
  return "<button class='btn' id='gcReporBtn' style='margin:0;min-height:60px;font-size:16px;font-weight:600;background:#E8590C;color:#fff;border:0;display:flex;align-items:center;justify-content:center;gap:8px'>" +
    GC_GARRAFA + "Chegou gás</button>";
}
function gcLigar(box, est) {
  var b = box.querySelector("#gcReporBtn"); if (b) b.onclick = function () { gcRepor(est || EST); };
  var c = box.querySelector("#gcCartao"); if (c) gcCartao(c, est || EST);
}
async function gcCartao(box, est) {
  var r = await sb.rpc("msb_gc_minhas", {p_estacao: est});
  if (r.error || !box.isConnected) return;
  var hoje = new Date().toLocaleDateString("sv-SE", {timeZone: "Europe/Lisbon"}), cor = gcCor(est);
  var H = (r.data.contagens || []).filter(function (c) { return c.dia === hoje; });
  var E = H.find(function (c) { return c.momento === "entrada"; }), S = H.find(function (c) { return c.momento === "saida"; });
  var turno = (E || S) ? gcTurnoTxt((E || S).turno) + " · " : "";
  var caixa = function (tit, c) {
    return "<div style='border-radius:10px;padding:10px;background:" + (c ? "#E7F6EC" : "#FFF4DB") + ";color:" + (c ? "#166534" : "#8A5A00") + "'><div style='font-size:13px'>" + tit + "</div>" +
      "<b style='font-size:15px'>" + (c ? "<svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true' style='vertical-align:-1px'><path d='M5 12l5 5L20 7'/></svg> Contado às " + esc(c.hora) : "Por contar") + "</b></div>"; };
  box.innerHTML = "<section class='card' style='margin:0;padding:16px;border:2px solid " + cor + ";display:grid;gap:12px'>" +
    "<div style='display:flex;align-items:center;gap:12px'><span style='width:44px;height:44px;border-radius:12px;background:" + cor + "1A;color:" + cor + ";display:flex;align-items:center;justify-content:center'>" + GC_ICO + "</span>" +
    "<div><b style='font-size:18px'>Gás e café</b><div class='mut f13'>" + turno + esc(dmy(hoje)) + "</div></div></div>" +
    "<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px'>" + caixa("Início do turno", E) + caixa("Fim do turno", S) + "</div>" +
    "<button class='btn' id='gcAbrir' style='min-height:52px;font-size:16px;font-weight:600;background:" + cor + ";color:#fff;border:0'>Abrir gás e café</button></section>";
  box.querySelector("#gcAbrir").onclick = function () { ir("gcm"); };
}
function carregarGcm() { var b = document.getElementById("gcmCorpo"); if (b) gcPagina(b, EST); }
/* ver e corrigir as próprias contagens (dono: «o funcionário deverá poder entrar ver e editar em qualquer momento», «fica é um registo
   da alteração»): msb_gc_minhas (últimos 7 dias) e msb_gc_corrigir (hoje e ontem; cada correção fica em msb_gc_alteracoes com quem,
   quando, antes, depois e motivo, e a contagem mostra «corrigida»). */
async function gcPagina(box, est) {
  box.innerHTML = "<p class='mut'>A carregar…</p>";
  var r = await sb.rpc("msb_gc_minhas", {p_estacao: est});
  if (r.error) { box.innerHTML = "<div class='card'>⚠ " + esc(falhou(r.error)) + "</div>"; return; }
  gcCss();
  var D = r.data, ed = null, val = {}, num = {}, erro = "", aGravar = false, cor = gcCor(est), ov = box;
  var nomeG = function (cod) { var g = D.garrafas.find(function (x) { return x.cod === cod; }); return g ? g.nome : cod; };
  var nomeN = function (id) { var m = D.numeradores.find(function (x) { return x.id === id; }); return m ? (D.numeradores.length > 1 ? "Numerador " + m.nome : m.nome) : id; };
  var desenhar = function () {
    if (ed) {
      ov.innerHTML = "<div class='gc-cx' style='max-width:640px'><div class='gc-cab'><h2 class='m0'>Corrigir a contagem</h2>" +
        "<button class='gc-b gc-sec' id='gcmVoltar' style='min-height:44px;padding:0 14px'>‹ Voltar</button></div>" +
        "<p class='m0'>" + esc(dmy(ed.dia)) + " · " + gcTurnoTxt(ed.turno) + " · " + (ed.momento === "entrada" ? "início" : "fim") + " do turno (" + esc(ed.hora) + "). A correção fica registada com o seu nome e a hora.</p>" +
        "<div class='gc-bloco'><h3>Garrafas cheias</h3>" + D.garrafas.map(function (g) { return gcLinhaGarrafa(g, val[g.cod], "gcmG"); }).join("") + "</div>" +
        "<div class='gc-bloco'><h3>Moinho do café</h3>" + D.numeradores.map(function (m) {
          return "<label class='gc-lin'><span>" + esc(nomeN(m.id)) + "</span><input class='gc-num' data-gcm-num='" + esc(m.id) + "' inputmode='numeric' autocomplete='off' value='" + esc(num[m.id] == null ? "" : num[m.id]) + "'></label>"; }).join("") + "</div>" +
        "<label class='gc-bloco' style='gap:6px'><h3>Porquê? (opcional)</h3><input id='gcmMotivo' maxlength='300' placeholder='Ex.: contei mal o butano' style='min-height:44px;border:1.5px solid #D5DCE8;border-radius:12px;padding:0 12px;font-size:16px;font-family:inherit'></label>" +
        (erro ? "<div class='gc-err' role='alert'>✖ " + esc(erro) + "</div>" : "") +
        "<button class='gc-b' id='gcmGravar' style='background:" + cor + "'" + (aGravar ? " disabled" : "") + ">" + (aGravar ? "A gravar…" : "Gravar a correção") + "</button></div>";
      gcLigarStp(ov, val);
      ov.querySelectorAll("[data-gcm-num]").forEach(function (i) { i.oninput = function () { num[i.dataset.gcmNum] = i.value; }; });
      ov.querySelector("#gcmVoltar").onclick = function () { ed = null; erro = ""; desenhar(); };
      ov.querySelector("#gcmGravar").onclick = async function () {
        var g = {}, n = {}, falta = null;
        D.garrafas.forEach(function (x) { var v = GCR.inteiro(val[x.cod], 500); if (v == null) falta = falta || x.nome; else g[x.cod] = v; });
        D.numeradores.forEach(function (x) { var v = GCR.inteiro(num[x.id], 999999999); if (v == null) falta = falta || nomeN(x.id); else n[x.id] = v; });
        if (falta) { erro = "Falta " + falta + "."; desenhar(); return; }
        aGravar = true; erro = ""; var motivo = (ov.querySelector("#gcmMotivo") || {}).value || ""; desenhar();
        var q = await sb.rpc("msb_gc_corrigir", {p_id: ed.id, p_garrafas: g, p_numeradores: n, p_motivo: motivo});
        aGravar = false;
        if (q.error) { erro = falhou(q.error); desenhar(); return; }
        var r2 = await sb.rpc("msb_gc_minhas", {p_estacao: est}); if (!r2.error) D = r2.data;
        ed = null; desenhar(); status(true, "✔ Correção gravada às " + q.data.hora + ".");
      };
      return;
    }
    ov.innerHTML = "<div class='gc-cx' style='max-width:640px'><div class='gc-cab'><h2 class='m0'>Gás e café</h2><span class='gc-chip' style='background:" + cor + "'>" + esc(gcNomeEst(est)) + "</span></div>" +
      "<p class='m0'>As suas contagens dos últimos 7 dias. Pode corrigir as de hoje e de ontem; cada correção fica registada.</p>" +
      (D.contagens.length ? D.contagens.map(function (c) {
        return "<div class='gc-bloco'><div class='gc-cab'><b>" + esc(dmy(c.dia)) + " · " + gcTurnoTxt(c.turno) + " · " + (c.momento === "entrada" ? "início" : "fim") + " · " + esc(c.hora) + "</b>" +
          (c.alteracoes ? "<span class='gcf-tag gcf-av'>✏️ corrigida" + (c.alteracoes > 1 ? " " + c.alteracoes + "×" : "") + "</span>" : "") + "</div>" +
          "<div class='mut' style='font-size:15px;line-height:1.5'>" + Object.keys(c.garrafas || {}).map(function (k) { return esc(nomeG(k)) + ": <b>" + c.garrafas[k] + "</b>"; }).join(" · ") +
          "<br>" + Object.keys(c.numeradores || {}).map(function (k) { return esc(nomeN(k)) + ": <b>" + gcQ(c.numeradores[k]) + "</b>"; }).join(" · ") + "</div>" +
          (c.pode ? "<button class='gc-b gc-sec' data-gcm-ed='" + c.id + "' style='min-height:48px'>✏️ Corrigir</button>" : "<div class='mut f13'>Só para ver</div>") + "</div>";
      }).join("") : "<div class='gc-bloco'><p class='m0'>Ainda não fez contagens nos últimos 7 dias.</p></div>") + "</div>";
    ov.querySelectorAll("[data-gcm-ed]").forEach(function (b) { b.onclick = function () {
      ed = D.contagens.find(function (x) { return x.id === +b.dataset.gcmEd; }); val = {}; num = {}; erro = "";
      Object.keys(ed.garrafas || {}).forEach(function (k) { val[k] = String(ed.garrafas[k]); });
      Object.keys(ed.numeradores || {}).forEach(function (k) { num[k] = String(ed.numeradores[k]); });
      desenhar(); window.scrollTo(0, 0);
    }; });
  };
  desenhar();
}
async function gcRepor(est) {
  if (GC.aberto) return;
  var r = await sb.from("msb_gc_config").select("estacao,garrafas,fornecedor").eq("estacao", est).maybeSingle();
  if (r.error || !r.data) { status(false, "⚠ O registo do gás ainda não está ativo nesta estação."); return; }
  gcCss();
  GC.aberto = true;
  var cfg = r.data, val = {}, erro = "", aEnviar = false, feito = null;
  var ov = document.createElement("div"); ov.className = "gc-ov"; ov.id = "gcOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Chegou gás");
  document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
  var desenhar = function () {
    if (feito) {
      ov.innerHTML = "<div class='gc-cx' style='min-height:90vh;align-content:center;text-align:center'><div style='font-size:64px;line-height:1'>🚚</div><h2>Reposição registada</h2>" +
        "<p class='m0' style='font-size:16px'>" + feito.total + (feito.total === 1 ? " garrafa" : " garrafas") + " da " + esc(cfg.fornecedor) + " às " + esc(feito.hora) + ".</p>" +
        "<button class='gc-b' id='gcFim' style='background:" + gcCor(est) + "'>Continuar</button></div>";
      ov.querySelector("#gcFim").onclick = gcFechar; return;
    }
    ov.innerHTML = "<div class='gc-cx'><div class='gc-cab'><span class='gc-chip' style='background:" + gcCor(est) + "'>" + esc(gcNomeEst(est)) + "</span></div>" +
      "<h2>Chegou gás</h2><p class='m0'>Fornecedor: <b>" + esc(cfg.fornecedor) + "</b>. Escreva as garrafas <b>cheias</b> entregues.</p>" +
      "<div class='gc-bloco'><h3>Cheias entregues</h3>" + cfg.garrafas.map(function (g) { return gcLinhaGarrafa(g, val[g.cod] == null ? "" : val[g.cod], "gcR"); }).join("") + "</div>" +
      (erro ? "<div class='gc-err' role='alert'>✖ " + esc(erro) + "</div>" : "") +
      "<button class='gc-b' id='gcReg' style='background:" + gcCor(est) + "'" + (aEnviar ? " disabled" : "") + ">" + (aEnviar ? "A registar…" : "Registar reposição") + "</button>" +
      "<button class='gc-b gc-sec' id='gcCanc'>Cancelar</button></div>";
    ov.querySelectorAll("input[data-gc-cod]").forEach(function (i) { i.classList.remove("gc-vaz"); });
    gcLigarStp(ov, val);
    ov.querySelector("#gcCanc").onclick = gcFechar;
    ov.querySelector("#gcReg").onclick = async function () {
      var v = GCR.validarReposicao(cfg, val);
      if (!v.ok) { erro = v.erro; desenhar(); return; }
      aEnviar = true; erro = ""; desenhar();
      var x = await sb.rpc("msb_gc_repor", {p_estacao: est, p_garrafas: v.garrafas});
      aEnviar = false;
      if (x.error) erro = falhou(x.error); else feito = x.data;
      desenhar();
    };
  };
  desenhar();
}

/* ---------- Administrador: Controlo → Gás e café ---------- */
async function carregarGasCafe(recarregar) {
  var box = document.getElementById("gcfCorpo"); if (!box) return;
  gcCss();
  if (GCF.est !== EST || recarregar) { GCF.est = EST; GCF.D = null; }
  if (!GCF.D) {
    box.innerHTML = "<div class='mut'>A carregar…</div>";
    var est = EST, hoje = new Date().toLocaleDateString("sv-SE", {timeZone: "Europe/Lisbon"});
    var desde = new Date(Date.now() - (GCF.dias - 1) * 864e5).toLocaleDateString("sv-SE", {timeZone: "Europe/Lisbon"});
    var desde1 = new Date(Date.now() - GCF.dias * 864e5).toLocaleDateString("sv-SE", {timeZone: "Europe/Lisbon"});   // o dia antes, para a primeira passagem
    try {
      var r = await Promise.all([
        sb.from("msb_gc_config").select("*").eq("estacao", est).maybeSingle(),
        lerTudo(function () { return sb.from("msb_gc_contagens").select("*").eq("estacao", est).gte("dia", desde1); }, ["id"]),
        lerTudo(function () { return sb.from("msb_gc_reposicoes").select("*").eq("estacao", est).gte("dia", desde1); }, ["id"]),
        lerTudo(function () { return sb.from("msb_gc_vendas").select("dia,turno,linhas,final,lido_em").eq("estacao", est).gte("dia", desde1); }, ["dia", "turno"]),
        lerTudo(function () { return sb.from("msb_catalogo_cbos").select("poscode,nome,categoria,pvp_c").eq("estacao", est); }, ["poscode"])]);
      r.forEach(function (x) { if (x.error) throw x.error; });
      if (est !== EST) return;
      if (!r[0].data) { box.innerHTML = "<section class='card'><p class='mut m0'>O gás e café ainda não está ativo nesta estação.</p></section>"; return; }
      var pvp = {}; r[4].data.forEach(function (a) { if (a.pvp_c != null) pvp[a.poscode] = a.pvp_c; });
      var dias = []; for (var d = new Date(desde1 + "T12:00:00"); d.toLocaleDateString("sv-SE") <= hoje; d = new Date(d.getTime() + 864e5)) dias.push(d.toLocaleDateString("sv-SE"));
      var Q = GCR.quadro(r[0].data, dias, r[1].data, r[2].data, r[3].data, pvp).filter(function (q) { return q.dia >= desde; });
      GCF.D = {cfg: r[0].data, Q: Q, reps: r[2].data.filter(function (x) { return x.dia >= desde; }).sort(function (a, b) { return a.hora < b.hora ? 1 : -1; }),
        cafe: GCR.artigosCafe(r[4].data, r[0].data), hoje: hoje};
    } catch (e) {
      box.innerHTML = "<section class='card'><p class='bad m0'>✖ " + esc(/msb_gc|does not exist|schema cache|42P01|PGRST20/i.test(falhou(e) + (e && e.code || "")) ? "O gás e café ainda não está ativo na base de dados." : falhou(e)) + "</p></section>";
      return;
    }
  }
  var D = GCF.D, cfg = D.cfg, R = GCR.resumo(D.Q);
  var h = "<section class='card cx18'><div class='gcf-cab'><h3 class='m0'>Gás e café · " + esc(gcNomeEst(EST)) + " · últimos " + GCF.dias + " dias</h3>" +
    "<button class='btn' id='gcfAtual'>Atualizar</button></div>" +
    "<p class='mut nota m0'>Gás: esperado = início + reposições − vendidas no CBOS. Café: doses do moinho comparadas com as doses vendidas, margem de " + cfg.margem_doses + (cfg.margem_doses === 1 ? " dose" : " doses") + " por turno. As vendas de cada turno chegam do CBOS até cerca de 1 hora depois do fecho.</p></section>";
  h += "<section class='card cx18'><h3 class='m0'>Por colaborador</h3>" + (R.length ? "<div class='sc'><table class='t gcf-tab'><thead><tr><th class='l'>Colaborador</th><th class='n'>Turnos</th><th class='n'>Garrafas a menos</th><th class='n'>Valor</th><th class='n'>Doses acima da margem</th></tr></thead><tbody>" +
    R.map(function (x) { return "<tr><td class='l'>" + esc(x.nome) + "</td><td class='n'>" + x.turnos + "</td><td class='n'>" + (x.garrafas ? "<b class='bad'>" + gcQ(x.garrafas) + "</b>" : "0") + "</td><td class='n'>" + (x.valor_c ? "<b class='bad'>" + gcEur(x.valor_c) + "</b>" : "—") + "</td><td class='n'>" + (x.doses ? "<b class='bad'>" + gcQ(x.doses) + "</b>" : "0") + "</td></tr>"; }).join("") +
    "</tbody></table></div><p class='mut nota m0'>Quem conta o fim do turno responde por ele.</p>" : "<p class='mut m0'>Ainda não há turnos completos (contagem no início e no fim, e vendas do CBOS).</p>") + "</section>";
  h += "<section class='card cx18'><h3 class='m0'>Turno a turno</h3>" + gcfTurnos(D.Q.filter(function (q) { return q.estado !== "sem_contagens" || q.dia < D.hoje; })) + "</section>";
  h += "<section class='card cx18'><h3 class='m0'>Reposições (" + esc(cfg.fornecedor) + ")</h3>" + (D.reps.length ? "<div class='sc'><table class='t gcf-tab'><thead><tr><th class='l'>Dia</th><th>Hora</th><th class='l'>Quem</th><th class='l'>Cheias entregues</th><th></th></tr></thead><tbody>" +
    D.reps.map(function (x) {
      var g = cfg.garrafas.filter(function (b) { return x.garrafas[b.cod]; }).map(function (b) { return x.garrafas[b.cod] + " × " + b.nome; }).join(", ");
      return "<tr" + (x.anulada_em ? " style='opacity:.55'" : "") + "><td class='l'>" + dmy(x.dia) + "</td><td>" + new Date(x.hora).toLocaleTimeString("pt-PT", {timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit"}) + "</td><td class='l'>" + esc(x.nome) + "</td><td class='l'>" + esc(g) +
        (x.anulada_em ? "<div class='mut f13'>Anulada por " + esc(x.anulada_por || "") + ": " + esc(x.anulada_motivo || "") + "</div>" : "") + "</td><td>" + (x.anulada_em ? "" : "<button class='mini risco' data-gcf-anular='" + x.id + "'>Anular</button>") + "</td></tr>"; }).join("") +
    "</tbody></table></div>" : "<p class='mut m0'>Nenhuma reposição registada nestes dias.</p>") + "<button class='btn' id='gcfRepor'>🚚 Registar reposição</button></section>";
  h += gcfRegras(D);
  box.innerHTML = h;
  box.querySelector("#gcfAtual").onclick = function () { carregarGasCafe(true); };
  box.querySelector("#gcfRepor").onclick = async function () { await gcRepor(EST); var t = setInterval(function () { if (!GC.aberto) { clearInterval(t); carregarGasCafe(true); } }, 800); };
  box.querySelectorAll("[data-gcf-anular]").forEach(function (b) { b.onclick = async function () {
    var m = await msbPergunta("Motivo para anular esta reposição (fica registado):", "", "Anular");
    if (m == null) return;
    var x = await sb.rpc("msb_gc_anular_reposicao", {p_id: +b.dataset.gcfAnular, p_motivo: m});
    if (x.error) status(false, "⚠ " + falhou(x.error)); else { status(true, "✔ Reposição anulada"); carregarGasCafe(true); } }; });
  gcfLigarRegras(box);
}
/* turnos seguidos sem contagens numa só linha (antes de começar, ou dias sem registo), para não encher a página */
function gcfTurnos(L) {
  var h = "", i = 0;
  while (i < L.length) {
    if (L[i].estado !== "sem_contagens") { h += gcfTurno(L[i++]); continue; }
    var j = i; while (j < L.length && L[j].estado === "sem_contagens") j++;
    h += j - i === 1 ? gcfTurno(L[i]) : "<div class='gcf-tur' style='border-top:1px solid #E3E9F2;padding-top:12px'><div class='gcf-cab'><b>" + dmy(L[j - 1].dia) + " a " + dmy(L[i].dia) + "</b><span class='gcf-tag gcf-cin'>" + (j - i) + " turnos sem contagens</span></div></div>";
    i = j;
  }
  return h;
}
function gcfTurno(q) {
  var dia = new Date(q.dia + "T12:00:00").toLocaleDateString("pt-PT", {weekday: "short", day: "2-digit", month: "2-digit"});
  var est = {sem_contagens: ["gcf-cin", "Sem contagens"], sem_entrada: ["gcf-av", "Falta a contagem do início"], sem_saida: ["gcf-av", "Falta a contagem do fim"], sem_vendas: ["gcf-cin", "À espera das vendas do CBOS"]}[q.estado];
  var h = "<div class='gcf-tur' style='border-top:1px solid #E3E9F2;padding-top:12px'><div class='gcf-cab'><b>" + esc(dia) + " · " + gcTurnoTxt(q.turno) + (q.quem.length ? " · " + esc(q.quem.join(", ")) : "") + "</b>";
  if (est) h += "<span class='gcf-tag " + est[0] + "'>" + est[1] + "</span>";
  else {
    var falta = q.gas.filter(function (g) { return g.dif; }), cf = q.cafe;
    h += "<span>" + (falta.length ? "<span class='gcf-tag gcf-mau'>⚠️ Gás " + falta.map(function (g) { return (g.dif > 0 ? "+" : "") + gcQ(g.dif); }).join(" / ") + "</span> " : "<span class='gcf-tag gcf-ok'>✔ Gás certo</span> ") +
      "<span class='gcf-tag " + (cf.estado === "ok" ? "gcf-ok'>✔ Café" : cf.estado === "alarme" ? "gcf-mau'>⚠️ Café +" + gcQ(cf.aMais) : "gcf-av'>ℹ️ Café " + gcQ(cf.aMais)) + "</span>" + (q.final ? "" : " <span class='gcf-tag gcf-cin'>provisório</span>") + "</span>";
  }
  h += "</div>";
  // contagens corrigidas pelo funcionário (15/12/2026): fica à vista quem corrigiu e quando; o antes e o depois estão em msb_gc_alteracoes
  [["E", "início"], ["S", "fim"]].forEach(function (x) { var c = q[x[0]];
    if (c && c.alteracoes) h += "<div class='mut f13'>✏️ Contagem do " + x[1] + " corrigida" + (c.alteracoes > 1 ? " " + c.alteracoes + " vezes" : "") + " por " + esc(c.alterado_nome || "?") +
      (c.alterado_em ? " a " + esc(new Date(c.alterado_em).toLocaleString("pt-PT", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"})) : "") + "</div>"; });
  if (!est) {
    h += "<div class='sc'><table class='t gcf-tab'><thead><tr><th class='l'>Garrafa</th><th class='n'>Início</th><th class='n'>+ Rep.</th><th class='n'>− Vend.</th><th class='n'>Esperado</th><th class='n'>Contado</th><th class='n'>Dif.</th></tr></thead><tbody>" +
      q.gas.map(function (g) { return "<tr><td class='l'>" + esc(g.nome) + "</td><td class='n'>" + g.ini + "</td><td class='n'>" + (g.rep || "") + "</td><td class='n'>" + gcQ(g.vend) + "</td><td class='n'>" + gcQ(g.esp) + "</td><td class='n'>" + g.cont + "</td><td class='n'>" +
        (g.dif ? "<b class='bad'>" + (g.dif > 0 ? "+" : "") + gcQ(g.dif) + (g.valor_c != null ? " · " + gcEur(g.valor_c) : "") + "</b>" : "0") + "</td></tr>"; }).join("") + "</tbody></table></div>" +
      "<div class='gcf-ln'><span>Café: " + gcQ(q.cafe.moinho) + " doses no moinho · " + gcQ(q.cafe.vendido) + " vendidas no CBOS</span><b>" + (q.cafe.aMais > 0 ? "+" : "") + gcQ(q.cafe.aMais) + " (margem " + q.cafe.margem + ")</b></div>";
  }
  var p = q.passagem;
  if (p && !p.ok) h += "<div class='gcf-ln'><span class='gcf-tag gcf-mau'>⚠️ Entre o turno anterior e este</span><span>" +
    esc(p.gas.map(function (g) { return (g.dif > 0 ? "+" : "") + g.dif + " " + g.nome; }).concat(p.doses ? [(p.doses > 0 ? "+" : "") + p.doses + " doses no moinho"] : []).join(" · ")) + " (" + esc(p.de.nome) + " → " + esc(p.ate.nome) + ")</span></div>";
  else if (p) h += "<div class='gcf-ln mut'><span>Passagem do turno anterior: ✔ igual</span></div>";
  return h + "</div>";
}
function gcfTabDoses(L) {
  return "<div class='sc'><table class='t gcf-tab'><thead><tr><th class='l'>Artigo</th><th class='n'>Doses</th></tr></thead><tbody>" +
    L.map(function (a) { return "<tr><td class='l'>" + esc(a.nome) + "<span class='gcf-cod'>" + esc(a.cod) + "</span></td><td class='n'><input class='gcf-dz' data-gcf-dz='" + esc(a.cod) + "' inputmode='numeric' value='" + a.doses + "' aria-label='Doses de " + esc(a.nome) + "'></td></tr>"; }).join("") +
    "</tbody></table></div>";
}
function gcfRegras(D) {
  var cfg = D.cfg, conf = cfg.doses_confirmadas_em;
  return "<section class='card cx18'><h3 class='m0'>Regras</h3>" +
    "<label class='gcf-ln' style='align-items:center'><span>Margem do café por turno (doses)</span><input id='gcfMargem' class='gcf-dz' inputmode='numeric' value='" + cfg.margem_doses + "'></label>" +
    "<h4 class='m0'>Doses por artigo de café</h4>" +
    (conf ? "<p class='mut nota m0'>✔ Confirmadas por " + esc(cfg.doses_confirmadas_por || "") + " a " + dmy(conf) + ".</p>" : "<p class='m0'><span class='gcf-tag gcf-av'>Por confirmar</span> Proposta a partir do catálogo do CBOS: descafeinado, carioca, cevada, máquinas automáticas e cápsulas não passam pelo moinho (0).</p>") +
    // 15/12/2026 (dono: «51828336 café... é só este nas duas estações»): em cima só os artigos que contam doses; os outros ficam
    // fechados em «Ver os outros artigos de café». O código vai por baixo do nome, para a coluna das doses caber no telemóvel.
    gcfTabDoses(D.cafe.filter(function (a) { return a.doses > 0; })) +
    (D.cafe.some(function (a) { return !(a.doses > 0); }) ? "<details class='gcf-outros'><summary>Ver os outros artigos de café (" + D.cafe.filter(function (a) { return !(a.doses > 0); }).length + ", contam 0 doses)</summary>" +
      gcfTabDoses(D.cafe.filter(function (a) { return !(a.doses > 0); })) + "</details>" : "") + "<button class='btn p' id='gcfGravar'>" + (conf ? "Gravar regras" : "Confirmar doses e gravar") + "</button></section>";
}
function gcfLigarRegras(box) {
  var b = box.querySelector("#gcfGravar"); if (!b) return;
  b.onclick = async function () {
    var mg = GCR.inteiro(box.querySelector("#gcfMargem").value, 100), dz = {}, mau = "";
    if (mg == null) { status(false, "⚠ A margem tem de ser um número inteiro."); return; }
    box.querySelectorAll("[data-gcf-dz]").forEach(function (i) { var v = GCR.inteiro(i.value, 4); if (v == null) mau = mau || i.getAttribute("aria-label"); else if (v) dz[i.dataset.gcfDz] = v; });
    if (mau) { status(false, "⚠ " + mau + ": escreva 0, 1, 2, 3 ou 4."); return; }
    b.disabled = true;
    var r = await sb.from("msb_gc_config").update({margem_doses: mg, doses: dz, doses_confirmadas_em: new Date().toISOString(),
      doses_confirmadas_por: (window.PERFIL && PERFIL.display_name) || "Administrador", atualizado_em: new Date().toISOString()}).eq("estacao", EST);
    b.disabled = false;
    if (r.error) status(false, "⚠ " + falhou(r.error)); else { status(true, "✔ Regras gravadas"); carregarGasCafe(true); }
  };
}

window.gcVerificar = gcVerificar;
