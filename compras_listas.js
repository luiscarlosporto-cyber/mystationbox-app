/* mystationbox · Compras → Listas por fornecedor (dono, 29/11/2026: «com pedidos diferentes, ao tratar o que entender entre os
   artigos sugeridos, criar uma lista de compras por fornecedor, e depois, quando decidir, validar e enviar»). Só administrador.
   «Encomendar» nas Compras sugeridas junta o artigo à lista ABERTA do fornecedor escolhido (artigos de pedidos diferentes juntam-se).
   Aqui acertam-se quantidades, tiram-se artigos e, quando se decide, «Validar e enviar»: abre o email ou o WhatsApp com o pedido escrito
   (fornecedores_regras.js) e a lista fica enviada (não muda mais; a seguinte começa vazia). Tabelas: msb_compras_listas, msb_compras_itens. */
"use strict";
var LCF = {est: null, L: null, enviadas: false, msg: null};
var LCF_UNID = ["un.", "cx.", "vol.", "emb.", "kg", "l"];

/* junta um artigo das Compras sugeridas à lista aberta do fornecedor (cria a lista se ainda não houver). Devolve o id do artigo na lista. */
async function lcfJuntar(est, fornecedor_id, item) {
  var l = await sb.from("msb_compras_listas").select("id").eq("estacao", est).eq("fornecedor_id", fornecedor_id).eq("estado", "aberta").maybeSingle();
  if (l.error) throw l.error;
  var lista = l.data && l.data.id;
  if (!lista) {
    var n = await sb.from("msb_compras_listas").insert({estacao: est, fornecedor_id: fornecedor_id}).select("id").single();
    if (n.error) {   // outra janela criou-a entretanto
      var de = await sb.from("msb_compras_listas").select("id").eq("estacao", est).eq("fornecedor_id", fornecedor_id).eq("estado", "aberta").maybeSingle();
      if (de.error || !de.data) throw n.error; lista = de.data.id;
    } else lista = n.data.id;
  }
  var i = await sb.from("msb_compras_itens").insert({lista_id: lista, estacao: est, poscode: item.poscode || null, nome: item.nome || item.texto || "Artigo", qtd: 1, origem_item: item.id || null}).select("id").single();
  if (i.error) throw i.error;
  return i.data.id;
}

async function carregarListasForn() {
  var box = $("#lcfCorpo"); if (!box) return;
  if (!ADMIN || window.GESTOR) { box.innerHTML = "<div class='card p14'>Só o administrador vê as listas de compras.</div>"; return; }
  LCF.est = EST;
  box.innerHTML = "<div class='card p14 mut'>A carregar…</div>";
  try {
    var q = await Promise.all([
      sb.from("msb_compras_listas").select("id,fornecedor_id,estado,nota,criada_em,enviada_em,canal,numero,email_para,email_erro,msb_compras_itens(id,poscode,nome,qtd,unidade,origem_item,criado_em,tirado_em)")
        .eq("estacao", EST).eq("estado", LCF.enviadas ? "enviada" : "aberta").order(LCF.enviadas ? "enviada_em" : "criada_em", {ascending: !LCF.enviadas}).limit(40),
      sb.from("msb_fornecedores").select("id,nome,produtos,envio,email,whatsapp,contacto,ligacao,dados_empresa").eq("estacao", EST)
    ]);
    if (q[0].error) throw q[0].error;
    var F = q[1].data || [];
    if (F.some(function (f) { return f.ligacao; })) {   // Adelaide e Logista: o email das encomendas de tabaco
      var c = await sb.from("companies").select("email_tabaco,email_aquecido").eq("id", EST).maybeSingle();
      F.forEach(function (f) { if (f.ligacao) f.email = (c.data || {})[f.ligacao] || ""; });
    }
    LCF.F = F; LCF.L = q[0].data || [];
  } catch (e) {
    box.innerHTML = "<div class='card msgErr p12'>✖ " + esc(/msb_compras|does not exist|42P01|schema cache/i.test(falhou(e) + (e.code || "")) ? "As listas por fornecedor ainda não estão ativas na base de dados." : falhou(e)) + "</div>"; return;
  }
  lcfDesenhar();
}

