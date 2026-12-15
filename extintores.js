/* Extintores (28/11/2026, decisões do dono): revisão anual feita por uma empresa externa da Repsol; a etiqueta tem mês e ano.
   Cada extintor tem local e fotografia. Ecrã próprio «Segurança» (vista seg): o administrador regista e atualiza;
   os colaboradores veem a validade e recebem o aviso; qualquer pessoa da estação marca «Revisto».
   Avisos: msb_fs_alertas, N dias antes e quando passa. Regras em fs_regras.js (validadeDoMes, estadoExtintor);
   escrita só por msb_sst_equip_guardar (administrador) e msb_sst_ext_revisto (qualquer pessoa da estação). */
var EXT = {lista: [], urls: {}, resp: null};   // resp (14/12/2026): linha de msb_sst_ext_resp de quem regista os extintores desta estação
var EXT_LOCAIS = ["Ilha 1-2", "Ilha 3/4", "Armazém", "Quadro elétrico", "Loja", "Lavagem"];
var EXT_AGENTES = ["Pó ABC", "CO₂", "Água", "Espuma"];
var EXT_COR = {em_dia: ["#DCFCE7", "#166534"], a_vencer: ["#FEF3C7", "#92400E"], expirado: ["#FEE2E2", "#991B1B"], sem_data: ["#F1F5F9", "#475569"]};

function extHoje() { return typeof colHoje === "function" ? colHoje(0) : new Date().toISOString().slice(0, 10); }
function extEstado(e) { return FS_REGRAS.estadoExtintor(e, extHoje()); }
function extEtiqueta(e) {
  var s = extEstado(e), c = EXT_COR[s];
  return "<span style='background:" + c[0] + ";color:" + c[1] + ";border-radius:999px;padding:3px 10px;font-size:13px;white-space:nowrap'>" + FS_REGRAS.ESTADOS_EXTINTOR[s] + "</span>";
}
function extNomeEst(e) { return (window.AVARIAS && AVARIAS.ESTACAO_NOME[e]) || e; }

async function extLer() {
  var r = await sb.from("msb_sst_equipamentos").select("*").eq("estacao", EST).eq("tipo", "extintor").eq("ativo", true).order("localizacao").order("id");
  if (r.error) throw r.error;
  EXT.lista = r.data || [];
  var porFazer = EXT.lista.filter(function (e) { return e.foto && !EXT.urls[e.foto]; }).map(function (e) { return e.foto; });
  if (porFazer.length) {
    var u = await sb.storage.from("msb-formacao").createSignedUrls(porFazer, 3600);
    ((u && u.data) || []).forEach(function (x) { if (x.signedUrl) EXT.urls[x.path] = x.signedUrl; });
  }
  return EXT.lista;
}
/* agrupados pelo local, pela ordem da lista de locais */
function extGrupos() {
  var g = {}, ordem = [];
  EXT.lista.forEach(function (e) { var l = e.localizacao || "Sem local"; if (!g[l]) { g[l] = []; ordem.push(l); } g[l].push(e); });
  ordem.sort(function (a, b) { var i = EXT_LOCAIS.indexOf(a), j = EXT_LOCAIS.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b); });
  return ordem.map(function (l) { return {local: l, itens: g[l]}; });
}
function extFotoHtml(e, tam) {
  var u = e.foto && EXT.urls[e.foto];
  return u ? "<img src='" + esc(u) + "' alt='Fotografia do extintor em " + esc(e.localizacao || "") + "' data-extfoto='" + esc(u) + "' style='width:" + tam + "px;height:" + tam + "px;object-fit:cover;border-radius:12px;cursor:zoom-in;flex:none'>"
    : "<div aria-hidden='true' style='width:" + tam + "px;height:" + tam + "px;border-radius:12px;background:#F1F5F9;display:flex;align-items:center;justify-content:center;font-size:" + Math.round(tam / 2.4) + "px;flex:none'>🧯</div>";
}
function extDesc(e) {
  var d = e.detalhes || {};
  return [e.serie ? "N.º " + e.serie : "", d.agente || "", d.kg ? String(d.kg).replace(".", ",") + " kg" : ""].filter(Boolean).join(" · ");
}
/* registo das alterações à vista (15/12/2026, dono: «fica é um registo da alteração»); o antes e o depois de cada campo ficam em msb_eventos */
function extQuemAlterou(e) {
  var d = e.detalhes || {}, t = [];
  if (d.criado_por) t.push("registado por " + d.criado_por + (d.criado_em ? " a " + dmy(String(d.criado_em).slice(0, 10)) + " " + String(d.criado_em).slice(11, 16) : ""));
  if (d.alterado_por) t.push("✏️ alterado por " + d.alterado_por + (d.alterado_em ? " a " + dmy(String(d.alterado_em).slice(0, 10)) + " " + String(d.alterado_em).slice(11, 16) : ""));
  return t.length ? "<div class='mut f13'>" + esc(t.join(" · ")) + "</div>" : "";
}
function extLigarFotos(box) {
  box.querySelectorAll("[data-extfoto]").forEach(function (im) { im.onclick = function () { window.open(im.dataset.extfoto, "_blank", "noopener"); }; });
}

