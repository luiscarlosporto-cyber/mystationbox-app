/* mystationbox · Artigos em falta (Stock → Em falta, toda a equipa; não confundir com app/faltas.js, que são as saídas de caixa por entregar) e Compras → Sugeridas pelos funcionários (administrador). 25/11/2026.
 * Decisões do dono: o colaborador faz a lista de uma vez (leitor de códigos ou nome/código), sem quantidades, e no fim
 * valida e envia; pode fazer mais listas; as listas ficam num espaço próprio das Compras (não entram na proposta de domingo).
 * O colaborador só escreve pelas funções msb_faltas_* (base de dados); o administrador marca decisões e «vista».
 * «Encomendar» marca o artigo para encomendar: ainda não o junta sozinho à encomenda do fornecedor. */
"use strict";
var FAL = {d: null, msg: "", sug: null, pedido: 0, temp: null, ocupado: false, ultimo: "", fila: Promise.resolve()};

async function carregarArtigosFalta() {
  var box = $("#falCorpo"); if (!box) return;
  if (!FAL.d) box.innerHTML = "<section class='card'><div class='mut'>A carregar…</div></section>";
  try { var r = await sb.rpc("msb_faltas_minhas", {p_estacao: EST}); if (r.error) throw r.error; FAL.d = r.data; FAL.msg = ""; }
  catch (e) { FAL.d = null; FAL.msg = falFalhou(e); }
  falDesenhar();
}
function falFalhou(e) { var m = falhou(e); return /msb_faltas|does not exist|schema cache|PGRST202/i.test(m + " " + (e && e.code || "")) ? "As Faltas ainda não estão ativas na base de dados." : m; }

function falDesenhar() {
  var box = $("#falCorpo"); if (!box) return;
  if (!FAL.d) { box.innerHTML = "<section class='card'><div class='bad'>" + esc(FAL.msg || "Sem dados.") + "</div></section>"; return; }
  var r = FAL.d.rascunho, it = r ? r.itens : [], n = it.length;
  var h = "<section class='card' style='padding:14px 16px'><div style='display:flex;justify-content:space-between;align-items:center;gap:8px'><h2 class='m0'>🛒 " + (r && r.reaberta ? "A editar lista enviada" : n ? "Lista por enviar" : "Nova lista") + "</h2>" +
    "<span class='mut'>" + n + (n === 1 ? " artigo" : " artigos") + "</span></div>" +
    "<p class='mut' style='margin:6px 0 10px'>Junte todos os artigos que faltam: carregue na câmara e leia vários códigos seguidos (a câmara fica aberta), ou escreva o nome ou o código. No fim, carregue em «Rever e enviar». A lista fica guardada até a enviar.</p>" +
    "<div style='display:flex;gap:8px'><input id='falTxt' type='search' autocomplete='off' enterkeyhint='done' placeholder='Nome ou código do artigo' aria-label='Adicionar artigo à lista' style='flex:1;min-width:0;font-size:17px;min-height:48px'>" +
    "<button id='falCam' class='btn p' style='min-width:56px;min-height:48px' aria-label='Ler código de barras com a câmara'>📷</button></div>" +
    "<div id='falCamBox'></div>" + (FAL.ultimo ? "<div style='margin-top:8px;color:#0B6B3A;font-weight:600'>✔ Juntado: " + esc(FAL.ultimo) + "</div>" : "") + "<div id='falSug'></div>" +
    (FAL.msg ? "<div class='bad mt8'>" + esc(FAL.msg) + "</div>" : "") +
    (n ? "<div style='margin-top:12px;border:1px solid var(--bd);border-radius:12px;overflow:hidden'>" + it.map(falLinha).join("") + "</div>" +
      "<input id='falNota' maxlength='500' placeholder='Nota para a gerência (opcional)' aria-label='Nota para a gerência' style='margin-top:10px;width:100%;box-sizing:border-box;min-height:44px'>" +
      "<button id='falEnviar' class='btn p' style='margin-top:10px;width:100%;min-height:52px;font-size:17px'>Rever e enviar · " + n + (n === 1 ? " artigo" : " artigos") + "</button>"
      : "<div class='mut' style='margin-top:12px'>Ainda sem artigos.</div>") +
    "</section>";
  var env = FAL.d.enviadas || [];
  h += "<section class='card' style='padding:14px 16px'><h2 class='mb4'>Listas enviadas</h2>" +
    (env.length ? "<p class='mut mb8'>Toque numa lista para ver os artigos. Enquanto a gerência não a vir, ainda a pode editar.</p>" : "") +
    (env.length ? env.map(function (l) {
    var vista = l.estado === "vista", it = l.itens || [];
    return "<details style='border-top:1px solid var(--bd);padding:4px 0'><summary style='display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;cursor:pointer;min-height:40px'>" +
      "<div><b>" + falData(l.enviada_em) + "</b> · " + l.n + (l.n === 1 ? " artigo" : " artigos") + (l.reenvios ? " <span class='mut'>(alterada)</span>" : "") + "</div>" +
      "<span class='b' style='white-space:nowrap'>" + (vista ? "✅ Vista pela gerência" : "📨 Enviada") + "</span></summary>" +
      "<ol style='margin:0 0 8px;padding-left:24px'>" + it.map(function (x) {
        var dec = x.decisao === "encomendar" ? " <span class='b'>Vai ser encomendado</span>" : x.decisao === "nao" ? " <span class='b'>Não encomendar</span>" : x.decisao === "tabaco" ? " <span class='b'>Vai ser encomendado</span>" : "";
        return "<li style='padding:4px 0'>" + esc(x.nome) + dec + "</li>";
      }).join("") + "</ol>" + (l.nota ? "<div class='mut' style='margin-bottom:8px'>Nota: «" + esc(l.nota) + "»</div>" : "") +
      (vista ? "" : "<button class='btn' data-reabrir='" + l.id + "' style='width:100%;min-height:48px;margin-bottom:6px'>Editar esta lista</button>") + "</details>";
  }).join("") : "<div class='mut'>Ainda não enviou nenhuma lista.</div>") + "</section>";
  // A câmara contínua tem de sobreviver ao redesenho: guarda-se a caixa viva e volta a pôr-se no sítio.
  var vivo = CAM && CAM.caixa === "#falCamBox" ? $("#falCamBox") : null;
  if (vivo) vivo.remove();
  box.innerHTML = h;
  if (vivo) {
    $("#falCamBox").replaceWith(vivo);
    var v = vivo.querySelector("video"); if (v) v.play().catch(function () {});
    var bc = $("#falCam"); bc.dataset.ic = bc.textContent; bc.textContent = "✕"; bc.setAttribute("aria-label", "Fechar a câmara");
  }
  var i = $("#falTxt");
  i.oninput = function () { clearTimeout(FAL.temp); var v = i.value; FAL.temp = setTimeout(function () { falSugerir(v); }, 300); };
  i.onkeydown = function (e) {   // leitor USB: escreve e dá Enter
    if (e.key !== "Enter") return; e.preventDefault(); clearTimeout(FAL.temp);
    var v = i.value.trim(); if (!v) return;
    if (/^[0-9A-Za-z]{4,20}$/.test(v.replace(/\s/g, "")) && /\d/.test(v)) falAdicionar({codigo: v}); else falSugerir(v);
  };
  $("#falCam").onclick = function () { CAM ? camParar() : camAbrir("#falCamBox", "#falCam", function (c) { falAdicionar({codigo: c}); }, true); };
  box.querySelectorAll("[data-tirar]").forEach(function (b) { b.onclick = function () { falTirar(+b.dataset.tirar); }; });
  if ($("#falEnviar")) $("#falEnviar").onclick = falEnviar;
  box.querySelectorAll("[data-reabrir]").forEach(function (b) { b.onclick = function () { falReabrir(+b.dataset.reabrir); }; });
}
function falLinha(x) {
  var sub = x.poscode ? "CBOS " + esc(x.poscode) + " · " + esc(CATALOGO_CBOS.familia(x.poscode)) : "escrito à mão";
  return "<div style='display:flex;align-items:center;gap:8px;padding:6px 6px 6px 12px;border-top:1px solid var(--bd)'>" +
    "<div style='flex:1;min-width:0'><div style='font-weight:600'>" + esc(x.nome) + "</div><div class='mut f13'>" + sub + "</div>" +
    (x.ja_hoje ? "<div style='font-size:13px;color:#92400E;font-weight:600'>⚠️ Também está numa lista enviada hoje</div>" : "") + "</div>" +
    "<button class='btn' data-tirar='" + x.id + "' aria-label='Tirar " + esc(x.nome) + " da lista' style='min-width:44px;min-height:44px'>✕</button></div>";
}
function falData(iso) { var d = new Date(iso); return d.toLocaleDateString("pt-PT", {day: "2-digit", month: "2-digit"}) + " " + d.toLocaleTimeString("pt-PT", {hour: "2-digit", minute: "2-digit"}); }

