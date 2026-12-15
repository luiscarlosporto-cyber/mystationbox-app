/* mystationbox · Formação → Atribuição automática (página «fsx»; só administrador; 15/12/2026, dono: «Atenção ao tamanho do curso»).
 * Regras da estação do topo em msb_fs_auto (gravar só por msb_fs_auto_guardar). A tarefa msb-fs-auto (de hora a hora) atribui:
 * quem entra na equipa · obrigatórios para todos · plano do ano; com limite semanal em minutos e prazo pelo tamanho (FSAUTO).
 * Desde 15/12/2026 («Às 7... É muito cedo»): de hora a hora, só a quem picou a entrada, não saiu e já passou o meio do turno (msb_fs_a_meio_turno).
 * A renovação antes de acabar a validade já existia (msb_fs_alertas). «Ver quem recebe» usa msb_fs_auto_simular (regras gravadas). */
"use strict";
var FSX = {cf: null, cursos: [], percursos: [], ano: null};
var FSX_MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

async function carregarFsx() {
  var box = $("#fsxCorpo"); if (!box) return;
  box.innerHTML = "<section class='card'>A carregar…</section>";
  try {
    var q = await Promise.all([sb.from("msb_fs_auto").select("*").eq("estacao", EST).maybeSingle(),
      sb.from("msb_cursos").select("id,titulo,horas,estacao,versao_publicada,estado").order("id"),
      sb.from("msb_percursos").select("id,titulo,estado").eq("estado", "ativo").order("id"),
      sb.from("msb_percurso_cursos").select("percurso_id,curso_id,ordem").order("ordem")]);
    q.forEach(function (r) { if (r.error) throw r.error; });
    if (!q[0].data) throw new Error("Regras desta estação por criar.");
    FSX.cf = JSON.parse(JSON.stringify(q[0].data));
    var noPerc = {}; q[3].data.forEach(function (x) { noPerc[x.curso_id] = 1; });
    FSX.cursos = q[1].data.filter(function (c) { return c.versao_publicada > 0 && c.estado !== "arquivado" && (!c.estacao || c.estacao === EST) && !noPerc[c.id]; });
    FSX.percursos = q[2].data.map(function (p) {
      var cs = q[3].data.filter(function (x) { return x.percurso_id === p.id; }).map(function (x) { return q[1].data.find(function (c) { return c.id === x.curso_id; }); }).filter(Boolean);
      return {id: p.id, titulo: p.titulo, cursos: cs, horas: cs.reduce(function (s, c) { return s + Number(c.horas); }, 0),
        publicado: cs.length && cs.every(function (c) { return c.versao_publicada > 0 && (!c.estacao || c.estacao === EST); })};
    }).filter(function (p) { return p.publicado; });
    var hoje = new Date(); FSX.ano = FSX.ano || (hoje.getMonth() >= 9 ? hoje.getFullYear() + 1 : hoje.getFullYear());
  } catch (e) { box.innerHTML = "<section class='card'>❌ " + esc(e.message || "Não foi possível ler as regras.") + "</section>"; return; }
  fsxDesenhar();
}
function fsxItem(it) {
  if (it.c) { var c = FSX.cursos.find(function (x) { return x.id === it.c; }); return c ? {t: c.titulo, m: c.horas * 60} : null; }
  var p = FSX.percursos.find(function (x) { return x.id === it.p; }); return p ? {t: p.titulo, m: p.horas * 60, mods: p.cursos.length} : null;
}
function fsxChips(lista, chave) {
  return (lista || []).map(function (it, i) {
    var x = fsxItem(it); if (!x) return "";
    return "<span class='fsx-chip'>" + esc(x.t) + " · " + esc(FSAUTO.minTxt(x.m)) + (x.mods ? " em " + x.mods + " módulos" : "") +
      "<button class='fsx-tira' data-tira='" + chave + "' data-i='" + i + "' aria-label='Tirar " + esc(x.t) + "'>✕</button></span>";
  }).join("");
}
function fsxEscolher(chave) {
  return "<select class='fsx-sel' data-junta='" + chave + "' aria-label='Juntar curso'><option value=''>＋ Juntar curso…</option>" +
    FSX.cursos.map(function (c) { return "<option value='c" + c.id + "'>" + esc(c.titulo) + " · " + esc(FSAUTO.minTxt(c.horas * 60)) + "</option>"; }).join("") +
    FSX.percursos.map(function (p) { return "<option value='p" + p.id + "'>" + esc(p.titulo) + " · percurso " + esc(FSAUTO.minTxt(p.horas * 60)) + " em " + p.cursos.length + " módulos</option>"; }).join("") + "</select>";
}
function fsxLista(chave) { if (chave.indexOf("mes:") === 0) { var k = chave.slice(4); return (FSX.cf.plano_itens[k] = FSX.cf.plano_itens[k] || []); } return FSX.cf[chave]; }
function fsxDesenhar() {
  var box = $("#fsxCorpo"), cf = FSX.cf, nomeEst = (window.AVARIAS && AVARIAS.ESTACAO_NOME[EST]) || EST;
  var sw = function (k, t) { return "<label class='fsx-sw'><input type='checkbox' data-sw='" + k + "'" + (cf[k] ? " checked" : "") + "><span aria-hidden='true'></span><span class='fsx-sr'>" + t + "</span></label>"; };
  var regra = function (ico, tit, k, txt, lista) {
    return "<div class='fsx-reg'><div class='fsx-ico' aria-hidden='true'>" + ico + "</div><div><b>" + tit + "</b><div class='mut f13'>" + txt + "</div>" +
      (lista ? "<div class='fsx-chips'>" + fsxChips(cf[lista], lista) + fsxEscolher(lista) + "</div>" : "") + "</div>" + (k ? sw(k, tit) : "<span class='fsx-sempre'>sempre</span>") + "</div>";
  };
  var meses = FSX_MESES.map(function (m, i) {
    var k = FSX.ano + "-" + (i < 9 ? "0" : "") + (i + 1), L = cf.plano_itens[k] || [], min = FSAUTO.minutosMes(L, FSX.cursos, FSX.percursos);
    return "<div class='fsx-mes" + (L.length ? "" : " vazio") + (min > 120 ? " pesado" : "") + "'><div class='fsx-mes-cab'><b>" + m + "</b>" + (L.length ? "<span>" + esc(FSAUTO.minTxt(min)) + (min > 120 ? " ⚠️" : "") + "</span>" : "<span>livre</span>") + "</div>" +
      fsxChips(L, "mes:" + k) + fsxEscolher("mes:" + k) + "</div>";
  }).join("");
  var num = function (k, t, min, max) { return "<label class='fsx-num'><span>" + t + "</span><input type='number' inputmode='numeric' data-num='" + k + "' min='" + min + "' max='" + max + "' value='" + cf[k] + "'></label>"; };
  box.innerHTML = "<div id='fsxMsg' role='status'></div>" +
    "<section class='card cx18'><h2 class='m0'>Atribuição automática · " + esc(nomeEst) + "</h2>" +
      "<p class='mut m0'>A app atribui sozinha o que estas regras pedem <b>a meio do turno</b>, só a quem está a trabalhar (picou a entrada e ainda não saiu), e avisa no telemóvel. Nada é atribuído duas vezes; quem já tem o curso válido salta.</p>" +
      regra("👋", "Quem entra na equipa", "entrada", "Quem começar na estação depois de ligar esta regra recebe estes cursos, pela ordem, dentro do limite semanal." + (cf.entrada && cf.entrada_desde ? " Ligada desde " + FSAUTO.dPT(cf.entrada_desde) + "." : ""), "cursos_entrada") +
      regra("✅", "Obrigatórios para todos", "obrigatorios", "Quem ainda não tem (ou tem fora da validade) recebe. Também serve para um curso novo ir para toda a equipa: junte-o aqui.", "cursos_obrig") +
      regra("🔁", "Renovar antes de acabar a validade", null, "60 dias antes de terminar, o curso volta a ser atribuído (já funcionava).", null) +
      regra("📅", "Plano do ano", "plano", "No mês marcado, toda a equipa recebe o curso desse mês. Os meses já passados do ano que ficaram por fazer continuam a contar.", null) + "</section>" +
    "<section class='card cx18'><div class='fsx-ano'><h2 class='m0'>📅 Plano de " + FSX.ano + "</h2><span><button class='btn mini' id='fsxAnoMenos' aria-label='Ano anterior'>‹</button> <button class='btn mini' id='fsxAnoMais' aria-label='Ano seguinte'>›</button></span></div>" +
      "<p class='mut m0'>Cada mês mostra o tempo por pessoa; acima de 2 h a app avisa. Num percurso conta o 1.º módulo: os outros abrem um a um, nos meses seguintes.</p>" +
      "<div class='fsx-meses'>" + meses + "</div></section>" +
    "<section class='card cx18'><h2 class='m0'>Tamanho dos cursos</h2>" +
      "<div class='fsx-nums'>" + num("limite_min", "Limite por semana a cada pessoa (minutos)", 10, 600) + num("prazo_curto", "Prazo até 30 min (dias)", 1, 90) +
        num("prazo_medio", "Prazo até 1 h 30 (dias)", 1, 120) + num("prazo_longo", "Prazo maior (dias)", 1, 180) + "</div>" +
      "<ul class='mut f13 fsx-regras'><li>Cursos curtos vão juntos até ao limite da semana; um curso maior que o limite vai sozinho; o resto fica em fila.</li>" +
        "<li>Quem está de férias (F) ou de baixa (B) no horário só recebe quando voltar.</li><li>Cursos só de uma estação não vão para a outra.</li>" +
        "<li>Fora do prazo aparece a vermelho no Quadro da equipa e chega um aviso ao administrador.</li></ul>" +
      "<div class='fse-bts'><button class='btn p g' id='fsxGravar'>Gravar regras</button><button class='btn g' id='fsxVer'>Ver quem recebe</button></div><div id='fsxSim'></div></section>";
  box.querySelectorAll("[data-sw]").forEach(function (i) { i.onchange = function () { cf[i.dataset.sw] = i.checked; }; });
  box.querySelectorAll("[data-num]").forEach(function (i) { i.onchange = function () { cf[i.dataset.num] = parseInt(i.value, 10) || cf[i.dataset.num]; }; });
  box.querySelectorAll("[data-junta]").forEach(function (s) { s.onchange = function () {
    if (!s.value) return; var it = s.value[0] === "c" ? {c: +s.value.slice(1)} : {p: +s.value.slice(1)}, L = fsxLista(s.dataset.junta);
    if (!L.some(function (x) { return x.c === it.c && x.p === it.p; })) L.push(it); fsxDesenhar(); }; });
  box.querySelectorAll("[data-tira]").forEach(function (b) { b.onclick = function () {
    var L = fsxLista(b.dataset.tira); L.splice(+b.dataset.i, 1);
    if (b.dataset.tira.indexOf("mes:") === 0 && !L.length) delete cf.plano_itens[b.dataset.tira.slice(4)]; fsxDesenhar(); }; });
  $("#fsxAnoMenos").onclick = function () { FSX.ano--; fsxDesenhar(); };
  $("#fsxAnoMais").onclick = function () { FSX.ano++; fsxDesenhar(); };
  $("#fsxGravar").onclick = async function () {
    var b = this; b.disabled = true;
    try {
      Object.keys(cf.plano_itens).forEach(function (k) { if (!cf.plano_itens[k].length) delete cf.plano_itens[k]; });
      FSX.cf = await fsRpc("msb_fs_auto_guardar", {p_estacao: EST, p: {entrada: cf.entrada, obrigatorios: cf.obrigatorios, plano: cf.plano, limite_min: cf.limite_min,
        prazo_curto: cf.prazo_curto, prazo_medio: cf.prazo_medio, prazo_longo: cf.prazo_longo, cursos_entrada: cf.cursos_entrada, cursos_obrig: cf.cursos_obrig, plano_itens: cf.plano_itens}});
      fsxDesenhar(); fsMsg("#fsxMsg", "✔ Regras gravadas. A app atribui a meio do turno de quem estiver a trabalhar; veja em «Ver quem recebe» o que vai acontecer.");
      $("#fsxMsg").scrollIntoView({block: "center"});
    } catch (e) { b.disabled = false; msbErro(e.message); }
  };
  $("#fsxVer").onclick = async function () {
    var alvo = $("#fsxSim"); alvo.innerHTML = "<p class='mut'>A calcular…</p>";
    try {
      var L = await fsRpc("msb_fs_auto_simular", {p_estacao: EST}), vai = L.filter(function (x) { return !x.fila; }), fila = L.filter(function (x) { return x.fila; });
      var REG = {entrada: "entrada", obrigatorio: "obrigatório", plano: "plano"};
      var lin = function (x) { return "<li><b>" + esc(x.nome) + "</b> · " + esc(x.titulo) + " · " + esc(FSAUTO.minTxt(x.min)) + " · " + REG[x.regra] +
        (x.fila ? " · <i>" + esc(x.motivo) + "</i>" : " · até " + esc(FSAUTO.dPT(x.prazo))) + "</li>"; };
      alvo.innerHTML = "<div class='fsx-prev'><b>Com as regras gravadas, cada um recebe a meio do próximo turno em que estiver a trabalhar:</b>" +
        (vai.length ? "<ul>" + vai.map(lin).join("") + "</ul>" : "<p class='m0'>ninguém recebe cursos novos.</p>") +
        (fila.length ? "<b>Ficam em fila (" + fila.length + "):</b><ul>" + fila.map(lin).join("") + "</ul>" : "") +
        "<p class='mut f13 m0'>Se mudou alguma coisa, grave primeiro.</p></div>";
    } catch (e) { alvo.innerHTML = ""; msbErro(e.message); }
  };
}
window.carregarFsx = carregarFsx;