/* ---------- página Segurança ---------- */
async function carregarSeg() {
  var box = $("#segCorpo"); if (!box) return;
  EXT.resp = null;
  if (ADMIN) { extAdmin(); return; }
  /* quem regista os extintores (14/12/2026, pedido do dono: Carlos Magalhães, nas duas estações): vê o ecrã do administrador, sem «Retirar» */
  var est = EST, r = await sb.rpc("msb_sst_ext_eu_resp", {p_estacao: est});
  if (est !== EST) return;
  if (!r.error && r.data) {
    var q = await sb.from("msb_sst_ext_resp").select("*").eq("estacao", est).limit(1);
    EXT.resp = (q.data && q.data[0]) || {estacao: est}; extAdmin(); return;
  }
  box.innerHTML = ""; extColab(box);
}

/* ---------- colaborador: só a validade ---------- */
async function extColab(box) {
  var s = document.createElement("section"); s.className = "card"; s.style.cssText = "display:grid;gap:10px;padding:18px";
  s.innerHTML = "<h2 class='m0'>🧯 Extintores</h2><p class='mut m0'>A carregar…</p>"; box.appendChild(s);
  try { await extLer(); } catch (e) { s.querySelector("p").textContent = "❌ " + (e.message || "Erro"); return; }
  if (!EXT.lista.length) { s.innerHTML = "<h2 class='m0'>🧯 Extintores</h2><p class='mut m0'>Ainda não há extintores registados nesta estação.</p>"; return; }
  var atencao = EXT.lista.filter(function (e) { var x = extEstado(e); return x === "a_vencer" || x === "expirado"; }).length;
  s.innerHTML = "<h2 class='m0'>🧯 Extintores</h2><p class='mut m0'>Onde estão e até quando são válidos. Depois da revisão pela empresa, carregue em «Revisto».</p>" +
    (atencao ? "<p style='margin:0;background:#FEF3C7;color:#92400E;border-radius:10px;padding:8px 10px'>⚠️ " + atencao + " extintor(es) precisam de revisão.</p>" : "") + "<div id='extMsg' role='status'></div>" +
    extGrupos().map(function (g) {
      return "<div class='pilha8'><div style='font-weight:600'>" + esc(g.local) + "</div>" + g.itens.map(function (e) {
        return "<div style='display:flex;gap:12px;align-items:center'>" + extFotoHtml(e, 64) + "<div style='display:grid;gap:4px'>" +
          "<div>Válido até <b>" + FS_REGRAS.mesAno(e.proxima_manutencao) + "</b></div><div style='display:flex;gap:8px;flex-wrap:wrap;align-items:center'>" + extEtiqueta(e) +
          (extEstado(e) === "em_dia" ? "" : "<button class='btn p' data-extrev='" + e.id + "' style='min-height:40px'>✔ Revisto</button>") + "</div></div></div>";
      }).join("") + "</div>";
    }).join("");
  s.querySelectorAll("[data-extrev]").forEach(function (b) { b.onclick = function () { extRevisto(+b.dataset.extrev, function () { var p = s.parentNode; s.remove(); extColab(p); }); }; });
  extLigarFotos(s);
}