async function falSugerir(t) {
  t = String(t || "").trim(); var n = ++FAL.pedido, box = $("#falSug"); if (!box) return;
  if (t.length < 2) { box.innerHTML = ""; return; }
  try {
    var r = await sb.rpc("msb_artigos_pesquisar", {p_estacao: EST, p_texto: t}); if (r.error) throw r.error;
    if (n !== FAL.pedido) return;
    var L = (r.data || []).slice(0, 8);
    box.innerHTML = "<div style='margin-top:8px;border:1px solid var(--bd);border-radius:12px;overflow:hidden'>" +
      L.map(function (a, k) { return "<button class='falOp' data-k='" + k + "' style='display:block;width:100%;text-align:left;padding:10px 12px;border:0;border-top:" + (k ? "1px solid var(--bd)" : "0") + ";background:var(--card);color:inherit;font:inherit;min-height:44px'><b>" + esc(a.nome) + "</b> <span class='mut'>· " + esc(a.poscode) + "</span></button>"; }).join("") +
      "<button id='falLivre' style='display:block;width:100%;text-align:left;padding:10px 12px;border:0;border-top:" + (L.length ? "1px solid var(--bd)" : "0") + ";background:var(--card);color:inherit;font:inherit;min-height:44px'>✏️ Juntar como texto: «" + esc(t) + "»</button></div>";
    box.querySelectorAll(".falOp").forEach(function (b) { b.onclick = function () { falAdicionar({codigo: L[+b.dataset.k].poscode}); }; });
    $("#falLivre").onclick = function () { falAdicionar({texto: t}); };
  } catch (e) { if (n === FAL.pedido) box.innerHTML = "<div class='bad mt8'>" + esc(falhou(e)) + "</div>"; }
}
async function falChamar(fn, args) {
  if (FAL.ocupado) return; FAL.ocupado = true;
  try { var r = await sb.rpc(fn, args); if (r.error) throw r.error; FAL.d = r.data; FAL.msg = ""; return true; }
  catch (e) { FAL.msg = /não encontrado/i.test(e.message || "") ? "❌ " + e.message + ". Procure pelo nome ou junte como texto." : falFalhou(e); return false; }
  finally { FAL.ocupado = false; FAL.pedido++; falDesenhar(); }
}
function falAdicionar(o) {   // em fila, para que várias leituras seguidas da câmara entrem todas
  FAL.fila = FAL.fila.then(async function () {
    var ok = await falChamar("msb_faltas_adicionar", {p_estacao: EST, p_codigo: o.codigo || null, p_texto: o.texto || null});
    if (ok) { var it = (FAL.d.rascunho || {itens: []}).itens; FAL.ultimo = it.length ? it[it.length - 1].nome : ""; falDesenhar(); }
  });
  return FAL.fila;
}
function falTirar(id) { return falChamar("msb_faltas_tirar", {p_item: id}); }
async function falReabrir(id) {   // lista enviada, ainda não vista: volta para cima, para juntar ou tirar artigos e reenviar
  var r = FAL.d && FAL.d.rascunho, n = r ? r.itens.length : 0;
  if (n && !(await msbConfirma("Os " + n + " artigos da lista por enviar passam para a lista que vai editar. Continuar?", "Continuar"))) return;
  FAL.ultimo = "";
  if (await falChamar("msb_faltas_reabrir", {p_lista: id})) { var c = $("#falCorpo"); if (c) c.scrollIntoView({behavior: "smooth"}); }
}
/* Pré-visualização numa janela: todos os artigos, a nota, e só depois envia. */
function falEnviar() {
  var r = FAL.d && FAL.d.rascunho; if (!r || !r.itens.length) return;
  camParar();
  var nota = ($("#falNota") || {}).value || "", n = r.itens.length;
  var dlg = document.createElement("dialog");
  dlg.setAttribute("aria-label", "Rever a lista antes de enviar");
  dlg.style.cssText = "padding:0;border:0;border-radius:18px;width:min(560px,94vw);max-height:88vh;background:var(--card,#fff);color:inherit;box-shadow:0 20px 60px rgba(0,0,0,.35)";
  dlg.innerHTML = "<div style='display:flex;flex-direction:column;max-height:88vh'>" +
    "<div style='padding:16px 18px 8px'><h2 class='m0'>Rever a lista</h2><div class='mut'>" + n + (n === 1 ? " artigo" : " artigos") + " · depois de enviada já não se altera</div></div>" +
    "<ol style='margin:0;padding:0 18px 0 44px;overflow-y:auto;flex:1'>" + r.itens.map(function (x) {
      return "<li style='padding:8px 0;border-top:1px solid var(--bd)'><b>" + esc(x.nome) + "</b><div class='mut f13'>" + (x.poscode ? "CBOS " + esc(x.poscode) : "escrito à mão") + "</div></li>";
    }).join("") + "</ol>" +
    "<div style='padding:10px 18px 16px;border-top:1px solid var(--bd)'>" +
    "<input id='falNotaD' maxlength='500' placeholder='Nota para a gerência (opcional)' aria-label='Nota para a gerência' style='width:100%;box-sizing:border-box;min-height:44px'>" +
    "<div style='display:flex;gap:8px;margin-top:10px'><button class='btn' id='falVoltar' style='flex:1;min-height:52px'>Voltar</button>" +
    "<button class='btn p' id='falConfirmar' autofocus style='flex:2;min-height:52px;font-size:17px'>Enviar lista</button></div></div></div>";
  document.body.appendChild(dlg);
  $("#falNotaD").value = nota || r.nota || "";
  var fechar = function () { try { dlg.close(); } catch (e) { /* já fechada */ } dlg.remove(); };
  dlg.addEventListener("cancel", function (e) { e.preventDefault(); fechar(); });
  $("#falVoltar").onclick = function () { var nn = $("#falNotaD").value; fechar(); if ($("#falNota")) $("#falNota").value = nn; };
  $("#falConfirmar").onclick = async function () {
    var b = $("#falConfirmar"); b.disabled = true; b.textContent = "A enviar…";
    var nn = $("#falNotaD").value; fechar(); FAL.ultimo = "";
    if (await falChamar("msb_faltas_enviar", {p_lista: r.id, p_nota: nn})) { var c = $("#falCorpo"); if (c) c.insertAdjacentHTML("afterbegin", "<div class='card' style='padding:14px 16px;color:#0B6B3A'>Lista enviada à gerência. Enquanto não for vista, ainda a pode editar em «Listas enviadas». Pode começar outra.</div>"); }
  };
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
}

