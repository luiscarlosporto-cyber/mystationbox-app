/* mystationbox · mapa de quilómetros do gerente (02/11/2026). Gestão → Mapa de kms do gerente. Só administradores.
 * Um mapa por mês, enviado à contabilidade em PDF com a assinatura do gerente.
 * Regras do utilizador: viatura alterna por mês (meses ímpares = Audi A4 70-RR-43, meses pares = Opel Zafira 94-MQ-91);
 * vai a Santo Tirso todos os dias úteis, de manhã ou de tarde, escolhido ao acaso em cada mês (a proposta é diferente
 * todos os meses e fica gravada; pode-se mudar cada dia à mão antes de gravar). Dias úteis = segunda a sexta sem
 * feriados nacionais (os municipais não entram: desmarque à mão). Dados fixos e assinatura em msb_kms_config. */
"use strict";
var KMS = {cfg: null, assin: null, mes: null, viatura: "", dias: {}, gravado: false};
function pascoa(a) { var b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4, g = Math.floor((c + 8) / 25), h = Math.floor((c - g + 1) / 3), i = (19 * b + c - e - h + 15) % 30, k = Math.floor(d / 4), l = d % 4, m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * m + 22 * l) / 451), mes = Math.floor((i + m - 7 * n + 114) / 31), dia = ((i + m - 7 * n + 114) % 31) + 1; return new Date(Date.UTC(a, mes - 1, dia)); }
function feriadosPT(a) {
  var p = pascoa(a), iso = function (d) { return d.toISOString().slice(0, 10); }, mais = function (n) { return iso(new Date(p.getTime() + n * 864e5)); };
  var f = {}; [["01-01", "Ano Novo"], ["04-25", "Dia da Liberdade"], ["05-01", "Dia do Trabalhador"], ["06-10", "Dia de Portugal"], ["08-15", "Assunção de Nossa Senhora"], ["10-05", "Implantação da República"], ["11-01", "Todos os Santos"], ["12-01", "Restauração da Independência"], ["12-08", "Imaculada Conceição"], ["12-25", "Natal"]].forEach(function (x) { f[a + "-" + x[0]] = x[1]; });
  f[mais(-2)] = "Sexta-feira Santa"; f[mais(60)] = "Corpo de Deus"; return f;
}
function diasDoMes(M) { var n = new Date(+M.slice(0, 4), +M.slice(5, 7), 0).getDate(), r = []; for (var d = 1; d <= n; d++) r.push(M + "-" + String(d).padStart(2, "0")); return r; }
function semana(iso) { return new Date(iso + "T12:00:00").getDay(); }   // 0 = domingo
function viaturaDoMes(M, c) { return +M.slice(5, 7) % 2 ? c.viaturas.impar : c.viaturas.par; }
function propostaKms(M) {
  var fer = feriadosPT(+M.slice(0, 4)), d = {};
  diasDoMes(M).forEach(function (x) { var w = semana(x); if (w > 0 && w < 6 && !fer[x]) d[x] = Math.random() < 0.5 ? "m" : "t"; });
  return d;
}
async function carregarKms() {
  var box = $("#kmsCorpo"), M = $("#kMes").value || mesHoje(); $("#kMes").value = M; box.innerHTML = "<div class='mut'>A carregar…</div>";
  try {
    var rc = await sb.from("msb_kms_config").select("dados,assinatura").eq("id", 1).maybeSingle(); if (rc.error) throw rc.error;
    if (!rc.data) throw new Error("Falta a configuração do mapa de kms.");
    KMS.cfg = rc.data.dados; KMS.assin = rc.data.assinatura; KMS.mes = M;
    var r = await sb.from("msb_kms").select("*").eq("mes", M).maybeSingle(); if (r.error) throw r.error;
    var re = await sb.from("msb_kms_envios").select("criado_em,para,estado,erro,origem").eq("mes", M).order("criado_em", {ascending: false}).limit(5);
    KMS.envios = re.error ? [] : re.data || [];
    if (r.data) { KMS.viatura = r.data.viatura; KMS.dias = {}; r.data.dias.forEach(function (x) { KMS.dias[x[0]] = x[1]; }); KMS.km = r.data.km_dia; KMS.eur = +r.data.euro_km; KMS.gravado = true; }
    else { KMS.viatura = viaturaDoMes(M, KMS.cfg); KMS.dias = propostaKms(M); KMS.km = KMS.cfg.km_dia; KMS.eur = KMS.cfg.euro_km; KMS.gravado = false; }
    desenharKms();
  } catch (e) { box.innerHTML = "<div class='card msgErr p12'>✖ " + esc(falhou(e)) + "</div>"; }
}
function totaisKms() { var n = Object.keys(KMS.dias).length; return {n: n, km: n * KMS.km, eur: Math.round(n * KMS.km * KMS.eur * 100)}; }
function horas(p) { return p === "m" ? KMS.cfg.manha : KMS.cfg.tarde; }
function desenharKms() {
  var c = KMS.cfg, M = KMS.mes, fer = feriadosPT(+M.slice(0, 4)), sem = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"], t = totaisKms(), nv = c.nomes_viaturas || {};
  var regra = viaturaDoMes(M, c);
  $("#kmsCorpo").innerHTML =
    "<div class='card cx14'>" +
    "<div class='bar' style='justify-content:space-between'><b>" + (KMS.gravado ? "✔ Mapa gravado" : "🎲 Proposta (ainda não gravada)") + " · " + esc(nomeMes(M)) + "</b><span class='mut'>" + t.n + " dias · " + t.km + " km · <b>" + fmt(t.eur) + " €</b></span></div>" +
    "<div class='bar'><label>Viatura <select id='kmsViat'>" + [c.viaturas.impar, c.viaturas.par].map(function (v) { return "<option value='" + esc(v) + "'" + (v === KMS.viatura ? " selected" : "") + ">" + esc(v) + (nv[v] ? " · " + esc(nv[v]) : "") + "</option>"; }).join("") + "</select></label>" +
    (KMS.viatura !== regra ? "<span class='b wn'>a regra deste mês é " + esc(regra) + "</span>" : "<span class='mut f13'>meses ímpares " + esc(c.viaturas.impar) + ", pares " + esc(c.viaturas.par) + "</span>") +
    "<label>km por dia <input id='kmsKm' class='enseIn' style='width:70px' inputmode='numeric' value='" + KMS.km + "'></label><label>€/km <input id='kmsEur' class='enseIn' style='width:70px' inputmode='decimal' value='" + String(KMS.eur).replace(".", ",") + "'></label></div>" +
    "<div class='sc'><table><thead><tr><th>Dia</th><th class='l'></th><th class='l'>Foi?</th><th class='l'>Período</th><th class='l'>Ida</th><th class='l'>Volta</th><th>km</th></tr></thead><tbody>" +
    diasDoMes(M).map(function (x) { var w = semana(x), p = KMS.dias[x], fds = w === 0 || w === 6, h = p ? horas(p) : null;
      return "<tr" + (fds || fer[x] ? " style='opacity:.6'" : "") + "><td>" + x.slice(8) + "</td><td class='l'>" + sem[w] + (fer[x] ? " · <small>" + esc(fer[x]) + "</small>" : "") + "</td>" +
        "<td class='l'><input type='checkbox' class='kmsVai' data-d='" + x + "'" + (p ? " checked" : "") + "></td>" +
        "<td class='l'>" + (p ? "<select class='kmsPer' data-d='" + x + "'><option value='m'" + (p === "m" ? " selected" : "") + ">☀️ manhã</option><option value='t'" + (p === "t" ? " selected" : "") + ">🌙 tarde</option></select>" : "") + "</td>" +
        "<td class='l'>" + (h ? esc(c.origem) + " " + h[0] + " → " + esc(c.destino) + " " + h[1] : "") + "</td><td class='l'>" + (h ? esc(c.destino) + " " + h[2] + " → " + esc(c.origem) + " " + h[3] : "") + "</td><td class='n'>" + (p ? KMS.km : "") + "</td></tr>"; }).join("") +
    "</tbody></table></div>" +
    "<div class='bar'><button class='btn p' id='kmsGravar'>✔ Gravar mapa</button><button class='btn' id='kmsSorteio' title='Escolhe de novo, ao acaso, manhã ou tarde para cada dia útil'>🎲 Nova proposta</button><button class='btn az' id='kmsPdf'>📄 PDF para a contabilidade</button><span id='kmsMsg'></span></div></div>" +
    envioKmsHtml() +
    "<div class='card' style='padding:14px;display:grid;gap:8px'><b>✍️ Assinatura do gerente</b>" +
    (KMS.assin ? "<img src='" + KMS.assin + "' alt='assinatura' style='max-width:240px;background:#fff;border-radius:8px;padding:6px'>" : "<span class='mut'>Sem assinatura.</span>") +
    "<div class='bar'><button class='btn' id='kmsAssBtn'>Trocar assinatura (fotografia em papel branco)</button><input type='file' id='kmsAss' accept='image/*' hidden></div>" +
    "<p class='mut nota'>" + esc(c.nome) + " · NIF " + esc(c.nif) + " · " + esc(c.empresa) + " (NIPC " + esc(c.nipc) + "). Trajeto " + esc(c.origem) + " ↔ " + esc(c.destino) + ", " + esc(c.justificacao) + ".</p></div>";
  var mudou = function () { if (KMS.gravado) { KMS.gravado = false; } desenharKms(); };
  $("#kmsViat").onchange = function () { KMS.viatura = this.value; mudou(); };
  $("#kmsKm").onchange = function () { var v = parseInt(this.value, 10); if (v > 0) KMS.km = v; mudou(); };
  $("#kmsEur").onchange = function () { var v = Number(String(this.value).replace(",", ".")); if (v > 0) KMS.eur = v; mudou(); };
  $$("#kmsCorpo .kmsVai").forEach(function (i) { i.onchange = function () { if (i.checked) KMS.dias[i.dataset.d] = Math.random() < 0.5 ? "m" : "t"; else delete KMS.dias[i.dataset.d]; mudou(); }; });
  $$("#kmsCorpo .kmsPer").forEach(function (s) { s.onchange = function () { KMS.dias[s.dataset.d] = s.value; mudou(); }; });
  $("#kmsSorteio").onclick = async function () { if (KMS.gravado && !await msbConfirma("Substituir o mapa gravado por uma nova proposta? (só fica gravada se carregar em Gravar)", "Substituir")) return; KMS.dias = propostaKms(KMS.mes); KMS.viatura = viaturaDoMes(KMS.mes, KMS.cfg); mudou(); };
  $("#kmsGravar").onclick = gravarKms;
  $("#kmsPdf").onclick = pdfKms;
  $("#kmsEnviar").onclick = enviarKms;
  $("#kmsAssBtn").onclick = function () { $("#kmsAss").click(); };
  $("#kmsAss").onchange = function () { var f = this.files[0]; this.value = ""; if (f) trocarAssinatura(f); };
}
async function gravarKms() {
  var t = totaisKms(); if (!t.n) { $("#kmsMsg").innerHTML = "<span class='bad'>Sem dias marcados.</span>"; return false; }
  var dias = Object.keys(KMS.dias).sort().map(function (d) { return [d, KMS.dias[d]]; });
  var r = await sb.from("msb_kms").upsert({mes: KMS.mes, viatura: KMS.viatura, dias: dias, km_dia: KMS.km, euro_km: KMS.eur, criado: new Date().toISOString()}, {onConflict: "mes"});
  if (r.error) { $("#kmsMsg").innerHTML = "<span class='bad'>✖ " + esc(falhou(r.error)) + "</span>"; return false; }
  KMS.gravado = true; desenharKms(); $("#kmsMsg").innerHTML = "<span class='ok'>✔ Gravado (" + t.n + " dias, " + t.km + " km).</span>"; return true;
}
/* fotografia da assinatura → PNG com fundo transparente (só a tinta), recortado */
async function trocarAssinatura(f) {
  try {
    var img = await new Promise(function (ok, ko) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ko(new Error("Não consegui abrir a imagem")); }; i.src = URL.createObjectURL(f); });
    var esc1 = Math.min(1, 1400 / img.width), w = Math.round(img.width * esc1), h = Math.round(img.height * esc1), cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    var cx = cv.getContext("2d"); cx.drawImage(img, 0, 0, w, h); var d = cx.getImageData(0, 0, w, h), p = d.data, x0 = w, y0 = h, x1 = 0, y1 = 0;
    var lum = []; for (var i = 0; i < p.length; i += 4) lum.push(0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]);
    var fundo = lum.slice().sort(function (a, b) { return a - b; })[Math.floor(lum.length * 0.6)];   // papel
    for (var k = 0, j = 0; k < p.length; k += 4, j++) { var tinta = Math.max(0, Math.min(255, (fundo - lum[j] - 25) * 6));
      p[k] = 25; p[k + 1] = 40; p[k + 2] = 140; p[k + 3] = tinta; if (tinta > 100) { var x = j % w, y = Math.floor(j / w); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 <= x0) throw new Error("Não encontrei a assinatura na imagem.");
    cx.putImageData(d, 0, 0);
    var o = document.createElement("canvas"), ow = x1 - x0 + 20, oh = y1 - y0 + 20, r = Math.min(1, 400 / ow); o.width = Math.round(ow * r); o.height = Math.round(oh * r);
    o.getContext("2d").drawImage(cv, x0 - 10, y0 - 10, ow, oh, 0, 0, o.width, o.height);
    var url = o.toDataURL("image/png");
    var g = await sb.from("msb_kms_config").update({assinatura: url}).eq("id", 1); if (g.error) throw g.error;
    KMS.assin = url; desenharKms(); $("#kmsMsg").innerHTML = "<span class='ok'>✔ Assinatura trocada.</span>";
  } catch (e) { $("#kmsMsg").innerHTML = "<span class='bad'>✖ " + esc(falhou(e)) + "</span>"; }
}
/* PDF A4 ao alto: feito por app/kms_pdf.js, o mesmo que o servidor usa no envio automático à contabilidade */
var marcaKms = null;
async function fazerPdfKms() {
  if (!marcaKms) { try { marcaKms = new Uint8Array(await (await fetch("marca_pdf.png")).arrayBuffer()); } catch (e) { marcaKms = null; } }
  return KMS_PDF.fazer(window.PDFLib, {cfg: KMS.cfg, mes: KMS.mes, viatura: KMS.viatura, dias: KMS.dias, km: KMS.km, eur: KMS.eur, assin: KMS.assin, marca: marcaKms, gerado: new Date().toLocaleString("pt-PT")});
}
/* Envio à contabilidade (30/11/2026): sozinho no dia 1 de cada mês, às 8h, pelo servidor (msb-kms-email, Gmail de Santo
   Tirso, cópia para o dono); aqui vê-se o estado e pode-se enviar à mão. */
