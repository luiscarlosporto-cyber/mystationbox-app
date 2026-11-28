/* Extintores (28/11/2026, decisões do dono): revisão anual feita por uma empresa externa da Repsol; a etiqueta tem mês e ano.
   Cada extintor tem local e fotografia. Ecrã próprio «Segurança» (vista seg): o administrador regista e atualiza;
   os colaboradores veem a validade e recebem o aviso; qualquer pessoa da estação marca «Revisto».
   Avisos: msb_fs_alertas, N dias antes e quando passa. Regras em fs_regras.js (validadeDoMes, estadoExtintor);
   escrita só por msb_sst_equip_guardar (administrador) e msb_sst_ext_revisto (qualquer pessoa da estação). */
var EXT = {lista: [], urls: {}};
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
function extLigarFotos(box) {
  box.querySelectorAll("[data-extfoto]").forEach(function (im) { im.onclick = function () { window.open(im.dataset.extfoto, "_blank", "noopener"); }; });
}

/* ---------- página Segurança ---------- */
function carregarSeg() {
  var box = $("#segCorpo"); if (!box) return;
  if (ADMIN) { extAdmin(); return; }
  box.innerHTML = ""; extColab(box);
}

/* ---------- colaborador: só a validade ---------- */
async function extColab(box) {
  var s = document.createElement("section"); s.className = "card"; s.style.cssText = "display:grid;gap:10px;padding:18px";
  s.innerHTML = "<h2 style='margin:0'>🧯 Extintores</h2><p class='mut' style='margin:0'>A carregar…</p>"; box.appendChild(s);
  try { await extLer(); } catch (e) { s.querySelector("p").textContent = "❌ " + (e.message || "Erro"); return; }
  if (!EXT.lista.length) { s.innerHTML = "<h2 style='margin:0'>🧯 Extintores</h2><p class='mut' style='margin:0'>Ainda não há extintores registados nesta estação.</p>"; return; }
  var atencao = EXT.lista.filter(function (e) { var x = extEstado(e); return x === "a_vencer" || x === "expirado"; }).length;
  s.innerHTML = "<h2 style='margin:0'>🧯 Extintores</h2><p class='mut' style='margin:0'>Onde estão e até quando são válidos. Depois da revisão pela empresa, carregue em «Revisto».</p>" +
    (atencao ? "<p style='margin:0;background:#FEF3C7;color:#92400E;border-radius:10px;padding:8px 10px'>⚠️ " + atencao + " extintor(es) precisam de revisão.</p>" : "") + "<div id='extMsg' role='status'></div>" +
    extGrupos().map(function (g) {
      return "<div style='display:grid;gap:8px'><div style='font-weight:600'>" + esc(g.local) + "</div>" + g.itens.map(function (e) {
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
  box.innerHTML = "<section class='card' style='display:grid;gap:12px;padding:18px'>" +
    "<h2 style='margin:0'>🧯 Extintores · " + esc(extNomeEst(EST)) + "</h2>" +
    "<p class='mut' style='margin:0'>Revisão anual pela empresa externa. Depois de cada revisão, carregue em «Revisto» e indique o mês e o ano da etiqueta: a validade passa para o mesmo mês do ano seguinte.</p>" +
    (EXT.lista.length ? "<p style='margin:0'>" + EXT.lista.length + " extintores · ✅ " + n.em_dia + " em dia" + (n.a_vencer ? " · ⚠️ " + n.a_vencer + " a terminar" : "") +
        (n.expirado ? " · ❌ " + n.expirado + " fora da validade" : "") + (n.sem_data ? " · ℹ️ " + n.sem_data + " sem data" : "") + "</p>" : "") +
    "<div id='extMsg' role='status'></div><button class='btn p' id='extNovo' style='min-height:46px'>＋ Novo extintor</button></section>" +
    extGrupos().map(function (g) {
      return "<section class='card' style='display:grid;gap:10px;padding:18px'><h3 style='margin:0'>📍 " + esc(g.local) + " · " + g.itens.length + "</h3>" + g.itens.map(function (e) {
        return "<div style='display:flex;gap:12px;align-items:flex-start;border-top:1px solid #E5E7EB;padding-top:10px'>" + extFotoHtml(e, 72) +
          "<div style='display:grid;gap:6px;flex:1;min-width:0'><div style='display:flex;gap:8px;flex-wrap:wrap;align-items:center'><b>Válido até " + FS_REGRAS.mesAno(e.proxima_manutencao) + "</b>" + extEtiqueta(e) + "</div>" +
          "<div class='mut' style='font-size:13px'>" + esc([extDesc(e), "revisto " + FS_REGRAS.mesAno(e.ultima_manutencao) + ((e.detalhes || {}).revisto_por ? " (marcado por " + e.detalhes.revisto_por + ")" : ""),
            "aviso " + e.aviso_dias + " dias antes"].filter(Boolean).join(" · ")) + "</div>" +
          "<div style='display:flex;gap:8px;flex-wrap:wrap'><button class='btn p' data-extrev='" + e.id + "' style='min-height:42px'>✔ Revisto</button>" +
          "<button class='btn' data-extedit='" + e.id + "' style='min-height:42px'>✏️ Alterar</button></div></div></div>";
      }).join("") + "</section>";
    }).join("");
  $("#extNovo").onclick = function () { extFormulario(null); };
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
  box.innerHTML = "<section class='card' style='display:grid;gap:12px;padding:18px'><button class='btn' id='extVoltar' style='justify-self:start;min-height:40px'>← Extintores</button>" +
    "<h2 style='margin:0'>" + (e ? "✏️ Alterar extintor" : "＋ Novo extintor") + " · " + esc(extNomeEst(EST)) + "</h2>" +
    "<label style='display:grid;gap:4px'><b>Local *</b><input id='extLocal' list='extLocais' value='" + esc((e && e.localizacao) || "") + "' placeholder='Escolha ou escreva' style='min-height:44px'>" +
      "<datalist id='extLocais'>" + EXT_LOCAIS.map(function (l) { return "<option value='" + esc(l) + "'>"; }).join("") + "</datalist></label>" +
    "<div style='display:flex;gap:8px;flex-wrap:wrap'>" + EXT_LOCAIS.map(function (l) { return "<button type='button' class='btn' data-extloc='" + esc(l) + "' style='min-height:38px'>" + esc(l) + "</button>"; }).join("") + "</div>" +
    (e ? "" : "<label style='display:grid;gap:4px'><b>Revisto em (mês e ano da etiqueta) *</b><input id='extMes' type='month' max='" + extMesAtual() + "' value='" + extMesAtual() + "' style='min-height:44px'>" +
      "<span class='mut' style='font-size:13px' id='extValTxt'></span></label>") +
    "<label style='display:grid;gap:4px'><b>Avisar quantos dias antes do fim da validade</b><input id='extAviso' type='number' min='0' max='365' value='" + ((e && e.aviso_dias) != null ? e.aviso_dias : 30) + "' style='min-height:44px'></label>" +
    "<details" + (e && (e.serie || d.agente || d.kg) ? " open" : "") + "><summary style='cursor:pointer'>Mais dados (opcional)</summary><div style='display:grid;gap:10px;margin-top:8px'>" +
      "<label style='display:grid;gap:4px'>Número na etiqueta<input id='extSerie' value='" + esc((e && e.serie) || "") + "' style='min-height:44px'></label>" +
      "<label style='display:grid;gap:4px'>Tipo<select id='extAgente' style='min-height:44px'><option value=''>—</option>" + EXT_AGENTES.map(function (a) { return "<option" + (d.agente === a ? " selected" : "") + ">" + esc(a) + "</option>"; }).join("") + "</select></label>" +
      "<label style='display:grid;gap:4px'>Peso (kg)<input id='extKg' inputmode='decimal' value='" + esc(d.kg != null ? String(d.kg).replace(".", ",") : "") + "' style='min-height:44px'></label></div></details>" +
    "<div style='display:grid;gap:6px'><b>Fotografia do sítio</b>" + (e ? extFotoHtml(e, 120) : "") +
      "<label class='btn' style='min-height:46px;display:flex;align-items:center;justify-content:center;cursor:pointer'>📷 " + (e && e.foto ? "Trocar a fotografia" : "Tirar ou escolher fotografia") +
      "<input id='extFoto' type='file' accept='image/*' capture='environment' hidden></label><span class='mut' id='extFotoTxt' style='font-size:13px'></span></div>" +
    "<button class='btn p' id='extGravar' style='min-height:50px'>Gravar</button>" +
    (e ? "<button class='btn' id='extRetirar' style='min-height:44px;color:#B42318'>Retirar este extintor (deixou de existir)</button>" : "") +
    "<div id='extMsgF' role='status'></div></section>";
  $("#extVoltar").onclick = extAdmin;
  box.querySelectorAll("[data-extloc]").forEach(function (b) { b.onclick = function () { $("#extLocal").value = b.dataset.extloc; }; });
  var mesI = $("#extMes"), valT = function () { if (mesI && /^\d{4}-\d{2}$/.test(mesI.value)) $("#extValTxt").textContent = "Válido até " + FS_REGRAS.mesAno(FS_REGRAS.validadeDoMes(mesI.value)); };
  if (mesI) { mesI.oninput = valT; valT(); }
  $("#extFoto").onchange = function () { var f = this.files && this.files[0]; $("#extFotoTxt").textContent = f ? "✔ " + f.name : ""; };
  $("#extGravar").onclick = function () { extGravar(e, this); };
  if (e) $("#extRetirar").onclick = async function () {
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