async function extAdmin() {
  var box = $("#segCorpo"); box.innerHTML = "<section class='card'>A carregar…</section>";
  try { await extLer(); } catch (e) { box.innerHTML = "<section class='card'>❌ " + esc(e.message || "Erro") + "</section>"; return; }
  var n = {em_dia: 0, a_vencer: 0, expirado: 0, sem_data: 0};
  EXT.lista.forEach(function (e) { n[extEstado(e)]++; });
  box.innerHTML = "<section class='card cx18l'>" +
    "<h2 class='m0'>🧯 Extintores · " + esc(extNomeEst(EST)) + "</h2>" +
    "<p class='mut m0'>Revisão anual pela empresa externa. Depois de cada revisão, carregue em «Revisto» e indique o mês e o ano da etiqueta: a validade passa para o mesmo mês do ano seguinte.</p>" +
    (EXT.lista.length ? "<p class='m0'>" + EXT.lista.length + " extintores · ✅ " + n.em_dia + " em dia" + (n.a_vencer ? " · ⚠️ " + n.a_vencer + " a terminar" : "") +
        (n.expirado ? " · ❌ " + n.expirado + " fora da validade" : "") + (n.sem_data ? " · ℹ️ " + n.sem_data + " sem data" : "") + "</p>" : "") +
    "<div id='extMsg' role='status'></div><button class='btn p g' id='extNovo'>＋ Novo extintor</button></section>" + extRespCartao() +
    extGrupos().map(function (g) {
      return "<section class='card cx18'><h3 class='m0'>📍 " + esc(g.local) + " · " + g.itens.length + "</h3>" + g.itens.map(function (e) {
        return "<div style='display:flex;gap:12px;align-items:flex-start;border-top:1px solid #E5E7EB;padding-top:10px'>" + extFotoHtml(e, 72) +
          "<div style='display:grid;gap:6px;flex:1;min-width:0'><div style='display:flex;gap:8px;flex-wrap:wrap;align-items:center'><b>Válido até " + FS_REGRAS.mesAno(e.proxima_manutencao) + "</b>" + extEtiqueta(e) + "</div>" +
          "<div class='mut f13'>" + esc([extDesc(e), "revisto " + FS_REGRAS.mesAno(e.ultima_manutencao) + ((e.detalhes || {}).revisto_por ? " (marcado por " + e.detalhes.revisto_por + ")" : ""),
            "aviso " + e.aviso_dias + " dias antes"].filter(Boolean).join(" · ")) + "</div>" + extQuemAlterou(e) +
          "<div style='display:flex;gap:8px;flex-wrap:wrap'><button class='btn p' data-extrev='" + e.id + "' style='min-height:42px'>✔ Revisto</button>" +
          "<button class='btn' data-extedit='" + e.id + "' style='min-height:42px'>✏️ Alterar</button></div></div></div>";
      }).join("") + "</section>";
    }).join("");
  $("#extNovo").onclick = function () { extFormulario(null); };
  extRespLigar(box);
  box.querySelectorAll("[data-extrev]").forEach(function (b) { b.onclick = function () { extRevisto(+b.dataset.extrev); }; });
  box.querySelectorAll("[data-extedit]").forEach(function (b) { b.onclick = function () { extFormulario(+b.dataset.extedit); }; });
  extLigarFotos(box);
}

function extMesAtual() { return extHoje().slice(0, 7); }
async function extRevisto(id, depois) {
  var e = EXT.lista.find(function (x) { return x.id === id; }); if (!e) return;
  var m = await msbPergunta((e.localizacao || "Extintor") + "\nMês e ano da revisão na etiqueta nova (por exemplo " + extMesAtual().slice(5) + "/" + extMesAtual().slice(0, 4) + "):", extMesAtual().slice(5) + "/" + extMesAtual().slice(0, 4), "Guardar");
  if (!m) return;
  var x = /^\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})\s*$/.exec(m);
  if (!x || +x[1] < 1 || +x[1] > 12) { msbErro("Escreva o mês e o ano assim: 11/2026"); return; }
  var mes = x[2] + "-" + (x[1].length < 2 ? "0" : "") + x[1];
  if (mes > extMesAtual()) { msbErro("O mês da revisão não pode ser no futuro."); return; }
  try {
    await fsRpc("msb_sst_ext_revisto", {p_id: id, p_mes: FS_REGRAS.revisaoDoMes(mes)});
    await (depois || extAdmin)(); fsMsg("#extMsg", "✔ Revisto. Válido até " + FS_REGRAS.mesAno(FS_REGRAS.validadeDoMes(mes)) + ".");
  } catch (err) { msbErro("❌ " + err.message); }
}

