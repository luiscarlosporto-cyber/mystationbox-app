/* mystationbox · Formação da equipa (página «fse», Equipa → Formação → Quadro da equipa; só administrador; 15/12/2026).
 * Uma linha por colaborador da estação do topo e uma coluna por curso (os módulos de um percurso numa só coluna).
 * Dados de msb_fs_quadro; estado de cada casa em FSAUTO.celula (app/fs_auto_regras.js). Tocar numa casa: pormenor,
 * certificado, atribuir (prazo pelo tamanho do curso) e «Dar mais 1 tentativa». Escrita só pelas funções msb_curso_*. */
"use strict";
var FSE = {q: null, cf: null, filtro: "todos"};

async function carregarFse() {
  var box = $("#fseCorpo"); if (!box) return;
  box.innerHTML = "<section class='card'>A carregar…</section>";
  try {
    var r = await Promise.all([fsRpc("msb_fs_quadro", {p_estacao: EST}), sb.from("msb_fs_auto").select("*").eq("estacao", EST).maybeSingle()]);
    FSE.q = r[0]; FSE.cf = (r[1] && r[1].data) || {prazo_curto: 7, prazo_medio: 14, prazo_longo: 21};
  } catch (e) { box.innerHTML = "<section class='card'>❌ " + esc(e.message || "Não foi possível ler a formação.") + "</section>"; return; }
  fseDesenhar();
}
function fseDesenhar() {
  var box = $("#fseCorpo"), Q = FSE.q, cols = FSAUTO.colunas(Q), R = FSAUTO.resumo(Q);
  var nomeEst = (window.AVARIAS && AVARIAS.ESTACAO_NOME[EST]) || EST;
  var filtros = [["todos", "Todos"], ["falta", "Só o que falta"], ["fora", "Fora do prazo"], ["termina", "A terminar"], ["cert", "📄 Certificados"]];
  var mostra = function (st) {
    if (FSE.filtro === "falta") return st.estado !== "ok"; if (FSE.filtro === "fora") return st.estado === "fora" || st.estado === "bloq";
    if (FSE.filtro === "termina") return st.estado === "termina"; if (FSE.filtro === "cert") return !!(st.registo && st.registo.codigo); return true;
  };
  var kpi = function (n, t, cl) { return "<div class='fse-kpi " + (cl || "") + "'><b>" + n + "</b><span>" + t + "</span></div>"; };
  var linhas = Q.colaboradores.map(function (c) {
    var casas = cols.map(function (it, j) {
      var st = FSAUTO.celula(Q, c.id, it);
      if (!mostra(st)) return "<td></td>";
      return "<td><button class='fse-c fse-" + st.estado + "' data-col='" + c.id + "' data-it='" + j + "'><b>" + esc(st.t1) + "</b>" + (st.t2 ? "<span>" + esc(st.t2) + "</span>" : "") + "</button></td>";
    }).join("");
    var meta = c.meta != null ? +c.meta : +Q.meta, pct = meta ? Math.min(100, Math.round(c.horas * 100 / meta)) : 0;
    return "<tr><th scope='row' class='fse-nome'>" + esc(c.nome) + (c.conta ? "" : "<span class='fse-sem'>sem conta na app</span>") + "</th>" + casas +
      "<td class='fse-h'><b>" + esc(FS_REGRAS.horasTxt(c.horas)) + "</b><span>de " + esc(FS_REGRAS.horasTxt(meta)) + "</span><i class='fse-bar'><i style='width:" + pct + "%'></i></i></td></tr>";
  }).join("");
  box.innerHTML = "<section class='card cx18'><h2 class='m0'>Formação da equipa · " + esc(nomeEst) + "</h2>" +
      "<p class='mut m0'>Toque numa casa para ver o pormenor, tirar o certificado ou atribuir o curso. Cada curso conta o seu tamanho; um percurso ocupa uma coluna.</p>" +
      "<div class='fse-kpis'>" + kpi(R.emDia == null ? "—" : R.emDia + " %", "do que foi atribuído está em dia", "fse-k-ok") + kpi(R.fora + R.bloq, "fora do prazo ou bloqueados", "fse-k-mau") +
        kpi(R.termina, "a terminar a validade (60 dias)", "fse-k-at") + kpi(R.curso, "em curso") + kpi(esc(FS_REGRAS.horasTxt(R.horasMedia)), "média por pessoa em " + Q.ano + " (meta " + esc(FS_REGRAS.horasTxt(Q.meta)) + ")") + "</div></section>" +
    "<section class='card cx18'><div class='fse-filtros' role='group' aria-label='Filtrar'>" + filtros.map(function (f) {
        return "<button class='fse-chip" + (FSE.filtro === f[0] ? " on" : "") + "' data-f='" + f[0] + "' aria-pressed='" + (FSE.filtro === f[0]) + "'>" + f[1] + "</button>"; }).join("") + "</div>" +
      (Q.colaboradores.length && cols.length ? "<div class='fse-rolo'><table class='fse-t'><thead><tr><th scope='col'>Colaborador</th>" +
        cols.map(function (it) { return "<th scope='col'>" + esc(it.titulo) + "<span>" + (it.percurso ? "percurso · " + it.modulos + " módulos · " : "") + esc(FSAUTO.minTxt(it.min)) + "</span></th>"; }).join("") +
        "<th scope='col'>Horas " + Q.ano + "</th></tr></thead><tbody>" + linhas + "</tbody></table></div>" : "<p class='mut m0'>Ainda não há cursos publicados ou colaboradores nesta estação.</p>") +
      "<div class='fse-leg'><span><i class='fse-ok'></i>✅ Feito e válido</span><span><i class='fse-curso'></i>⏳ Em curso, dentro do prazo</span><span><i class='fse-termina'></i>⚠️ Validade a terminar</span>" +
        "<span><i class='fse-fora'></i>❌ Fora do prazo ou expirado</span><span><i class='fse-bloq'></i>🔒 Bloqueado</span><span><i class='fse-nao'></i>— Não atribuído</span></div></section>";
  box.querySelectorAll("[data-f]").forEach(function (b) { b.onclick = function () { FSE.filtro = b.dataset.f; fseDesenhar(); }; });
  box.querySelectorAll("[data-col]").forEach(function (b) { b.onclick = function () { fseCasa(+b.dataset.col, cols[+b.dataset.it]); }; });
}
function fseCasa(colab, it) {
  var Q = FSE.q, st = FSAUTO.celula(Q, colab, it), c = Q.colaboradores.find(function (x) { return x.id === colab; }), a = st.atrib, reg = st.registo;
  var ORIG = {manual: "à mão", acolhimento: "acolhimento", renovacao: "renovação", nova_versao: "versão nova", obrigatorio: "obrigatório para todos", plano: "plano do ano", entrada: "entrada na equipa"};
  var info = [];
  if (a) {
    info.push("Atribuído a " + FSAUTO.dPT(a.atribuido_em) + " (" + (ORIG[a.origem] || a.origem) + ")" + (a.prazo ? " · prazo " + FSAUTO.dPT(a.prazo) : ""));
    if (a.iniciado_em) info.push("Começou a " + FSAUTO.dPT(a.iniciado_em) + " · " + a.tentativas + " tentativa(s) · " + Math.round((a.segundos || 0) / 60) + " min na app");
  }
  if (reg) info.push("Último registo: " + FSAUTO.dPT(reg.data) + (reg.nota != null ? " · " + reg.nota + " %" : "") + (reg.validade ? " · válido até " + FSAUTO.dPT(reg.validade) : " · sem validade") + (reg.modo && reg.modo !== "app" ? " · " + reg.modo : ""));
  if (st.grupo && st.grupo.length) info.push(st.grupo.filter(function (x) { return x.estado === "concluido"; }).length + " de " + st.grupo.length + " módulos feitos");
  var aberto = a && ["por_comecar", "em_curso", "teste", "aguarda", "bloqueado"].indexOf(a.estado) >= 0;
  var podeAtribuir = !aberto && c.conta, prazo = FSAUTO.prazoDias(it.min, FSE.cf);
  var ov = document.createElement("div"); ov.className = "fse-fundo";
  ov.innerHTML = "<section class='card fse-jan' role='dialog' aria-modal='true' aria-label='" + esc(c.nome + " · " + it.titulo) + "'>" +
    "<div class='fse-jan-cab'><h3 class='m0'>" + esc(c.nome) + " · " + esc(it.titulo) + "</h3><button class='fse-x' aria-label='Fechar'>✕</button></div>" +
    "<div class='fse-c fse-" + st.estado + " fse-c-larga'><b>" + esc(st.t1) + "</b>" + (st.t2 ? "<span>" + esc(st.t2) + "</span>" : "") + "</div>" +
    (info.length ? "<ul class='fse-info'>" + info.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "") +
    "<div class='fse-bts'>" +
      (reg && reg.codigo && reg.modo === "app" ? "<button class='btn p' id='fseCert'>📄 Certificado</button>" : "") +
      (st.estado === "bloq" && a ? "<button class='btn p' id='fseDesb'>Dar mais 1 tentativa</button>" : "") +
      (podeAtribuir ? "<button class='btn" + (reg && reg.codigo ? "" : " p") + "' id='fseAtr'>" + (reg ? "Atribuir de novo" : "Atribuir") + (it.curso ? " · prazo " + prazo + " dias" : "") + "</button>" : "") +
    "</div>" + (!c.conta ? "<p class='mut m0'>Sem conta na app: não pode fazer cursos.</p>" : "") + "<div id='fseMsg' role='status'></div></section>";
  document.body.appendChild(ov);
  var fechar = function () { ov.remove(); };
  ov.onclick = function (e) { if (e.target === ov) fechar(); };
  ov.querySelector(".fse-x").onclick = fechar;
  if ($("#fseCert")) $("#fseCert").onclick = function () { fsCertificado(reg, c.nome).catch(function (e) { msbErro(e.message); }); };
  if ($("#fseDesb")) $("#fseDesb").onclick = async function () {
    try { await fsRpc("msb_curso_desbloquear", {p_atrib: a.id}); fechar(); await carregarFse(); } catch (e) { fsMsg("#fseMsg", "❌ " + e.message, true); }
  };
  if ($("#fseAtr")) $("#fseAtr").onclick = async function () {
    var hoje = new Date(Q.hoje + "T12:00:00Z"); hoje.setUTCDate(hoje.getUTCDate() + prazo);
    try {
      var r = await fsRpc("msb_curso_atribuir", {p_curso: it.curso || null, p_percurso: it.percurso || null, p_colabs: [colab], p_prazo: it.curso ? hoje.toISOString().slice(0, 10) : null});
      if (!r.atribuidos) { fsMsg("#fseMsg", "ℹ️ Já tinha este curso em curso.", true); return; }
      fechar(); await carregarFse();
    } catch (e) { fsMsg("#fseMsg", "❌ " + e.message, true); }
  };
}
window.carregarFse = carregarFse;