/* ---------- Compras → Sugeridas pelos funcionários (administrador) ---------- */
var SUG = {est: "", estado: "enviada", L: null, sel: null, msg: "", forn: [], pref: {}};
async function carregarSugeridas() {
  var box = $("#sugCorpo"); if (!box) return;
  if (!SUG.L) box.innerHTML = "<section class='card'><div class='mut'>A carregar…</div></section>";
  /* cada estação no seu ambiente: só a estação escolhida no topo (26/11/2026) */
  if (SUG.est !== EST) { SUG.est = EST; SUG.sel = null; }
  var ests = [EST];
  try {
    var q = sb.from("msb_faltas_listas").select("id,estacao,quem,estado,nota,enviada_em,vista_em,vista_por,reenvios,primeiro_envio,msb_faltas_itens(id,poscode,texto,nome,decisao,decidido_por,fornecedor_id,compra_item_id,tabaco_order,tabaco_estado,tabaco_qtd)")
      .in("estacao", ests).order("enviada_em", {ascending: false}).limit(60);
    q = SUG.estado === "enviada" ? q.eq("estado", "enviada") : q.eq("estado", "vista");
    var r = await q; if (r.error) throw r.error;
    SUG.L = r.data || []; SUG.msg = "";
    await sugFornecedores();
    if (!SUG.L.some(function (l) { return l.id === SUG.sel; })) SUG.sel = SUG.L.length ? SUG.L[0].id : null;
  } catch (e) { SUG.L = []; SUG.msg = falFalhou(e); }
  sugDesenhar();
}
/* Fornecedores (dono, 29/11/2026): a lista da estação e o fornecedor preferido de cada artigo (o último escolhido aqui).
   Antes da migração 20261129_msb_fornecedores as tabelas não existem: a página continua a funcionar, só sem a coluna. */