function extFormulario(id) {
  var e = id ? EXT.lista.find(function (x) { return x.id === id; }) : null, d = (e && e.detalhes) || {}, box = $("#segCorpo");
  box.innerHTML = "<section class='card cx18l'><button class='btn' id='extVoltar' style='justify-self:start;min-height:40px'>← Extintores</button>" +
    "<h2 class='m0'>" + (e ? "✏️ Alterar extintor" : "＋ Novo extintor") + " · " + esc(extNomeEst(EST)) + "</h2>" +
    "<label style='display:grid;gap:4px'><b>Local *</b><input id='extLocal' list='extLocais' value='" + esc((e && e.localizacao) || "") + "' placeholder='Escolha ou escreva' style='min-height:44px'>" +
      "<datalist id='extLocais'>" + EXT_LOCAIS.map(function (l) { return "<option value='" + esc(l) + "'>"; }).join("") + "</datalist></label>" +
    "<div style='display:flex;gap:8px;flex-wrap:wrap'>" + EXT_LOCAIS.map(function (l) { return "<button type='button' class='btn' data-extloc='" + esc(l) + "' style='min-height:38px'>" + esc(l) + "</button>"; }).join("") + "</div>" +
    (e ? "" : "<label style='display:grid;gap:4px'><b>Revisto em (mês e ano da etiqueta) *</b><input id='extMes' type='month' max='" + extMesAtual() + "' value='" + extMesAtual() + "' style='min-height:44px'>" +
      "<span class='mut f13' id='extValTxt'></span></label>") +
    "<label style='display:grid;gap:4px'><b>Avisar quantos dias antes do fim da validade</b><input id='extAviso' type='number' min='0' max='365' value='" + ((e && e.aviso_dias) != null ? e.aviso_dias : 30) + "' style='min-height:44px'></label>" +
    "<details" + (e && (e.serie || d.agente || d.kg) ? " open" : "") + "><summary style='cursor:pointer'>Mais dados (opcional)</summary><div style='display:grid;gap:10px;margin-top:8px'>" +
      "<label style='display:grid;gap:4px'>Número na etiqueta<input id='extSerie' value='" + esc((e && e.serie) || "") + "' style='min-height:44px'></label>" +
      "<label style='display:grid;gap:4px'>Tipo<select id='extAgente' style='min-height:44px'><option value=''>—</option>" + EXT_AGENTES.map(function (a) { return "<option" + (d.agente === a ? " selected" : "") + ">" + esc(a) + "</option>"; }).join("") + "</select></label>" +
      "<label style='display:grid;gap:4px'>Peso (kg)<input id='extKg' inputmode='decimal' value='" + esc(d.kg != null ? String(d.kg).replace(".", ",") : "") + "' style='min-height:44px'></label></div></details>" +
    "<div class='pilha6'><b>Fotografia do sítio</b>" + (e ? extFotoHtml(e, 120) : "") +
      "<label class='btn' style='min-height:46px;display:flex;align-items:center;justify-content:center;cursor:pointer'>📷 " + (e && e.foto ? "Trocar a fotografia" : "Tirar ou escolher fotografia") +
      "<input id='extFoto' type='file' accept='image/*' capture='environment' hidden></label><span class='mut f13' id='extFotoTxt'></span></div>" +
    "<button class='btn p g' id='extGravar'>Gravar</button>" +
    (e && ADMIN ? "<button class='btn' id='extRetirar' style='min-height:44px;color:#B42318'>Retirar este extintor (deixou de existir)</button>" : "") +
    "<div id='extMsgF' role='status'></div></section>";
  $("#extVoltar").onclick = extAdmin;
  box.querySelectorAll("[data-extloc]").forEach(function (b) { b.onclick = function () { $("#extLocal").value = b.dataset.extloc; }; });
  var mesI = $("#extMes"), valT = function () { if (mesI && /^\d{4}-\d{2}$/.test(mesI.value)) $("#extValTxt").textContent = "Válido até " + FS_REGRAS.mesAno(FS_REGRAS.validadeDoMes(mesI.value)); };
  if (mesI) { mesI.oninput = valT; valT(); }
  $("#extFoto").onchange = function () { var f = this.files && this.files[0]; $("#extFotoTxt").textContent = f ? "✔ " + f.name : ""; };
  $("#extGravar").onclick = function () { extGravar(e, this); };
  if (e && ADMIN) $("#extRetirar").onclick = async function () {
    if (!(await msbConfirma("Retirar este extintor de " + (e.localizacao || "") + "? Deixa de aparecer e de dar avisos; o registo fica guardado.", "Retirar"))) return;
    try { await fsRpc("msb_sst_equip_guardar", {p: {id: e.id, ativo: false}}); await extAdmin(); fsMsg("#extMsg", "✔ Retirado."); } catch (err) { fsMsg("#extMsgF", "❌ " + err.message, true); }
  };
}

