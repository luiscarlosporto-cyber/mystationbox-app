// mystationbox · Intervenções da Manutenção Repsol (14/12/2026, pedido do dono: «só acompanhar» e ligar à avaria quando há pedido).
// Regras: funções puras, sem ecrã nem base de dados. Testes em app/testes/repsol_manut.js.
// A app nunca muda o estado de uma avaria por causa de um email da Repsol: só mostra e liga.
(function (raiz) {
  const ESTADOS = {
    inicio: { txt: "Em curso", ic: "🔧" },
    parcial: { txt: "Concluída parcial", ic: "🟠" },
    suspensa: { txt: "Suspensa", ic: "⏸️" },
    total: { txt: "Concluída", ic: "✅" },
    outro: { txt: "Outro estado", ic: "❔" },
    guia: { txt: "Guia de combustível", ic: "⛽" }
  };
  function estado(id) { return ESTADOS[id] || { txt: id || "—", ic: "•" }; }
  /* «A acompanhar»: tudo o que ainda não ficou concluído por inteiro (em curso, parcial, suspensa, outro) */
  function aAcompanhar(i) { return !!i && ["inicio", "parcial", "suspensa", "outro"].indexOf(i.estado) >= 0; }

  /* o n.º do pedido escrito na avaria (ex.: «568383», «Pedido nº 568383 / OnCall») */
  function numerosDe(t) { return String(t || "").match(/\d{4,9}/g) || []; }

  const SINONIMOS = { luz: "luz", luze: "luz", ilumi: "luz", lampa: "luz", foco: "luz", focos: "luz", proje: "luz", bomba: "bomba", abast: "bomba", mangu: "bomba", pisto: "bomba", agulh: "bomba", tanqu: "tanque", sonda: "sonda", aspir: "aspirador", compr: "compressor", lavag: "lavagem", porta: "porta", placa: "placard", pain: "placard", plata: "plataforma", cober: "cobertura", forno: "forno", cafe: "cafe", maqui: "maquina", frigo: "frio", arcas: "frio", camar: "frio" };
  const VAZIAS = { para: 1, pelo: 1, pela: 1, como: 1, mais: 1, esta: 1, estao: 1, nao: 1, funci: 1, frent: 1, parte: 1, avari: 1, repar: 1, trabal: 1, traba: 1, refer: 1, pedid: 1, zona: 1, atex: 1, conti: 1, todos: 1, todas: 1 };
  /* palavras de uma frase reduzidas a uma raiz curta, sem acentos, para comparar a descrição da Repsol com a avaria */
  function raizes(t) {
    const s = String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const out = new Set();
    (s.match(/[a-z]{4,}/g) || []).forEach(function (p) {
      const r = p.slice(0, 5);
      if (VAZIAS[r]) return;
      out.add(SINONIMOS[r] || SINONIMOS[p.slice(0, 4)] || r);
    });
    return out;
  }
  function parecenca(a, b) { const A = raizes(a), B = raizes(b); let n = 0; A.forEach(function (x) { if (B.has(x)) n++; }); return n; }

  /* Ligação de uma intervenção a uma avaria da mesma estação:
     1) confirmada pelo administrador; 2) o n.º do pedido escrito na avaria é o da intervenção («pedido»);
     3) sugerida: avaria comunicada até 60 dias antes do início (ou até 2 dias depois) com palavras em comum, nunca a que foi recusada.
     avarias: [{id, estacao, titulo, descricao, criado_em}]; refs: {avaria_id: ref_pedido} */
  function ligacao(i, avarias, refs) {
    const L = (avarias || []).filter(function (a) { return a.estacao === i.estacao; });
    const por = function (id) { return L.find(function (a) { return a.id === id; }) || null; };
    if (i.ligacao === "confirmada" && i.avaria_id) return { tipo: "confirmada", avaria: por(i.avaria_id) };
    const recusada = i.ligacao === "recusada" ? i.avaria_id : null;
    const comPedido = L.filter(function (a) { return a.id !== recusada && numerosDe((refs || {})[a.id]).indexOf(String(i.numero)) >= 0; });
    if (comPedido.length) return { tipo: "pedido", avaria: comPedido[0] };
    const ini = Date.parse(i.inicio_em || i.ultimo_em || "");
    if (!i.descricao || isNaN(ini)) return { tipo: null, avaria: null };
    let melhor = null, pontos = 0;
    L.forEach(function (a) {
      if (a.id === recusada) return;
      const d = (ini - Date.parse(a.criado_em)) / 86400000;
      if (isNaN(d) || d > 60 || d < -2) return;
      const p = parecenca(i.descricao, (a.titulo || "") + " " + (a.descricao || ""));
      if (p > pontos || (p === pontos && melhor && Date.parse(a.criado_em) > Date.parse(melhor.criado_em))) { melhor = a; pontos = p; }
    });
    return pontos >= 2 ? { tipo: "sugerida", avaria: melhor } : { tipo: null, avaria: null };
  }

  /* intervenções ligadas (confirmadas ou pelo pedido) a uma avaria: para o bloco na ficha da avaria */
  function daAvaria(avaria, interv, refs) {
    const R = {}; R[avaria.id] = (refs || {})[avaria.id];
    return (interv || []).filter(function (i) {
      if (i.estacao !== avaria.estacao) return false;
      const l = ligacao(i, [avaria], R);
      return (l.tipo === "confirmada" || l.tipo === "pedido") && l.avaria && l.avaria.id === avaria.id;
    });
  }

  function filtrar(L, f, ligs) {
    return (L || []).filter(function (i) {
      if (f === "acompanhar") return aAcompanhar(i);
      if (f === "avaria") { const l = ligs[i.id]; return !!(l && (l.tipo === "confirmada" || l.tipo === "pedido")); }
      if (f === "sem") { const l = ligs[i.id]; return !(l && (l.tipo === "confirmada" || l.tipo === "pedido")); }
      return true;
    }).sort(function (a, b) { return String(b.ultimo_em).localeCompare(String(a.ultimo_em)); });
  }

  /* duração legível entre o início e o fim («2 h 15 min», «3 dias») */
  function duracao(de, ate) {
    const m = Math.round((Date.parse(ate) - Date.parse(de)) / 60000);
    if (isNaN(m) || m < 0) return "";
    if (m < 60) return m + " min";
    if (m < 48 * 60) { const h = Math.floor(m / 60), r = m % 60; return h + " h" + (r ? " " + r + " min" : ""); }
    return Math.round(m / 1440) + " dias";
  }

  const api = { ESTADOS, estado, aAcompanhar, numerosDe, raizes, parecenca, ligacao, daAvaria, filtrar, duracao };
  if (typeof module !== "undefined") module.exports = api; else raiz.REPSOL_MANUT = api;
})(this);