async function sugFornecedores() {
  var cods = []; SUG.L.forEach(function (l) { l.msb_faltas_itens.forEach(function (i) { if (i.poscode && cods.indexOf(i.poscode) < 0) cods.push(i.poscode); }); });
  var q = await Promise.all([sb.from("msb_fornecedores").select("id,nome,produtos,contacto,ativo,ordem,envio,email,whatsapp,ligacao,dados_empresa").eq("estacao", EST).order("ordem").order("nome"),
    cods.length ? sb.from("msb_artigo_fornecedor").select("poscode,fornecedor_id").eq("estacao", EST).in("poscode", cods) : Promise.resolve({data: []})]);
  SUG.forn = q[0].error ? null : (q[0].data || []); SUG.pref = {};
  /* Adelaide e Logista (29/11/2026): o email é o das encomendas de tabaco (companies.email_tabaco / email_aquecido), um só sítio */
  if (SUG.forn && SUG.forn.some(function (f) { return f.ligacao; })) {
    var c = await sb.from("companies").select("email_tabaco,email_aquecido").eq("id", EST).maybeSingle();
    SUG.forn.forEach(function (f) { if (f.ligacao) f.email = (c.data || {})[f.ligacao] || ""; });
  }
  (q[1].data || []).forEach(function (x) { SUG.pref[x.poscode] = x.fornecedor_id; });
  if (window.tabpArtigos) { try { await tabpArtigos(cods); var eo = await sb.from("orders").select("id,status,created_at,lines").eq("status", "pendente").eq("company_id", EST); SUG.encTab = eo.data || []; } catch (e) { /* sem categorias: o tabaco segue como os outros artigos */ } }
  /* tabaco sem preferido: Logista ou Adelaide pela categoria do artigo no módulo de stock (FORN.fornTabaco) */
  var tab = cods.filter(function (c) { return /^59/.test(c) && !SUG.pref[c]; });
  if (SUG.forn && tab.length) {
    var pr = await sb.from("products").select("repsol_code,category").in("repsol_code", tab);
    (pr.data || []).forEach(function (x) {
      if (window.tabpMaquina && tabpMaquina(x.repsol_code)) return;   // tabaco da máquina: não é da Adelaide nem da Logista
      var re = FORN.fornTabaco(x.category), f = re && SUG.forn.find(function (y) { return y.ativo !== false && re.test(y.nome); });
      if (f) SUG.pref[x.repsol_code] = f.id;
    });
  }
}
function sugFornSelect(i) {
  if (!SUG.forn) return "";
  var v = i.fornecedor_id || (i.poscode && SUG.pref[i.poscode]) || "", pre = !i.fornecedor_id && v;
  var ops = SUG.forn.filter(function (f) { return f.ativo || f.id === v; });
  return "<select class='sugForn" + (pre ? " pre" : "") + "' data-forn='" + i.id + "' aria-label='Fornecedor de " + esc(i.nome) + "'><option value=''>— escolher —</option>" +
    ops.map(function (f) { return "<option value='" + f.id + "'" + (f.id === v ? " selected" : "") + ">" + esc(f.nome) + "</option>"; }).join("") + "</select>" +
    (pre ? "<div class='sugPre'>★ preferido deste artigo</div>" : "");
}
function sugDesenhar() {
  var box = $("#sugCorpo"); if (!box) return;
  var nomeEst = function (id) { var e = ESTS.find(function (x) { return x.id === id; }); return e ? (e.short_name || e.name) : id; };
  var bt = function (v, t, on, k) { return "<button class='btn" + (on ? " p" : "") + "' data-" + k + "='" + v + "' style='min-height:40px'>" + t + "</button>"; };
  var h = "<section class='card'><div style='display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between'><h2 class='m0'>🛒 Compras sugeridas · " + esc(nomeEst(EST)) + "</h2>" +
    "<div style='display:flex;flex-wrap:wrap;gap:6px'>" + bt("enviada", "Por ver", SUG.estado === "enviada", "estado") + bt("vista", "Vistas", SUG.estado === "vista", "estado") +
    (SUG.forn ? "<button class='btn' id='sugFornBtn' style='min-height:40px'>🏢 Fornecedores</button>" : "") + "</div></div>" +
    "<p class='mut' style='margin:6px 0 0'>Listas de artigos em falta enviadas pelos colaboradores. Escolha o fornecedor e «Adicionar à lista»: o artigo vai para a lista de compras desse fornecedor (Compras → Nova encomenda a fornecedor).</p>" +
    (SUG.msg ? "<div class='bad mt8'>" + esc(SUG.msg) + "</div>" : "") + "</section>";
  if (!SUG.msg && !SUG.L.length) h += "<section class='card'><div class='mut'>" + (SUG.estado === "enviada" ? "Não há listas por ver." : "Ainda não há listas vistas.") + "</div></section>";
  if (SUG.L.length) {
    var hoje = {}; SUG.L.forEach(function (l) { var d = (l.enviada_em || "").slice(0, 10); l.msb_faltas_itens.forEach(function (i) { if (i.poscode) { var k = l.estacao + d + i.poscode; hoje[k] = (hoje[k] || 0) + 1; } }); });
    var s = SUG.L.find(function (l) { return l.id === SUG.sel; });
    /* 02/12/2026 (dono: «desconfigurado», também no telemóvel): sem tabela; listas em cartões pequenos por cima, artigos agrupados
       por família, cada artigo numa linha com fornecedor, «＋ Lista» e «Não» sempre visíveis; «＋ Adicionar os N» põe a família toda no mesmo fornecedor */
    h += "<div class='sugListas'>" + SUG.L.map(function (l) {
        return "<button data-lista='" + l.id + "' class='sugLst" + (l.id === SUG.sel ? " on" : "") + "'>" +
          "<b>" + esc(l.quem || "—") + " · " + l.msb_faltas_itens.length + " artigos</b>" +
          "<span class='mut f13'>" + falData(l.enviada_em) + " · " + (l.estado === "vista" ? "✅ Vista" : "📨 Por ver") + (l.reenvios ? " · alterada" : "") + "</span>" +
          (l.nota ? "<span class='mut f13'>«" + esc(l.nota.slice(0, 50)) + "»</span>" : "") + "</button>";
      }).join("") + "</div>";
    if (s) {
      var d = (s.enviada_em || "").slice(0, 10), IT = s.msb_faltas_itens.slice().sort(function (a, b) { return a.id - b.id; });
      /* tabaco (02/12/2026): vai para a encomenda de tabaco por aprovar (tabaco_pedidos.js), não para a lista de compras */
      var ehTab = function (i) { return !!(i.poscode && window.tabpGrupo && tabpGrupo(i.poscode)); };
      var estaNa = function (i) { return i.compra_item_id || (i.decisao === "encomendar" && !SUG.forn) || (i.decisao === "tabaco" && i.tabaco_order); };
      var espera = function (i) { return i.decisao === "tabaco" && !i.tabaco_order; };
      var nNa = IT.filter(estaNa).length, nNao = IT.filter(function (i) { return !estaNa(i) && i.decisao === "nao"; }).length, nEsp = IT.filter(espera).length, nPor = IT.length - nNa - nNao - nEsp;
      var vista = s.estado === "enviada" ? "<button class='btn p g' id='sugVista'>✅ Marcar lista como vista</button>" : "";
      h += "<section class='card sugLista'>" +
        "<div class='sugCab'><div><h2 class='m0'>" + esc(nomeEst(s.estacao)) + " · " + esc(s.quem || "—") + "</h2><div class='mut'>" + (s.reenvios ? "Alterada pelo colaborador " + falData(s.enviada_em) + " (1.º envio " + falData(s.primeiro_envio) + ")" : "Enviada " + falData(s.enviada_em)) + " · " + IT.length + " artigos" + (s.vista_em ? " · vista " + falData(s.vista_em) + " por " + esc(s.vista_por || "") : "") + "</div>" +
        "<div class='sugConta'>" + (nNa ? "<span class='sugNa'>✓ " + nNa + " na lista</span> <button class='lk' id='sugVerNa'>" + (SUG.verNa ? "esconder" : "mostrar") + "</button>" : "") + (nNao ? "<span class='sugNao'>✋ " + nNao + " de fora</span>" : "") + (nEsp ? "<span class='sugEsp'>⏳ " + nEsp + " à espera da encomenda de tabaco</span>" : "") + (nPor ? "<b>" + nPor + " por decidir</b>" : "") + "</div></div>" + vista + "</div>" +
        (s.nota ? "<div class='sugNota'><span class='mut'>Nota:</span> «" + esc(s.nota) + "»</div>" : "");
      /* «Fazer encomenda só com estes pedidos» (02/12/2026): por fornecedor de tabaco sem encomenda por aprovar */
      var soTab = ["aquecido", "tabaco"].map(function (g) {
        var I = IT.filter(function (i) { return ehTab(i) && tabpGrupo(i.poscode) === g && !estaNa(i) && i.decisao !== "nao"; });
        if (!I.length || TABACO.encomendaPara(SUG.encTab || [], g)) return "";
        return "<button class='btn az' data-tabso='" + g + "' data-itens='" + I.map(function (i) { return i.id; }).join(",") + "'>🛒 Fazer encomenda à " + esc(TABACO.fornecedor(g).split(" ")[0]) + " só com " + (I.length === 1 ? "este pedido" : "estes " + I.length + " pedidos") + "</button>";
      }).join("");
      if (soTab) h += "<div class='sugSoTab'><span class='mut f13'>Tabaco sem encomenda por aprovar:</span>" + soTab + "</div>";
      var G = [], gi = {};
      IT.forEach(function (i) { var f = i.poscode ? (CATALOGO_CBOS.familia(i.poscode) || "Outros") : "Escritos à mão"; if (!gi[f]) { gi[f] = {f: f, it: []}; G.push(gi[f]); } gi[f].it.push(i); });
      G.sort(function (a, b) { return (a.f === "Escritos à mão") - (b.f === "Escritos à mão") || a.f.localeCompare(b.f, "pt"); });
      h += G.map(function (g, gk) {
        var pend = g.it.filter(function (i) { return !estaNa(i); });
        var fs = pend.map(function (i) { return i.fornecedor_id || (i.poscode && SUG.pref[i.poscode]) || ""; }), igual = fs.length && fs.every(function (x) { return x && x === fs[0]; }) ? fs[0] : "";
        var tabTodos = pend.length > 1 && pend.every(ehTab);
        var todos = tabTodos ? "<span class='sugTodos'><button class='btn az' data-tabfam='" + pend.map(function (i) { return i.id; }).join(",") + "'>＋ Juntar os " + pend.length + " às encomendas de tabaco</button></span>" :
          SUG.forn && pend.length > 1 ? "<span class='sugTodos'><select class='sugForn' data-famforn='" + gk + "' aria-label='Fornecedor para toda a família " + esc(g.f) + "'><option value=''>— fornecedor —</option>" +
          SUG.forn.filter(function (f) { return f.ativo || f.id === igual; }).map(function (f) { return "<option value='" + f.id + "'" + (f.id === igual ? " selected" : "") + ">" + esc(f.nome) + "</option>"; }).join("") + "</select>" +
          "<button class='btn az' data-famadd='" + gk + "' data-itens='" + pend.map(function (i) { return i.id; }).join(",") + "'>＋ Adicionar os " + pend.length + "</button></span>" : "";
        /* 02/12/2026 (dono): o que já passou para a lista de compras não ocupa espaço; «mostrar» no topo volta a pô-lo à vista */
        var vis = SUG.verNa ? g.it : g.it.filter(function (i) { return !estaNa(i); }), nNaF = g.it.length - pend.length;
        if (!vis.length) return "";   // família toda na lista: não aparece (dono, 02/12/2026)
        return "<div class='sugFam'><div class='sugFamCab'><b>" + esc(g.f) + " · " + g.it.length + (nNaF && !SUG.verNa ? " <span class='mut f13'>(" + nNaF + " já na lista)</span>" : "") + "</b>" + todos + "</div>" +
          vis.map(function (i) {
            var dup = i.poscode && hoje[s.estacao + d + i.poscode] > 1, naLista = estaNa(i), fn = naLista && SUG.forn ? (SUG.forn.find(function (f) { return f.id === i.fornecedor_id; }) || {}).nome : "";
            var tg = ehTab(i) && tabpGrupo(i.poscode), tforn = tg ? TABACO.fornecedor(tg).split(" ")[0] : "";
            var ctl = naLista && i.decisao === "tabaco" ? "<span class='sugNa'>✓ " + (i.tabaco_estado === "ja" ? "Já na encomenda" : "Juntado à encomenda") + " · " + TABACO.qtdTxt(+i.tabaco_qtd || 0, (TABP.cat[i.poscode] && ["Latas", "Sacos"].indexOf(TABP.cat[i.poscode].category) < 0) ? "volumes" : "unidades") + "</span>" :
              naLista ? "<span class='sugNa'>✓ Na lista" + (fn ? " · " + esc(fn) : "") + "</span>" :
              tg ? (espera(i) ? "<span class='sugEsp'>⏳ À espera da encomenda da " + esc(tforn) + "</span>" : "") + "<span class='sugBts'>" + (i.decisao === "nao" ? "<span class='sugNao'>✋ Fica de fora</span>" : "") +
                "<button class='btn az' data-tab='" + i.id + "' title='Juntar à encomenda de tabaco por aprovar'>＋ Encomenda de tabaco</button>" +
                (i.decisao !== "nao" ? "<button class='btn' data-dec='nao' data-item='" + i.id + "'>Não</button>" : "") + "</span>" :
              (SUG.forn ? sugFornSelect(i) : "") + "<span class='sugBts'>" + (i.decisao === "nao" ? "<span class='sugNao'>✋ Fica de fora</span>" : "") +
              "<button class='btn az' data-dec='encomendar' data-item='" + i.id + "' title='Adicionar à lista de compras'>＋ Lista</button>" +
              (i.decisao !== "nao" ? "<button class='btn' data-dec='nao' data-item='" + i.id + "'>Não</button>" : "") + "</span>";
            return "<div class='sugArt'><div class='sugNome'><b>" + esc(i.nome) + "</b><span class='mut f13'>" + (i.poscode ? "CBOS " + esc(i.poscode) : "escrito à mão, sem código") + (tforn ? " · <span class='sugForTab'>" + esc(tforn) + "</span>" : i.poscode && window.tabpMaquina && tabpMaquina(i.poscode) ? " · <span class='sugForTab'>🎰 máquina</span>" : "") + "</span>" +
              (dup ? "<span class='sugDup'>⚠️ Também noutra lista desse dia</span>" : "") + "</div><div class='sugCtl'>" + ctl + "</div></div>";
          }).join("") + "</div>";
      }).join("") + (vista ? "<div class='sugFim'>" + vista.replace("id='sugVista'", "id='sugVista2'") + "</div>" : "") + sugEnviarHtml(s) + "</section>";
    }
  }
  box.innerHTML = h;
  box.querySelectorAll("[data-est]").forEach(function (b) { b.onclick = function () { SUG.est = b.dataset.est; carregarSugeridas(); }; });
  box.querySelectorAll("[data-estado]").forEach(function (b) { b.onclick = function () { SUG.estado = b.dataset.estado; SUG.sel = null; carregarSugeridas(); }; });
  box.querySelectorAll("[data-lista]").forEach(function (b) { b.onclick = function () { SUG.sel = +b.dataset.lista; sugDesenhar(); }; });
  box.querySelectorAll("[data-dec]").forEach(function (b) { b.onclick = function () { sugDecidir(+b.dataset.item, b.dataset.dec); }; });
  if ($("#sugVista")) $("#sugVista").onclick = sugVista;
  if ($("#sugVista2")) $("#sugVista2").onclick = sugVista;
  box.querySelectorAll("[data-tab]").forEach(function (b) { b.onclick = function () { b.disabled = true; sugTabaco([+b.dataset.tab]); }; });
  box.querySelectorAll("[data-tabso]").forEach(function (b) { b.onclick = async function () {
    b.disabled = true; var l = SUG.L.find(function (x) { return x.id === SUG.sel; }) || {};
    var I = b.dataset.itens.split(",").map(Number).map(sugItem).filter(Boolean).map(function (i) { i.quem = l.quem || ""; return i; });
    var o = await tabpCriarSo(I, EST, b.dataset.tabso);
    if (o.erro) { SUG.msg = o.erro; return sugDesenhar(); }
    msbAviso("✓ " + tabpResumo(o) + ".", false); carregarSugeridas(); }; });
  box.querySelectorAll("[data-tabfam]").forEach(function (b) { b.onclick = function () { b.disabled = true; sugTabaco(b.dataset.tabfam.split(",").map(Number)); }; });
  if ($("#sugVerNa")) $("#sugVerNa").onclick = function () { SUG.verNa = !SUG.verNa; sugDesenhar(); };
  box.querySelectorAll("[data-famadd]").forEach(function (b) { b.onclick = function () {
    var sel = box.querySelector("[data-famforn='" + b.dataset.famadd + "']"), forn = sel && sel.value ? +sel.value : null;
    if (!forn) { SUG.msg = "Escolha o fornecedor para a família toda antes de adicionar."; return sugDesenhar(); }
    b.disabled = true; sugDecidirVarios(b.dataset.itens.split(",").map(Number), forn); }; });
  box.querySelectorAll("[data-forn]").forEach(function (sel) { sel.onchange = function () { sugGuardarForn(+sel.dataset.forn, sel.value ? +sel.value : null); }; });
  if ($("#sugFornBtn")) $("#sugFornBtn").onclick = sugJanelaFornecedores;
  if ($("#sugIrLcf")) $("#sugIrLcf").onclick = function () { ir("lcf"); };
  if (SUG.juntou) { msbAviso("✓ Adicionado à lista de compras de " + SUG.juntou + ".", false); SUG.juntou = null; }
}
/* Enviar aos fornecedores (29/11/2026): os artigos marcados «Encomendar», por fornecedor, com o botão que abre o email ou o
   WhatsApp com a mensagem escrita (fornecedores_regras.js). Nada é enviado sozinho: o dono revê e envia na sua app. */