async function extGravar(e, b) {
  var local = $("#extLocal").value.trim(), aviso = parseInt($("#extAviso").value, 10), kgT = $("#extKg").value.trim().replace(",", "."), mes = $("#extMes") ? $("#extMes").value : null;
  if (!local) { fsMsg("#extMsgF", "❌ Indique o local.", true); return; }
  if (!(aviso >= 0 && aviso <= 365)) { fsMsg("#extMsgF", "❌ Os dias de aviso vão de 0 a 365.", true); return; }
  if (kgT && !(Number(kgT) > 0)) { fsMsg("#extMsgF", "❌ O peso tem de ser um número, por exemplo 6 ou 2,5.", true); return; }
  if (!e && !/^\d{4}-\d{2}$/.test(mes || "")) { fsMsg("#extMsgF", "❌ Indique o mês e o ano da revisão.", true); return; }
  if (!e && mes > extMesAtual()) { fsMsg("#extMsgF", "❌ O mês da revisão não pode ser no futuro.", true); return; }
  var det = Object.assign({}, (e && e.detalhes) || {}), ag = $("#extAgente").value;
  if (ag) det.agente = ag; else delete det.agente;
  if (kgT) det.kg = Number(kgT); else delete det.kg;
  var p = {estacao: EST, tipo: "extintor", nome: "Extintor", localizacao: local, serie: $("#extSerie").value.trim(), detalhes: det, aviso_dias: aviso};
  if (e) p.id = e.id; else { p.ultima_manutencao = FS_REGRAS.revisaoDoMes(mes); p.proxima_manutencao = FS_REGRAS.validadeDoMes(mes); }
  b.disabled = true; fsMsg("#extMsgF", "A gravar…");
  try {
    var r = await fsRpc("msb_sst_equip_guardar", {p: p}), f = $("#extFoto").files && $("#extFoto").files[0];
    if (f) {
      fsMsg("#extMsgF", "A enviar a fotografia…");
      var blob = typeof avReduzir === "function" ? await avReduzir(f) : f, cam = EST + "/sst/extintores/" + r.id + "_" + Date.now() + ".jpg";
      var up = await sb.storage.from("msb-formacao").upload(cam, blob, {contentType: "image/jpeg"});
      if (up.error) throw new Error("Gravado, mas a fotografia não foi: " + up.error.message);
      await fsRpc("msb_sst_equip_guardar", {p: {id: r.id, foto: cam}});
    }
    await extAdmin(); fsMsg("#extMsg", "✔ Gravado.");
  } catch (err) { b.disabled = false; fsMsg("#extMsgF", "❌ " + err.message, true); }
}

/* ---------- quem regista os extintores (14/12/2026) ----------
   Pedido do dono: o Carlos Magalhães regista os extintores das duas estações. Ao picar a entrada numa estação por terminar
   recebe uma notificação e um ecrã (msb_sst_ext_pedido); «Terminei» fecha o pedido nessa estação e avisa o administrador
   (msb_sst_ext_terminar). A permissão fica depois de terminar (decisão do dono). O administrador pode voltar a pedir. */