function lcfDesenhar() {
  var box = $("#lcfCorpo"); if (!box || !LCF.L) return;
  var est = (ESTS.find(function (e) { return e.id === EST; }) || {}), loja = est.name || EST;
  var forn = function (id) { return LCF.F.find(function (f) { return f.id === id; }) || {nome: "?"}; };
  var dt = function (t) { return t ? new Date(t).toLocaleString("pt-PT", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"}) : ""; };
  var h = "<section class='card p14'><div class='lcf-topo'><h2 class='m0'>🧾 Nova encomenda a fornecedor · " + esc(est.short_name || EST) + "</h2><div class='bar'>" +
    "<button class='btn p' data-ver='0'>Por enviar</button><button class='btn' id='lcfIrEfn'>📦 Encomendas enviadas</button></div></div>" +
    "<p class='mut nota'>«Adicionar à lista» nas Compras sugeridas junta o artigo à lista do fornecedor escolhido; também pode começar uma lista aqui e acrescentar artigos à mão. Acerte as quantidades e, quando decidir, «Validar e enviar»: cada envio fica com o número da encomenda e passa para Encomendas enviadas a fornecedores.</p>" +
    /* 02/12/2026 (dono: «na lista devo poder editar e acrescentar manualmente»): começar uma lista sem passar pelas sugeridas */
    "<div class='lcf-nova'><select id='lcfNovaF' aria-label='Fornecedor'><option value=''>— fornecedor —</option>" + LCF.F.filter(function (f) { return f.ativo !== false; }).map(function (f) { return "<option value='" + f.id + "'>" + esc(f.nome) + "</option>"; }).join("") + "</select><button class='btn' id='lcfNova'>＋ Nova lista</button></div>" +
    (LCF.msg ? "<p class='" + (LCF.msg.ok ? "ok" : "bad") + "'>" + esc(LCF.msg.t) + "</p>" : "") + "</section>";
  var visiveis = LCF.L.filter(function (l) { return l.estado !== "aberta" || (LCF.novas || {})[l.id] || (l.msb_compras_itens || []).some(function (i) { return !i.tirado_em; }); });
  if (!visiveis.length) h += "<section class='card p14 mut'>" + (LCF.enviadas ? "Ainda não enviou nenhuma lista." : "Não há listas por enviar. Em Compras → Sugeridas, escolha o fornecedor e carregue em «Adicionar à lista».") + "</section>";
  h += LCF.L.map(function (l) {
    var f = forn(l.fornecedor_id), I = (l.msb_compras_itens || []).filter(function (i) { return !i.tirado_em; }).sort(function (a, b) { return a.id - b.id; });
    if (l.estado === "aberta" && !I.length && !(LCF.novas || {})[l.id]) return "";   // lista apagada (vazia): não aparece; volta a encher-se se lhe juntarem artigos
    var aberta = l.estado === "aberta", lig = FORN.ligacao(f, "Pedido Repsol " + loja, FORN.mensagem(loja, I, l.nota, f.dados_empresa ? FORN.EMPRESA[EST] : null));
    return "<section class='card p14 lcf-l' data-l='" + l.id + "'><div class='lcf-topo'><div><h3 class='m0'>" + esc(f.nome) + "</h3><div class='mut f13'>" + I.length + (I.length === 1 ? " artigo" : " artigos") +
      (aberta ? " · aberta desde " + dt(l.criada_em) : " · enviada " + dt(l.enviada_em) + (l.canal ? " por " + FORN.ENVIO[l.canal] : "")) +
      (l.numero && !aberta ? " · <b>Nota N.º " + esc(l.numero) + "</b>" + (l.email_para ? " para " + esc(l.email_para) : "") : "") + "</div>" +
      (aberta && l.email_erro ? "<div class='bad f13'>⚠ O último envio falhou: " + esc(l.email_erro) + "</div>" : "") + "</div>" +
      (aberta ? (lig ? "<button class='btn p' data-env='" + l.id + "'>✔ Validar e enviar · " + FORN.ENVIO[f.envio || "email"] + "</button>" : "<span class='mut f13'>Sem " + (f.envio === "whatsapp" || f.envio === "sms" ? "número de telemóvel" : f.envio === "email" ? "email" : "contacto") + ": acrescente em Lista de fornecedores</span>") : "") + "</div>" +
      "<div class='lcf-itens'>" + I.map(function (i) {
        return "<div class='lcf-i'><div class='lcf-nm'>" + (aberta ? "<input class='lcf-n' maxlength='200' value='" + esc(i.nome) + "' data-nm='" + i.id + "' aria-label='Nome do artigo'>" : "<b>" + esc(i.nome) + "</b>") + (i.poscode ? " <span class='mut f13'>" + esc(i.poscode) + "</span>" : "") + "</div>" +
          (aberta ? "<input class='lcf-q' type='number' min='0.01' step='any' inputmode='decimal' value='" + Number(i.qtd) + "' data-q='" + i.id + "' aria-label='Quantidade de " + esc(i.nome) + "'>" +
            "<select class='lcf-u' data-u='" + i.id + "' aria-label='Unidade'>" + LCF_UNID.map(function (u) { return "<option" + (u === i.unidade ? " selected" : "") + ">" + u + "</option>"; }).join("") + "</select>" +
            "<button class='lk' data-tirar='" + i.id + "' aria-label='Tirar " + esc(i.nome) + "'>Tirar</button>"
            : "<span>" + FORN.qtdTxt(i.qtd) + " " + esc(i.unidade) + "</span>") + "</div>";
      }).join("") + "</div>" +
      (aberta ? "<div class='lcf-mais'><input class='lcf-nn' maxlength='200' placeholder='Escreva o nome ou o código do artigo' autocomplete='off' data-nn='" + l.id + "'><input class='lcf-nq' type='number' min='0.01' step='any' inputmode='decimal' value='1' data-nq='" + l.id + "' aria-label='Quantidade'>" +
        "<select class='lcf-u' data-nu='" + l.id + "' aria-label='Unidade'>" + LCF_UNID.map(function (u) { return "<option>" + u + "</option>"; }).join("") + "</select><button class='btn' data-add='" + l.id + "'>+ Acrescentar</button></div>" + "<div class='lcf-sug' data-sug='" + l.id + "'></div>" + "<div class='lcf-apagar'><button class='btn risco' data-apagar='" + l.id + "'>🗑 Apagar esta lista</button></div>" +
        "<label class='fC mt8'><span>Nota para o fornecedor (opcional)</span><input class='lcf-nota' maxlength='1000' data-nota='" + l.id + "' value='" + esc(l.nota || "") + "' placeholder='ex.: entregar até sexta'></label>"
        : (l.nota ? "<p class='mut f13 mt6'>Nota: «" + esc(l.nota) + "»</p>" : "")) + "</section>";
  }).join("");
  box.innerHTML = h;
  box.querySelectorAll("[data-ver]").forEach(function (b) { b.onclick = function () { LCF.enviadas = b.dataset.ver === "1"; LCF.msg = null; carregarListasForn(); }; });
  var upd = async function (tab, id, v) { var r = await sb.from(tab).update(v).eq("id", id); if (r.error) { LCF.msg = {ok: false, t: falhou(r.error)}; lcfDesenhar(); return false; } return true; };
  var item = function (id) { var r = null; LCF.L.forEach(function (l) { (l.msb_compras_itens || []).forEach(function (i) { if (i.id === id) r = i; }); }); return r; };
  box.querySelectorAll("[data-q]").forEach(function (x) { x.onchange = async function () { var v = Number(String(x.value).replace(",", ".")); if (!(v > 0)) { x.value = item(+x.dataset.q).qtd; return; } if (await upd("msb_compras_itens", +x.dataset.q, {qtd: v})) { item(+x.dataset.q).qtd = v; if (await lcfAcompanhar(lcfDaLista(+x.dataset.q))) return carregarListasForn(); lcfDesenhar(); } }; });
  box.querySelectorAll("[data-u]").forEach(function (x) { x.onchange = async function () { if (await upd("msb_compras_itens", +x.dataset.u, {unidade: x.value})) { item(+x.dataset.u).unidade = x.value; if (await lcfAcompanhar(lcfDaLista(+x.dataset.u))) return carregarListasForn(); lcfDesenhar(); } }; });
  box.querySelectorAll("[data-tirar]").forEach(function (b) { b.onclick = async function () { var id = +b.dataset.tirar; if (await upd("msb_compras_itens", id, {tirado_em: new Date().toISOString(), tirado_por: EU.id})) { item(id).tirado_em = new Date().toISOString(); lcfDesenhar(); } }; });
  box.querySelectorAll("[data-nota]").forEach(function (x) { x.onchange = async function () { var l = LCF.L.find(function (y) { return y.id === +x.dataset.nota; }); if (await upd("msb_compras_listas", l.id, {nota: x.value.trim() || null})) { l.nota = x.value.trim() || null; lcfDesenhar(); } }; });
  box.querySelectorAll("[data-add]").forEach(function (b) { b.onclick = async function () {
    var inp = box.querySelector("[data-nn='" + b.dataset.add + "']"), nome = (inp.value || "").trim(); if (!nome) return inp.focus();
    var qn = Number(String((box.querySelector("[data-nq='" + b.dataset.add + "']") || {}).value || "1").replace(",", ".")), un = (box.querySelector("[data-nu='" + b.dataset.add + "']") || {}).value || "un.";
    var r = await sb.from("msb_compras_itens").insert({lista_id: +b.dataset.add, estacao: EST, poscode: inp.dataset.pos && inp.dataset.nomePos === nome ? inp.dataset.pos : null, nome: nome.toUpperCase(), qtd: qn > 0 ? qn : 1, unidade: un}).select("id,poscode,nome,qtd,unidade,tirado_em").single(); if (r.error) { LCF.msg = {ok: false, t: falhou(r.error)}; return lcfDesenhar(); }
    var lst = LCF.L.find(function (l) { return l.id === +b.dataset.add; }); if (lst) { (lst.msb_compras_itens = lst.msb_compras_itens || []).push(r.data); await lcfAcompanhar(lst); }
    carregarListasForn(); }; });
  box.querySelectorAll("[data-env]").forEach(function (b) { b.onclick = function () { lcfEnviar(+b.dataset.env, loja); }; });
  box.querySelectorAll("[data-apagar]").forEach(function (b) { b.onclick = function () { lcfApagar(+b.dataset.apagar); }; });
  box.querySelectorAll("[data-nm]").forEach(function (x) { x.onchange = async function () { var v = x.value.trim().toUpperCase(), it = item(+x.dataset.nm); if (!v) { x.value = it.nome; return; } if (await upd("msb_compras_itens", it.id, {nome: v})) { it.nome = v; x.value = v; if (await lcfAcompanhar(lcfDaLista(it.id))) carregarListasForn(); } }; });
  box.querySelectorAll(".lcf-nn").forEach(function (x) {
    x.onkeydown = function (e) { if (e.key === "Enter") box.querySelector("[data-add='" + x.dataset.nn + "']").click(); else if (e.key === "Escape") lcfSugLimpar(x.dataset.nn); };
    x.oninput = function () { delete x.dataset.pos; clearTimeout(LCF.tSug); LCF.tSug = setTimeout(function () { lcfSugerir(x); }, 250); };
  });
  if ($("#lcfIrEfn")) $("#lcfIrEfn").onclick = function () { ir("efn"); };
  if (window.LCF_NOVA && $("#lcfNovaF")) { window.LCF_NOVA = false; var nf = $("#lcfNovaF"); nf.scrollIntoView({block: "center"}); nf.focus(); nf.classList.add("lcf-realce"); setTimeout(function () { nf.classList.remove("lcf-realce"); }, 2500);
    LCF.msg = null; }
  if ($("#lcfNova")) $("#lcfNova").onclick = async function () {
    var fid = +$("#lcfNovaF").value; if (!fid) { LCF.msg = {ok: false, t: "Escolha o fornecedor da lista nova."}; return lcfDesenhar(); }
    var ja = LCF.L.find(function (l) { return l.fornecedor_id === fid && l.estado === "aberta"; }); if (ja) (LCF.novas = LCF.novas || {})[ja.id] = 1;
    if (!ja) { var r = await sb.from("msb_compras_listas").insert({estacao: EST, fornecedor_id: fid}).select("id").single(); if (r.data) (LCF.novas = LCF.novas || {})[r.data.id] = 1; if (r.error && !/duplicate|23505/i.test(falhou(r.error) + (r.error.code || ""))) { LCF.msg = {ok: false, t: falhou(r.error)}; return lcfDesenhar(); } }
    LCF.msg = {ok: true, t: (ja ? "Já havia uma lista aberta de " : "Lista nova de ") + (LCF.F.find(function (f) { return f.id === fid; }) || {}).nome + ": acrescente os artigos."};
    await carregarListasForn(); var c = $("#lcfCorpo [data-nn]"); var alvo = [].slice.call(document.querySelectorAll("#lcfCorpo .lcf-l")).find(function (s) { return LCF.L.some(function (l) { return l.id === +s.dataset.l && l.fornecedor_id === fid; }); });
    if (alvo) { alvo.scrollIntoView({behavior: "smooth", block: "center"}); var n = alvo.querySelector(".lcf-nn"); if (n) setTimeout(function () { n.focus(); }, 300); }
  };
}

/* Validar e enviar: abre já o email/WhatsApp (tem de ser no toque, senão o navegador bloqueia) e depois fecha a lista */
async function lcfEnviar(id, loja) {
  var l = LCF.L.find(function (x) { return x.id === id; }), f = LCF.F.find(function (x) { return x.id === l.fornecedor_id; }) || {};
  var I = (l.msb_compras_itens || []).filter(function (i) { return !i.tirado_em; });
  if (!I.length) { LCF.msg = {ok: false, t: "A lista de " + f.nome + " está vazia."}; return lcfDesenhar(); }
  if (await lcfAcompanhar(l)) { LCF.msg.t += " Veja a lista e carregue outra vez em «Validar e enviar»."; return carregarListasForn(); }   // nunca sai sem o que vai sempre junto
  if ((f.envio || "email") === "email" && window.ENCOMENDA) return lcfNotaEmail(l, f, I);
  // pergunta do navegador de propósito: a janela do WhatsApp/email tem de abrir no mesmo toque, senão o navegador bloqueia-a
  if (!window.confirm("Validar e enviar a lista de " + f.nome + " (" + I.length + (I.length === 1 ? " artigo" : " artigos") + ")?\n\nAbre o " + (f.envio === "whatsapp" ? "WhatsApp" : "email") + " com o pedido escrito; depois de enviada, a lista não muda.")) return;
  var w = f.envio === "whatsapp" ? window.open("", "_blank") : null;   // aberta já no toque; o endereço vem depois do número
  var num = await lcfNumerar(l);
  if (!num) { if (w) w.close(); LCF.msg = {ok: false, t: "Não foi possível dar número à encomenda. Tente de novo."}; return lcfDesenhar(); }
  /* 02/12/2026 (dono: «email, mensagem ou WhatsApp, sempre o mesmo layout»): o mesmo texto da nota de encomenda do email */
  var d = {numero: num, data: new Date().toLocaleDateString("en-CA", {timeZone: "Europe/Lisbon"}), empresa: ENCOMENDA.EMPRESA[EST], loja: ENCOMENDA.LOJA[EST] || loja, fornecedor: f.nome,
    itens: ENCOMENDA.paraEnvio(f.nome, I.slice().sort(function (a, b) { return a.id - b.id; })), nota: l.nota, assinatura: ENCOMENDA.ASSINATURA};
  var lig = FORN.ligacao(f, ENCOMENDA.assunto(d), ENCOMENDA.texto(d));
  if (lig) { if (w) w.location = lig.url; else if (/^https:/.test(lig.url)) window.open(lig.url, "_blank", "noopener"); else location.href = lig.url; }
  var canal = {email: 1, whatsapp: 1, sms: 1, telefone: 1}[f.envio || "email"] ? (f.envio || "email") : "outro";
  var r = await sb.from("msb_compras_listas").update({estado: "enviada", enviada_em: new Date().toISOString(), enviada_por: EU.id, canal: canal}).eq("id", id).eq("estado", "aberta");
  LCF.msg = r.error ? {ok: false, t: falhou(r.error)} : {ok: true, t: "Encomenda N.º " + num + " a " + f.nome + " enviada. Está em Encomendas enviadas a fornecedores; a próxima lista começa vazia."};
  carregarListasForn();
}

/* Nota de encomenda por email (dono, 02/12/2026): mostra a nota como o fornecedor a recebe e, ao «Enviar», a Edge Function
   msb-encomenda-email envia-a do Gmail da estação, com tabela e PDF em anexo, cópia para o dono; o número dá-se ao enviar. */
function lcfNotaEmail(l, f, I) {
  var hoje = new Date().toLocaleDateString("en-CA", {timeZone: "Europe/Lisbon"});
  var d = {numero: l.numero || "(dado ao enviar)", data: hoje, empresa: ENCOMENDA.EMPRESA[EST], loja: ENCOMENDA.LOJA[EST] || EST, fornecedor: f.nome, itens: ENCOMENDA.paraEnvio(f.nome, I.slice().sort(function (a, b) { return a.id - b.id; })), nota: l.nota, assinatura: ENCOMENDA.ASSINATURA};
  var dl = document.createElement("dialog"); dl.className = "avDlg"; document.body.appendChild(dl);
  dl.innerHTML = "<div class='avDlg-cab'><b>Nota de encomenda · " + esc(f.nome) + "</b><button class='np-x' aria-label='Fechar'>✕</button></div><div class='avDlg-corpo'>" +
    "<p class='mut f13 m0'>Para <b>" + esc(f.email) + "</b> · cópia para si · com o PDF em anexo. Assunto: «" + esc(ENCOMENDA.assunto(d)) + "»</p>" +
    "<iframe class='lcf-prev' title='Nota de encomenda' sandbox></iframe>" +
    "<div class='bar'><button class='btn p' id='lcfMandar'>📧 Enviar nota de encomenda</button><button class='btn' id='lcfNao'>Cancelar</button></div><p class='avMsg' id='lcfMsg' role='status'></p></div>";
  dl.querySelector("iframe").srcdoc = ENCOMENDA.html(d);
  var fechar = function () { dl.close(); dl.remove(); };
  dl.querySelector(".np-x").onclick = fechar; dl.querySelector("#lcfNao").onclick = fechar;
  dl.querySelector("#lcfMandar").onclick = async function () {
    var b = this, m = dl.querySelector("#lcfMsg"); b.disabled = true; m.textContent = "A enviar…";
    try {
      var r = await sb.functions.invoke("msb-encomenda-email", {body: {lista_id: l.id}});
      var o = r.data || {}; if (r.error && r.error.context && r.error.context.json) { try { o = await r.error.context.json(); } catch (e) {} }
      if (!o.ok) throw new Error(o.erro || (r.error && r.error.message) || "O envio falhou.");
      fechar(); LCF.msg = {ok: true, t: "✔ Nota de encomenda N.º " + o.numero + " enviada para " + o.para + (o.aviso ? ". " + o.aviso : ". A próxima lista começa vazia.")}; carregarListasForn();
    } catch (e) { b.disabled = false; m.textContent = "✖ " + falhou(e); carregarListasForn(); }
  };
  dl.showModal();
}

/* número da encomenda (02/12/2026) para os envios por WhatsApp, SMS ou telefone; o email numera na Edge Function.
   Guarda-se na lista ainda aberta; o índice único por estação evita dois iguais (tenta o seguinte). */
async function lcfNumerar(l) {
  if (l.numero) return l.numero;
  var ano = new Date().toLocaleDateString("en-CA", {timeZone: "Europe/Lisbon"}).slice(0, 4);
  for (var t = 0; t < 5; t++) {
    var c = await sb.from("msb_compras_listas").select("id", {count: "exact", head: true}).eq("estacao", EST).like("numero", "%-" + ano + "-%");
    if (c.error) return null;
    var n = ENCOMENDA.numero(EST, +ano, (c.count || 0) + 1 + t);
    var r = await sb.from("msb_compras_listas").update({numero: n}).eq("id", l.id).eq("estado", "aberta").is("numero", null);
    if (!r.error) { l.numero = n; return n; }
  }
  return null;
}

/* Artigos que vão sempre juntos (dono, 02/12/2026; regra em FORN.acompanhamentos): acrescenta o que falta ou sobe a quantidade
   do que já lá está ao café da lista, para cima e para baixo (dono: «mexi nos kgs e agora não volta atrás»). Sem café em kg
   não mexe em nada. Devolve true se mudou alguma coisa. */
function lcfDaLista(itemId) { return LCF.L.find(function (l) { return (l.msb_compras_itens || []).some(function (i) { return i.id === itemId; }); }); }
async function lcfAcompanhar(l) {
  if (!l || l.estado !== "aberta") return false;
  var f = LCF.F.find(function (x) { return x.id === l.fornecedor_id; }) || {}, I = (l.msb_compras_itens || []).filter(function (i) { return !i.tirado_em; }), mudou = false;
  var faltam = FORN.acompanhamentos(f.nome, I);
  for (var k = 0; k < faltam.length; k++) {
    var j = faltam[k], ja = I.find(function (i) { return String(i.nome).toUpperCase() === j.nome; });
    var r = ja ? (Number(ja.qtd) === j.qtd && ja.unidade === j.unidade ? null : await sb.from("msb_compras_itens").update({qtd: j.qtd, unidade: j.unidade}).eq("id", ja.id))
      : await sb.from("msb_compras_itens").insert({lista_id: l.id, estacao: EST, nome: j.nome, qtd: j.qtd, unidade: j.unidade});
    if (r && r.error) { LCF.msg = {ok: false, t: falhou(r.error)}; return true; }
    if (r) mudou = true;
  }
  if (mudou) LCF.msg = {ok: true, t: "Acrescentado com o café, como sempre na " + f.nome + ": " + faltam.map(function (j) { return FORN.qtdTxt(j.qtd) + " " + j.unidade + " " + j.nome.toLowerCase(); }).join(", ") + "."};
  return mudou;
}

/* Sugestões do catálogo da estação ao escrever o artigo à mão (dono, 02/12/2026); a mesma pesquisa da lista de faltas.
   Escolher uma sugestão põe o nome do catálogo e guarda o código CBOS; o que não estiver no catálogo entra como texto. */
function lcfSugLimpar(id) { var c = document.querySelector("#lcfCorpo [data-sug='" + id + "']"); if (c) c.innerHTML = ""; }
async function lcfSugerir(inp) {
  var id = inp.dataset.nn, t = inp.value.trim(), caixa = document.querySelector("#lcfCorpo [data-sug='" + id + "']"), n = (LCF.nSug = (LCF.nSug || 0) + 1);
  if (!caixa) return;
  if (t.length < 2) { caixa.innerHTML = ""; return; }
  var r = await sb.rpc("msb_artigos_pesquisar", {p_estacao: EST, p_texto: t});
  if (n !== LCF.nSug) return;
  if (r.error) { caixa.innerHTML = "<div class='bad f13 mt6'>" + esc(falhou(r.error)) + "</div>"; return; }
  var L = (r.data || []).slice(0, 8);
  caixa.innerHTML = L.length ? L.map(function (a, k) { return "<button type='button' class='lcf-op' data-k='" + k + "'><b>" + esc(a.nome) + "</b> <span class='mut f13'>" + esc(a.poscode || "") + "</span></button>"; }).join("")
    : "<div class='mut f13 lcf-op0'>Não está no catálogo da estação: entra como texto.</div>";
  caixa.querySelectorAll(".lcf-op").forEach(function (b) { b.onclick = function () {
    var a = L[+b.dataset.k]; inp.value = a.nome; inp.dataset.pos = a.poscode || ""; inp.dataset.nomePos = a.nome; caixa.innerHTML = "";
    var q = document.querySelector("#lcfCorpo [data-nq='" + id + "']"); if (q) { q.focus(); q.select(); } }; });
}

/* Apagar uma lista por enviar (dono, 02/12/2026). Nada se apaga da base de dados: os artigos ficam «tirados» (com quem e
   quando) e os pedidos dos funcionários ligados a eles voltam às Compras sugeridas por decidir. A lista vazia deixa de
   aparecer e volta a ser usada quando se juntar outro artigo desse fornecedor. */
async function lcfApagar(id) {
  var l = LCF.L.find(function (x) { return x.id === id; }); if (!l || l.estado !== "aberta") return;
  var f = LCF.F.find(function (x) { return x.id === l.fornecedor_id; }) || {}, I = (l.msb_compras_itens || []).filter(function (i) { return !i.tirado_em; });
  if (!window.confirm("Apagar a lista de " + f.nome + " (" + I.length + (I.length === 1 ? " artigo" : " artigos") + ")?\nOs pedidos dos funcionários que estavam nela voltam às Compras sugeridas.")) return;
  var agora = new Date().toISOString(), ids = I.map(function (i) { return i.id; });
  if (ids.length) {
    var r = await sb.from("msb_compras_itens").update({tirado_em: agora, tirado_por: EU.id}).in("id", ids).is("tirado_em", null);
    if (r.error) { LCF.msg = {ok: false, t: falhou(r.error)}; return lcfDesenhar(); }
    var v = await sb.from("msb_faltas_itens").update({compra_item_id: null, decisao: null, decidido_em: null, decidido_por: null}).in("compra_item_id", ids);
    if (v.error) { LCF.msg = {ok: false, t: "A lista ficou apagada, mas os pedidos não voltaram às Sugeridas: " + falhou(v.error)}; return carregarListasForn(); }
  }
  if (LCF.novas) delete LCF.novas[id];
  LCF.msg = {ok: true, t: "Lista de " + f.nome + " apagada." + (ids.length ? " Os pedidos dos funcionários voltaram às Compras sugeridas." : "")};
  carregarListasForn();
}