function envioKmsHtml() {
  var c = KMS.cfg, ult = (KMS.envios || [])[0], ok = (KMS.envios || []).filter(function (e) { return e.estado === "enviado"; })[0];
  var quando = function (t) { return new Date(t).toLocaleString("pt-PT", {day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"}).replace(",", ""); };
  return "<div class='card' style='padding:14px;display:grid;gap:8px'><b>📧 Envio à contabilidade</b>" +
    (ok ? "<span class='ok'>✔ Enviado a " + quando(ok.criado_em) + " para " + esc(ok.para) + (ok.origem === "auto" ? " (automático)" : "") + "</span>" :
      "<span class='mut'>Ainda não foi enviado. Vai sozinho no dia 1 do mês seguinte, às 8h00" + (KMS.gravado ? "." : "; se o mapa não estiver gravado, grava-se a proposta automática.") + "</span>") +
    (ult && ult.estado === "falhou" ? "<span class='bad'>✖ Última tentativa falhou (" + quando(ult.criado_em) + "): " + esc(ult.erro || "") + ". Tenta de novo no dia seguinte.</span>" : "") +
    "<p class='mut nota m0'>Para " + esc(c.email_contab || "—") + ", do Gmail de Santo Tirso, com cópia para si. Leva o PDF com a assinatura.</p>" +
    "<div class='bar'><button class='btn' id='kmsEnviar'>📧 " + (ok ? "Enviar outra vez" : "Enviar agora") + "</button></div></div>";
}
async function enviarKms() {
  if (!KMS.gravado && !(await gravarKms())) return;
  var ok = (KMS.envios || []).some(function (e) { return e.estado === "enviado"; });
  if (!await msbConfirma((ok ? "Este mapa já foi enviado. Enviar outra vez " : "Enviar ") + "o mapa de " + nomeMes(KMS.mes) + " para " + (KMS.cfg.email_contab || "a contabilidade") + "?", "Enviar")) return;
  $("#kmsMsg").innerHTML = "<span class='mut'>A enviar…</span>";
  var erro = null;
  try {
    var r = await sb.functions.invoke("msb-kms-email", {body: {mes: KMS.mes}});
    if (r.error) { try { erro = (await r.error.context.json()).erro; } catch (e) { erro = falhou(r.error); } }
    else if (!(r.data && r.data.ok)) erro = (r.data && r.data.erro) || "Resposta inesperada do servidor.";
  } catch (e) { erro = falhou(e); }
  await carregarKms();
  $("#kmsMsg").innerHTML = erro ? "<span class='bad'>✖ " + esc(erro) + "</span>" : "<span class='ok'>✔ Enviado para " + esc(KMS.cfg.email_contab) + ".</span>";
}
async function pdfKms() {
  try {
    if (!KMS.gravado && !(await gravarKms())) return;
    await carregarPdfLib();
    var bytes = await fazerPdfKms(), url = URL.createObjectURL(new Blob([bytes], {type: "application/pdf"})), a = document.createElement("a");
    a.href = url; a.download = "Mapa_kms_" + KMS.mes + "_" + KMS.viatura.replace(/\W/g, "") + ".pdf"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  } catch (e) { $("#kmsMsg").innerHTML = "<span class='bad'>✖ " + esc(falhou(e)) + "</span>"; }
}
$("#kAnt").onclick = function () { $("#kMes").value = addMes($("#kMes").value || mesHoje(), -1); carregarKms(); };
$("#kSeg").onclick = function () { $("#kMes").value = addMes($("#kMes").value || mesHoje(), 1); carregarKms(); };
$("#kMes").onchange = carregarKms;