function extRespCartao() {
  if (ADMIN) return "<section class='card cx18' id='extQuem'><h3 class='m0'>👤 Quem regista os extintores</h3><p class='mut m0'>A carregar…</p></section>";
  var r = EXT.resp; if (!r) return "";
  if (r.terminado_em) return "<section class='card cx18'><p class='m0'>✅ Registo terminado a " + esc(dmy(String(r.terminado_em).slice(0, 10))) +
    ". Se aparecer um extintor novo, pode juntá-lo aqui.</p></section>";
  return "<section class='card cx18'><h3 class='m0'>🧯 Quando tiver registado todos</h3><p class='mut m0'>Confirme que registou todos os extintores desta estação. O aviso deixa de aparecer e o Luís recebe uma notificação.</p>" +
    "<div id='extMsgT' role='status'></div><button class='btn g' id='extTerminei'>✔ Terminei: estão todos registados</button></section>";
}
async function extRespLigar(box) {
  var t = $("#extTerminei");
  if (t) t.onclick = async function () {
    if (!EXT.lista.length) { fsMsg("#extMsgT", "❌ Ainda não registou nenhum extintor nesta estação.", true); return; }
    if (!(await msbConfirma("Registou todos os extintores de " + extNomeEst(EST) + "? Estão " + EXT.lista.length + " na lista.", "Sim, terminei"))) return;
    t.disabled = true;
    try { var r = await fsRpc("msb_sst_ext_terminar", {p_estacao: EST}); EXT.resp.terminado_em = new Date().toISOString(); await extAdmin(); fsMsg("#extMsg", "✔ Obrigado! " + r.n + " extintores registados. O Luís foi avisado."); }
    catch (err) { t.disabled = false; fsMsg("#extMsgT", "❌ " + err.message, true); }
  };
  var q = $("#extQuem"); if (!q) return;
  var est = EST;
  try {
    var a = await Promise.all([sb.from("msb_sst_ext_resp").select("*").eq("estacao", est).order("id"),
      sb.from("msb_colab_lojas").select("colaborador_id").eq("estacao", est)]);
    a.forEach(function (x) { if (x.error) throw x.error; });
    var R = a[0].data || [], ids = R.map(function (x) { return x.colaborador_id; }).concat((a[1].data || []).map(function (x) { return x.colaborador_id; }));
    var c = ids.length ? await sb.from("msb_colaboradores").select("id,nome,ativo").in("id", ids) : {data: []};
    if (c.error) throw c.error;
    if (est !== EST || !document.body.contains(q)) return;
    var nome = {}; (c.data || []).forEach(function (x) { nome[x.id] = x; });
    var ativos = R.filter(function (x) { return x.ativo; }), ja = R.map(function (x) { return x.colaborador_id; });
    var outros = (c.data || []).filter(function (x) { return x.ativo && ja.indexOf(x.id) < 0; }).sort(function (x, y) { return x.nome.localeCompare(y.nome); });
    var desl = R.filter(function (x) { return !x.ativo; });
    q.innerHTML = "<h3 class='m0'>👤 Quem regista os extintores · " + esc(extNomeEst(est)) + "</h3>" +
      "<p class='mut m0'>Pode juntar e corrigir extintores desta estação (retirar só o administrador). Enquanto não terminar, recebe um aviso ao picar a entrada aqui.</p>" +
      (ativos.length ? ativos.map(function (x) {
        var n = (nome[x.colaborador_id] || {}).nome || "Colaborador";
        return "<div style='display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;border-top:1px solid #E5E7EB;padding-top:8px'><div><b>" + esc(n) + "</b> · " +
          (x.terminado_em ? "✅ terminou a " + esc(dmy(String(x.terminado_em).slice(0, 10))) + " (" + x.terminado_n + ")" : "⏳ por fazer, aviso ao picar a entrada ligado") + "</div><div style='display:flex;gap:6px;flex-wrap:wrap'>" +
          (x.terminado_em ? "<button class='btn' data-extq='voltar' data-c='" + x.colaborador_id + "'>Voltar a pedir</button>" : "") +
          "<button class='lk risco' data-extq='desligar' data-c='" + x.colaborador_id + "'>Tirar a permissão</button></div></div>";
      }).join("") : "<p class='m0'>Ninguém. Só o administrador regista.</p>") +
      ((outros.length || desl.length) ? "<div style='display:flex;gap:8px;flex-wrap:wrap'><select id='extQSel' style='min-height:44px;flex:1'><option value=''>Escolher colaborador…</option>" +
        outros.concat(desl.map(function (x) { return nome[x.colaborador_id]; }).filter(Boolean)).map(function (x) { return "<option value='" + x.id + "'>" + esc(x.nome) + "</option>"; }).join("") +
        "</select><button class='btn' id='extQJuntar'>＋ Juntar</button></div>" : "") + "<div id='extMsgQ' role='status'></div>";
    var acao = async function (c, a) {
      try { await fsRpc("msb_sst_ext_resp_admin", {p_estacao: est, p_colab: c, p_acao: a}); await extAdmin(); fsMsg("#extMsg", a === "voltar" ? "✔ Pedido de novo: recebe o aviso na próxima entrada." : "✔ Gravado."); }
      catch (err) { fsMsg("#extMsgQ", "❌ " + err.message, true); }
    };
    q.querySelectorAll("[data-extq]").forEach(function (b) { b.onclick = function () { acao(+b.dataset.c, b.dataset.extq); }; });
    var j = $("#extQJuntar"); if (j) j.onclick = function () { var v = +$("#extQSel").value; if (v) acao(v, "ligar"); };
  } catch (err) { q.innerHTML = "<p class='m0'>❌ " + esc(err.message || "Erro") + "</p>"; }
}