function sugEnviarHtml(s) {
  if (!SUG.forn) return "";
  if (window.lcfJuntar) {   // 29/11/2026: o envio faz-se nas Listas por fornecedor, que juntam artigos de várias listas
    var no = s.msb_faltas_itens.filter(function (i) { return i.compra_item_id; });
    if (!no.length) return "";
    var por = {}; no.forEach(function (i) { var f = SUG.forn.find(function (x) { return x.id === i.fornecedor_id; }); var k = f ? f.nome : "Sem fornecedor"; por[k] = (por[k] || 0) + 1; });
    return "<div class='sugEnv'><h3 class='mb4'>Nas listas de compras</h3><div class='mut f13'>" + Object.keys(por).map(function (k) { return esc(k) + ": " + por[k]; }).join(" · ") + "</div>" +
      "<button class='btn p mt8' id='sugIrLcf'>🧾 Abrir as listas por fornecedor</button></div>";
  }
  var g = FORN.porFornecedor(s.msb_faltas_itens), ks = Object.keys(g);
  if (!ks.length) return "";
  var loja = (ESTS.find(function (e) { return e.id === s.estacao; }) || {}).name || s.estacao;
  return "<div class='sugEnv'><h3 class='mb4'>Enviar aos fornecedores</h3><p class='mut nota'>Abre o email ou o WhatsApp com a mensagem escrita. Acrescente as quantidades e envie.</p>" +
    ks.map(function (k) {
      var f = SUG.forn.find(function (x) { return x.id === +k; }), itens = g[k];
      if (!f) return "<div class='sugEnvG'><b>⚠️ Sem fornecedor escolhido</b> · " + itens.map(function (i) { return esc(i.nome); }).join(", ") + "</div>";
      var l = FORN.ligacao(f, "Pedido Repsol " + loja, FORN.mensagem(loja, itens, null, f.dados_empresa ? FORN.EMPRESA[s.estacao] : null));
      return "<div class='sugEnvG'><div><b>" + esc(f.nome) + "</b> · " + itens.length + (itens.length === 1 ? " artigo" : " artigos") + "<div class='mut f13'>" + itens.map(function (i) { return esc(i.nome); }).join(" · ") + "</div></div>" +
        (l ? "<a class='btn p' href='" + esc(l.url) + "' target='_blank' rel='noopener'>" + l.rotulo + "</a>" : "<span class='mut f13'>Sem " + (f.envio === "whatsapp" ? "número de WhatsApp" : f.envio === "email" ? "email" : "contacto") + ": acrescente em Fornecedores</span>") + "</div>";
    }).join("") + "</div>";
}
function sugItem(id) { var r = null; SUG.L.forEach(function (l) { l.msb_faltas_itens.forEach(function (i) { if (i.id === id) r = i; }); }); return r; }
/* grava o fornecedor do artigo nesta lista e passa a ser o preferido desse artigo (da próxima vez já vem escolhido) */
async function sugGuardarForn(item, forn) {
  var i = sugItem(item); if (!i) return;
  try {
    var r = await sb.from("msb_faltas_itens").update({fornecedor_id: forn}).eq("id", item); if (r.error) throw r.error;
    i.fornecedor_id = forn;
    if (forn && i.poscode) {
      var p = await sb.from("msb_artigo_fornecedor").upsert({estacao: EST, poscode: i.poscode, fornecedor_id: forn, definido_em: new Date().toISOString(), definido_por: EU.id}, {onConflict: "estacao,poscode"});
      if (p.error) throw p.error;
      SUG.pref[i.poscode] = forn;
    }
    SUG.msg = "";
  } catch (e) { SUG.msg = falhou(e); }
  sugDesenhar();
}
/* tabaco para a encomenda por aprovar do módulo de stock (02/12/2026) */
async function sugTabaco(ids) {
  var l = SUG.L.find(function (x) { return x.id === SUG.sel; }) || {};
  var I = ids.map(sugItem).filter(Boolean).map(function (i) { i.quem = l.quem || ""; return i; });
  var o = await tabpJuntar(I, EST);
  if (o.erro) { SUG.msg = o.erro; return sugDesenhar(); }
  var t = tabpResumo(o); if (t) msbAviso("✓ " + t + ".", false);
  carregarSugeridas();
}
function sugQuem() { return (window.EU && (EU.email || (EU.user && EU.user.email))) || "administrador"; }
/* a família toda para o mesmo fornecedor (02/12/2026), um artigo de cada vez e só no fim volta a carregar */
async function sugDecidirVarios(ids, forn) {
  for (var k = 0; k < ids.length; k++) { if (await sugDecidir(ids[k], "encomendar", forn, true) === false) break; }
  carregarSugeridas();
}
async function sugDecidir(item, dec, fornForcado, semRecarregar) {
  var i = sugItem(item), sel = $("[data-forn='" + item + "']"), forn = fornForcado || (sel && sel.value ? +sel.value : null), extra = {};
  if (dec === "encomendar" && SUG.forn && !forn) { SUG.msg = "Escolha o fornecedor de «" + (i ? i.nome : "") + "» antes de o adicionar à lista de compras."; return sugDesenhar(); }
  if (dec === "encomendar" && i && forn && forn !== i.fornecedor_id) await sugGuardarForn(item, forn);   // fica gravado o preferido que estava escolhido
  /* 29/11/2026: «Encomendar» junta o artigo à lista do fornecedor (Compras → Listas por fornecedor); uma vez, mesmo que se carregue duas vezes */
  if (dec === "encomendar" && i && forn && !i.compra_item_id && window.lcfJuntar) {
    try { extra.compra_item_id = await lcfJuntar(EST, forn, i); SUG.juntou = (SUG.forn.find(function (f) { return f.id === forn; }) || {}).nome; }
    catch (e) { if (!/msb_compras|does not exist|42P01|schema cache/i.test(falhou(e) + (e.code || ""))) { SUG.msg = falhou(e); sugDesenhar(); return false; } }   // sem as tabelas: só marca, como antes
  }
  try { var r = await sb.from("msb_faltas_itens").update(Object.assign({decisao: dec, decidido_em: new Date().toISOString(), decidido_por: sugQuem()}, extra)).eq("id", item); if (r.error) throw r.error; if (i) { i.decisao = dec; if (extra.compra_item_id) i.compra_item_id = extra.compra_item_id; } }
  catch (e) { SUG.msg = falhou(e); if (semRecarregar) { sugDesenhar(); return false; } }
  if (!semRecarregar) carregarSugeridas();
  return true;
}
async function sugVista() {
  try { var r = await sb.from("msb_faltas_listas").update({estado: "vista", vista_em: new Date().toISOString(), vista_por: sugQuem()}).eq("id", SUG.sel).eq("estado", "enviada"); if (r.error) throw r.error; }
  catch (e) { SUG.msg = falhou(e); }
  carregarSugeridas();
}