/* ao picar a entrada (app/ponto.js): ecrã para quem regista, depois do ISP e dos comunicados */
var EXTV = {aberto: false};
async function extVerificar(est) {
  if (EXTV.aberto || ADMIN || !window.sb || !est) return;
  var r = await sb.rpc("msb_sst_ext_pedido", {p_estacao: est});   // manda também a notificação (uma por dia)
  if (r.error || !r.data || !r.data.agora) return;
  await new Promise(function (ok) { setTimeout(ok, 2500); });
  for (var i = 0; i < 600 && ((window.ISP && ISP.aberto) || (window.RC && RC.aberto)); i++) await new Promise(function (ok) { setTimeout(ok, 1500); });
  if (EXTV.aberto) return;
  EXTV.aberto = true;
  var n = r.data.n || 0, nomeEst = extNomeEst(est);
  var ov = document.createElement("div"); ov.id = "extOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Registar os extintores");
  ov.style.cssText = "position:fixed;inset:0;z-index:90;background:rgba(15,17,21,.55);display:flex;align-items:center;justify-content:center;padding:16px";
  ov.innerHTML = "<section class='card' style='max-width:460px;width:100%;display:grid;gap:12px;padding:20px'>" +
    "<h2 class='m0'>🧯 Registar os extintores de " + esc(nomeEst) + "</h2>" +
    "<p class='mut m0'>O Luís pediu-lhe que registe todos os extintores desta estação." + (n ? " Já há " + n + " na lista." : "") + "</p>" +
    "<ol style='margin:0;padding-left:20px;display:grid;gap:4px'><li>Vá a cada extintor (ilhas, loja, armazém, quadro elétrico, lavagem).</li>" +
    "<li>Tire uma fotografia e veja o mês e o ano na etiqueta da revisão.</li><li>No fim, carregue em «Terminei».</li></ol>" +
    "<button class='btn p g' id='extOvIr'>Começar agora</button><button class='btn' id='extOvDepois' style='min-height:44px'>Mais tarde (volta a avisar na próxima entrada)</button></section>";
  document.body.appendChild(ov);
  var fechar = function () { ov.remove(); EXTV.aberto = false; };
  ov.querySelector("#extOvDepois").onclick = fechar;
  ov.querySelector("#extOvIr").onclick = async function () {
    fechar();
    if (typeof notifIrEst === "function") await notifIrEst(est);
    if (window.ir) ir("seg");
  };
}
window.extVerificar = extVerificar;