/* ---------- fornecedores (dono, 29/11/2026): página Compras → Lista de fornecedores e janela nas Compras sugeridas ----------
   Nome, o que fornece e contacto; «Ativo» desligado tira-o das listas sem o apagar (fica no histórico dos artigos). Só administrador. */
async function carregarFornecedores() {
  var box = $("#fncCorpo"); if (!box) return;
  if (!ADMIN || window.GESTOR) { box.innerHTML = "<div class='card p14'>Só o administrador gere os fornecedores.</div>"; return; }
  box.innerHTML = "<div class='card p14 mut'>A carregar…</div>";
  try { SUG.L = SUG.L || []; await sugFornecedores(); if (!SUG.forn) throw new Error("A lista de fornecedores ainda não existe na base de dados."); }
  catch (e) { box.innerHTML = "<div class='card msgErr p12'>✖ " + esc(falhou(e)) + "</div>"; return; }
  fornDesenhar(box, null, true);
}
function sugJanelaFornecedores() {
  var d = document.createElement("dialog"); d.className = "avDlg"; d.id = "sugFornDlg";
  document.body.appendChild(d); d.showModal();
  d.onclose = function () { d.remove(); carregarSugeridas(); };
  fornDesenhar(d, null, false);
}
function fornDesenhar(caixa, msg, pagina) {
  var linha = function (f) {
    var env = f.envio || "email";
    return "<div class='fornL' data-f='" + (f.id || "") + "'>" +
      "<label class='fC fN'><span>Nome</span><input class='fNome' maxlength='80' placeholder='Nome do fornecedor' value='" + esc(f.nome || "") + "'></label>" +
      "<label class='fC fP'><span>O que fornece</span><input class='fProd' maxlength='200' placeholder='ex.: café, águas' value='" + esc(f.produtos || "") + "'></label>" +
      "<label class='fC'><span>Enviar pedidos por</span><select class='fEnvio'>" + Object.keys(FORN.ENVIO).map(function (k) { return "<option value='" + k + "'" + (k === env ? " selected" : "") + ">" + FORN.ENVIO[k] + "</option>"; }).join("") + "</select></label>" +
      "<label class='fC'><span>Email" + (f.ligacao ? " · também o das encomendas de tabaco" : "") + "</span><input class='fEmail' type='email' maxlength='200' placeholder='encomendas@fornecedor.pt' value='" + esc(f.email || "") + "'></label>" +
      "<label class='fC'><span>Telemóvel (WhatsApp ou SMS)</span><input class='fWa' inputmode='tel' maxlength='20' placeholder='912 345 678' value='" + esc(f.whatsapp || "") + "'></label>" +
      "<label class='fC'><span>Telefone ou notas</span><input class='fCont' maxlength='200' placeholder='255 000 000 · vendedor…' value='" + esc(f.contacto || "") + "'></label>" +
      "<div class='fA'><label class='fAt'><input type='checkbox' class='fEmp'" + (f.dados_empresa ? " checked" : "") + "> Pôr empresa, estação e NIF na mensagem</label><label class='fAt'><input type='checkbox' class='fAtivo'" + (f.ativo !== false ? " checked" : "") + "> Ativo</label>" +
      "<button class='btn" + (f.id ? "" : " p") + " fGuardar'>" + (f.id ? "Guardar" : "+ Acrescentar") + "</button></div></div>";
  };
  var est = esc((ESTS.find(function (e) { return e.id === EST; }) || {}).short_name || EST);
  var corpo = "<p class='mut nota'>A lista que aparece em Compras → Sugeridas pelos funcionários, onde escolhe o fornecedor de cada artigo. Desligar «Ativo» tira o fornecedor das listas sem o apagar.</p>" +
    (msg ? "<p class='" + (msg.ok ? "ok" : "bad") + "'>" + esc(msg.t) + "</p>" : "") +
    "<div class='pilha'>" + (SUG.forn || []).map(linha).join("") + "</div>" +
    "<h3 class='mt8'>Novo fornecedor</h3>" + linha({ativo: true});
  caixa.innerHTML = pagina ? "<section class='card p14'><h2 class='mb8'>🏢 Fornecedores · " + est + "</h2>" + corpo + "</section>"
    : "<div class='avDlg-cab'><b>🏢 Fornecedores · " + est + "</b><button class='np-x' aria-label='Fechar'>✕</button></div><div class='avDlg-corpo'>" + corpo + "</div>";
  if (!pagina) caixa.querySelector(".np-x").onclick = function () { caixa.close(); };
  caixa.querySelectorAll(".fGuardar").forEach(function (b) {
    b.onclick = async function () {
      var L = b.closest(".fornL"), id = L.dataset.f ? +L.dataset.f : null, nome = L.querySelector(".fNome").value.trim().toUpperCase();
      /* 16/12/2026 (dono: «não consigo adicionar novos fornecedores»): o aviso aparecia lá em cima, fora da vista, e o formulário
         apagava o que se tinha escrito. Agora o aviso fica junto do botão e os campos ficam como estavam. */
      var aviso = function (t) { var m = L.querySelector(".fMsg"); if (!m) { m = document.createElement("p"); m.className = "fMsg bad"; m.setAttribute("role", "alert"); L.querySelector(".fA").before(m); }
        m.textContent = "✖ " + t; m.scrollIntoView({block: "center", behavior: "smooth"}); b.disabled = false; };
      if (nome.length < 2) return aviso("Escreva o nome do fornecedor.");
      var v = {nome: nome, produtos: L.querySelector(".fProd").value.trim() || null, contacto: L.querySelector(".fCont").value.trim() || null, ativo: L.querySelector(".fAtivo").checked,
        envio: L.querySelector(".fEnvio").value, email: L.querySelector(".fEmail").value.trim() || null, whatsapp: L.querySelector(".fWa").value.trim() || null, dados_empresa: L.querySelector(".fEmp").checked};
      // o email não é obrigatório (dono, 16/12/2026: «Não é obrigatório e-mail»); sem email, o pedido não sai por email até se escrever
      if ((v.envio === "whatsapp" || v.envio === "sms") && !FORN.numeroWa(v.whatsapp)) return aviso("Para enviar por " + (v.envio === "sms" ? "SMS" : "WhatsApp") + ", escreva o telemóvel (9 algarismos).");
      b.disabled = true;
      var lig = id && ((SUG.forn || []).find(function (x) { return x.id === id; }) || {}).ligacao;
      if (lig) {   // o email destes vive nas definições das encomendas de tabaco
        var c = {}; c[lig] = v.email;
        var rc = await sb.from("companies").update(c).eq("id", EST);
        if (rc.error) return aviso(falhou(rc.error));
        v.email = null;
      }
      var r = id ? await sb.from("msb_fornecedores").update(v).eq("id", id) : await sb.from("msb_fornecedores").insert(Object.assign({estacao: EST, ordem: 100}, v));
      if (r.error) return aviso(/duplicate|23505/.test(r.error.message + r.error.code) ? "Já existe um fornecedor com esse nome." : /check constraint|23514/.test(r.error.message + r.error.code) ? "Confira o email ou o número de WhatsApp." : falhou(r.error));
      await sugFornecedores();
      fornDesenhar(caixa, {ok: true, t: (id ? "✔ Guardado: " : "✔ Acrescentado: ") + nome}, pagina);
      var ok = caixa.querySelector("p.ok"); if (ok) ok.scrollIntoView({block: "center", behavior: "smooth"});
    };
  });
}
