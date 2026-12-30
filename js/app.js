import * as C from './calculos.js';
import { nuvem, demonstracao, SemLogin } from './dados.js';

const PESSOAS = ['Rafael', 'Thayná'], CASA = 'Casa'; // Casa: os dois juntos
const FORMAS = { pix: 'Pix', debito: 'Débito', dinheiro: 'Dinheiro', vale: 'Vale-presente' };
const TIPOS = ['Salário', 'Adiantamento', 'Vale-presente', 'Outro'];
const MOVS = { guardei: 'Guardei', retirei: 'Retirei', saldo: 'Atualizar saldo' };
const CORES = { '#6B2FA0': 'Roxo', '#1D3F94': 'Azul', '#1C6B45': 'Verde', '#A33A12': 'Laranja', '#9B1C31': 'Vermelho', '#2B2F3A': 'Preto' };
// Do azul-escuro ao cinza, alternando claro e escuro para fatias vizinhas não se confundirem.
const TONS = ['#25327A', '#8C9EEB', '#3F51B6', '#A9B4C6', '#56657F', '#C3CCDA'];
const MENU = { mes: 'Mês', gastos: 'Gastos', lancar: 'Lançar', cartoes: 'Cartões', guardado: 'Guardado' };
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const svg = (p, t = 22) => `<svg aria-hidden="true" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const I = {
  mes: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  gastos: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  menos: '<path d="M5 12h14"/>',
  cartoes: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  guardado: '<path d="M4 10c0-3 3.500-5 8-5s8 2 8 5v4c0 3-3.500 5-8 5s-8-2-8-5zM4 10c0 3 3.500 5 8 5s8-2 8-5"/>',
  nota: '<path d="M5 3h14v18l-2.300-1.500L14.300 21 12 19.500 9.700 21l-2.400-1.500L5 21zM9 8h6M9 12h6"/>',
  aberto: '<rect x="4" y="11" width="13" height="9" rx="2"/><path d="M13 11V7.500a3.500 3.500 0 017 0V9"/>',
  volta: '<path d="M15 5l-7 7 7 7"/>',
  vai: '<path d="M9 5l7 7-7 7"/>',
  lixo: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
};

const hoje = () => C.hojeIso();
let loja = nuvem, tudo = null, db = null, pessoa = null, ocupado = false;
const S = { tela: 'mes', mes: C.mesDe(hoje()), aberta: null, fatura: null, conta: null, filtro: 'todos', visao: 'lista', fatia: null, busca: '', usuario: '', senhaNova: false, editCartao: null, editConta: null, pagar: null, cancelar: null, render: null, rolar: null };
let F = formNovo();

function formNovo(tipo = 'gasto') {
  return { tipo, id: null, valor: '', desc: '', forma: null, n: 1, pagas: 0, primeira: null, cat: null, sub: null, data: hoje(), entrada: 'Salário', conta: null, mov: 'guardei', aporte: '', quem: null, rec: false, fim: null };
}
const acha = (t, id) => db[t].find((x) => x.id === id);
const nome = (t, id, vazio = 'Sem categoria') => acha(t, id)?.nome ?? vazio;
const bolinha = (p, grande = '') => `<span class="pessoa ${{ 'Thayná': 'T', Casa: 'C' }[p] || ''} ${grande}" role="img" aria-label="${esc(p)}">${esc(p[0])}</span>`;
const formaDe = (g) => (g.forma === 'cartao' ? nome('cartoes', g.cartao_id, 'Cartão') + (g.recorrente ? ', recorrente' : g.parcelas > 1 ? `, ${g.parcelas}x` : '') : FORMAS[g.forma]);
const catDe = (g) => nome('categorias', g.categoria_id) + (acha('subcategorias', g.subcategoria_id) ? ', ' + nome('subcategorias', g.subcategoria_id) : '');
const dataCurta = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const inicial = (s) => s[0].toUpperCase() + s.slice(1);
const opcoes = (lista, atual, acao) => lista.map(([v, t]) => `<button type="button" data-a="${acao}" data-v="${esc(v)}" aria-pressed="${v === atual}">${esc(t)}</button>`).join('');
const IGNORA = 'nossacasa.ignorados';
const ignorados = () => { try { return new Set(JSON.parse(localStorage.getItem(IGNORA)) || []); } catch { return new Set(); } };
const vazio = (txt, acao = '') => `<div class="vazio pilha"><p>${txt}</p>${acao}</div>`;

function avisar(txt, erro = false) {
  const a = $('#aviso');
  a.textContent = txt;
  a.className = erro ? 'erro' : '';
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => { a.textContent = ''; }, erro ? 6000 : 3000);
}

// ---------- partes reaproveitadas ----------
// Faixa azul do topo: título em cápsula, quem está usando e, nas telas por mês, a troca de mês.
function topo(titulo, { mes = false, volta = '', quem = null } = {}) {
  const esq = volta ? `<a class="icone" href="#${volta}" aria-label="Voltar para ${MENU[volta]}">${svg(I.volta)}</a>` : '<span></span>';
  const dir = quem ? bolinha(quem, 'grande') : `<button data-a="trocar" aria-label="Mostrando ${pessoa}. Trocar">${bolinha(pessoa, 'grande')}</button>`;
  return `<header class="topo"><div class="faixa">${esq}<h1>${titulo}</h1>${dir}</div>${mes ? `<div class="meses"><button class="icone" data-a="mes" data-v="-1" aria-label="Mês anterior">${svg(I.volta)}</button><span>${inicial(C.nomeMes(S.mes, C.mesDe(hoje())))}</span><button class="icone" data-a="mes" data-v="1" aria-label="Próximo mês">${svg(I.vai)}</button></div>` : ''}</header>`;
}
const sigla = (n) => { const p = n.trim().split(/\s+/); return (p.length > 1 ? p[0][0] + p[1][0] : n.trim().slice(0, 2)).toUpperCase(); };
const dataMes = (iso) => `${iso.slice(8)}/${C.nomeMes(C.mesDe(iso)).slice(0, 3).toUpperCase()}.`;
const passo = (t, v, k) => `<div class="passo"><span>${t}</span><button type="button" data-a="passo" data-k="${k}" data-v="-1" aria-label="Diminuir ${t.toLowerCase()}">${svg(I.menos, 20)}</button><b>${v}</b><button type="button" data-a="passo" data-k="${k}" data-v="1" aria-label="Aumentar ${t.toLowerCase()}">${svg(I.mais, 20)}</button></div>`;
const progresso = (n, pagas) => `<div class="progresso"><span><i style="width:${(pagas / n) * 100}%"></i></span>${pagas}/${n}</div>`;
const textoFalta = (p, f) => `${p ? `${p} ${p === 1 ? 'paga' : 'pagas'}` : 'Nenhuma paga'}, ${f === 1 ? 'falta 1' : `faltam ${f}`}`;

// Mês da primeira fatura: parcelas já pagas contam para trás a partir da próxima fatura.
function primeiraFatura(cartao) {
  if (F.primeira != null) return F.primeira;
  return F.pagas ? C.faturasAbertas(db, cartao, hoje())[0].mes - F.pagas : C.faturaDaCompra(cartao, F.data || hoje());
}
function previa(cartao) {
  const total = C.lerValor(F.valor) || 0, ini = primeiraFatura(cartao), ref = C.mesDe(hoje());
  if (F.rec) return `<div class="p16" style="padding-top:0"><b>${C.reais(total)} todo mês</b><div class="apoio">A partir da fatura de ${C.nomeMes(ini, ref)}${F.fim == null ? ', até você cancelar' : `, última cobrança em ${C.nomeMes(F.fim, ref)}`}.</div></div>`;
  const ps = C.parcelasDe({ valor: total / 100, parcelas: F.n, primeira_fatura: C.mesIso(ini) });
  const pagas = Math.min(F.pagas, F.n), de = ini + pagas, ate = ini + F.n - 1;
  let txt = `Faltam ${F.n - pagas}, de ${C.nomeMes(de, ate)} a ${C.nomeMes(ate, ref)}`;
  if (F.n === 1) txt = `Na fatura de ${C.nomeMes(ini, ref)}`;
  else if (de > ate) txt = 'Todas pagas';
  else if (de === ate) txt = `Falta 1, em ${C.nomeMes(ate, ref)}`;
  return `<div class="p16" style="padding-top:0">${F.n > 1 ? progresso(F.n, pagas) : ''}<b>${F.n === 1 ? `${C.reais(total)} à vista` : `${F.n}x de ${C.reais(ps[F.n - 1].valor)}`}</b><div class="apoio">${txt}</div></div>`;
}
// Fatura mais nova em aberto do cartão do recorrente: é dela em diante que ele ainda cobra.
const faturaAberta = (g) => { const c = acha('cartoes', g.cartao_id); return c ? C.faturasAbertas(db, c, hoje()).at(-1).mes : C.mesDe(g.primeira_fatura); };
const recorrentesVivos = () => db.gastos.filter((g) => g.recorrente && (g.fim == null || g.fim >= faturaAberta(g))).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
function linhaRecorrente(g) {
  const h = hoje(), m = Math.max(faturaAberta(g), C.mesDe(g.primeira_fatura)), meses = [m - 1, m, m + 1].filter((k) => k >= C.mesDe(g.primeira_fatura)), c = acha('cartoes', g.cartao_id);
  const quando = g.fim == null ? `Próxima: fatura de ${C.nomeMes(m)}${c ? `, vence ${dataCurta(C.vencimento(c, m))}` : ''}` : `Cancelado, última cobrança em ${C.nomeMes(g.fim, C.mesDe(h))}`;
  return `<div style="border-bottom:1px solid var(--linha)"><button class="linha" style="border:0;padding-bottom:0" data-a="editGasto" data-v="${g.id}">${bolinha(g.pessoa)}<span class="meio"><b class="forte">${esc(g.descricao)}</b><br><span class="menor apoio">${esc(catDe(g))}</span></span><span class="direita"><b class="forte">${C.reais(C.cent(g.valor))}</b><br><span class="menor apoio">${esc(nome('cartoes', g.cartao_id))}</span></span></button>
  <div class="entre" style="padding-left:42px"><span class="menor apoio">${quando}</span><button class="link" data-a="${g.fim == null ? 'cancelarRec' : 'reativar'}" data-v="${g.id}" aria-label="${g.fim == null ? 'Cancelar' : 'Reativar'} ${esc(g.descricao)}">${g.fim == null ? 'Cancelar' : 'Reativar'}</button></div>
  ${S.cancelar === g.id ? `<form data-s="cancelar" class="pilha" style="padding:4px 0 16px 42px"><label class="campo"><span>Última fatura com a cobrança</span><select name="fim">${meses.map((k) => `<option value="${k}" ${k === m ? 'selected' : ''}>${inicial(C.nomeMes(k))} de ${Math.floor(k / 12)}</option>`).join('')}</select></label><p class="apoio menor">Depois dela, o valor não aparece mais. Lembre de cancelar também com a empresa.</p><button class="botao">Cancelar recorrência</button><button type="button" class="link" data-a="fechaForm">Voltar</button></form>` : ''}</div>`;
}

// Avisos no topo do Resumo: o app calcula sozinho o que merece atenção hoje.
function avisos() {
  const h = hoje(), fora = ignorados(), lista = C.avisos(db, h).filter((a) => !fora.has(a.chave)).slice(0, 4);
  if (!lista.length) return '';
  const quando = (a) => (a.dias < 0 ? `venceu em ${dataCurta(a.vence)} e não tem pagamento registrado` : a.dias === 0 ? 'vence hoje' : a.dias === 1 ? 'vence amanhã' : `vence em ${a.dias} dias, ${dataCurta(a.vence)}`);
  const um = (a) => {
    const [txt, botoes] = {
      fatura: () => [`Fatura de ${C.nomeMes(a.mes, C.mesDe(h))} do ${esc(a.cartao.nome)} ${quando(a)}: <b>${C.reais(a.valor)}</b>.`, `<button class="link" data-a="avisoPagar" data-v="${a.cartao.id}:${a.mes}">Pagar fatura</button>`],
      repetido: () => [`<b>${esc(a.gasto.descricao)}</b>, ${C.reais(C.cent(a.gasto.valor))} em ${dataCurta(a.gasto.data)}, foi lançado duas vezes${a.gasto.pessoa !== a.outro.pessoa ? ` (${esc(a.outro.pessoa)} e ${esc(a.gasto.pessoa)})` : ''}. Pode ser repetido.`, `<button class="link" data-a="editGasto" data-v="${a.gasto.id}">Ver lançamento</button><button class="link" data-a="ignorar" data-v="${a.chave}">Não é repetido</button>`],
      categoria: () => [`<b>${esc(nome('categorias', a.id))}</b> está em ${C.reais(a.valor)} neste mês, ${Math.round((a.valor / Math.max(1, a.media) - 1) * 100)}% acima da média dos últimos ${a.meses} meses (${C.reais(a.media)}).`, `<button class="link" data-a="avisoCat" data-v="${a.id}">Ver no gráfico</button><button class="link" data-a="ignorar" data-v="${a.chave}">Entendi</button>`],
    }[a.tipo]();
    return `<div class="cartao-branco p16 alerta ${a.tipo === 'fatura' && a.dias < 0 ? 'atrasada' : ''}"><p>${txt}</p><div class="acoes">${botoes}</div></div>`;
  };
  return `<section class="solta" aria-label="Avisos">${lista.map(um).join('')}</section>`;
}

// Entradas e saídas dos últimos meses até o da tela; começa no primeiro mês com lançamento.
function entradasSaidas() {
  const ks = Array.from({ length: 6 }, (_, i) => S.mes - 5 + i).map((k) => { const r = C.resumoMes(db, k); return { k, entrou: r.entrou, saiu: r.saiu, sobra: C.sobraDoMes(tudo, pessoa, k, hoje()).valor }; });
  while (ks.length && !ks[0].entrou && !ks[0].saiu && !ks[0].sobra) ks.shift();
  if (ks.length < 2) return '';
  const maior = Math.max(1, ...ks.map((x) => Math.max(x.entrou, x.saiu))), curto = (v) => (v < 0 ? '−' : '') + (Math.abs(v) >= 100000 ? (Math.abs(v) / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : Math.round(Math.abs(v) / 100).toLocaleString('pt-BR'));
  return `<section style="gap:12px"><h2>Entradas e saídas</h2><div class="legenda"><span><i style="background:${TONS[0]}"></i>Entrou</span><span><i style="background:${TONS[3]}"></i>Saiu</span></div>
    <div class="duplas">${ks.map((x) => `<button data-a="irMes" data-v="${x.k}" aria-pressed="${x.k === S.mes}" aria-label="${inicial(C.nomeMes(x.k))}: entrou ${C.reais(x.entrou)}, saiu ${C.reais(x.saiu)}, sobra ${C.reais(x.sobra)}" title="Entrou ${C.reais(x.entrou)}, saiu ${C.reais(x.saiu)}"><span class="par"><i style="height:${(x.entrou / maior) * 100}%;background:${TONS[0]}"></i><i style="height:${(x.saiu / maior) * 100}%;background:${TONS[3]}"></i></span><span class="apoio">${C.nomeMes(x.k).slice(0, 3)}</span><b class="${x.sobra < 0 ? 'negativo' : ''}">${curto(x.sobra)}</b></button>`).join('')}</div>
    <p class="apoio menor">Embaixo de cada mês, a sobra em reais: o saldo em conta no fim dele. Toque em um mês para ver o resumo dele.</p></section>`;
}

// x: item de uma fatura (mostra a parcela); sem x: lançamento inteiro.
const linhaGasto = (g, x) => `<button class="linha" data-a="editGasto" data-v="${g.id}">${bolinha(g.pessoa)}<span class="meio"><b class="forte">${esc(g.descricao)}</b><br><span class="menor apoio">${esc(catDe(g))}</span></span><span class="direita"><b class="forte">${C.reais(x ? x.valor : C.cent(g.valor))}</b><br><span class="menor apoio">${esc(x ? (g.parcelas > 1 ? `${x.parcela} de ${g.parcelas}` : g.recorrente ? 'Recorrente' : 'À vista') : formaDe(g))}</span></span></button>`;
const linhaEntrada = (e) => `<button class="linha" data-a="editEntrada" data-v="${e.id}">${bolinha(e.pessoa)}<span class="meio"><b class="forte">${esc(e.tipo)}</b>${e.descricao ? `<br><span class="menor apoio">${esc(e.descricao)}</span>` : ''}</span><span class="direita"><b class="forte" style="color:var(--azul)">+ ${C.reais(C.cent(e.valor))}</b><br><span class="menor apoio">${dataCurta(e.data)}</span></span></button>`;

function resumo() {
  const h = hoje(), colunas = pessoa === CASA ? [...PESSOAS, CASA] : [pessoa], v = colunas.map((p) => C.saldos(tudo, p, h, S.mes)), n = (c) => C.reais(c).slice(3);
  const linhas = { guardado: 'Caixinhas', corrente: 'Saldo em conta', fatura: 'Cartão de crédito', vale: 'Vale-presente' };
  const doCasal = pessoa === CASA && ['guardado', 'corrente'].some((k) => v[2][k] !== v[0][k] + v[1][k]);
  return `<section><table class="resumo"><caption>Em reais</caption>${pessoa === CASA ? `<thead><tr><td></td>${colunas.map((p) => `<th scope="col">${p}</th>`).join('')}</tr></thead>` : ''}
    <tbody>${Object.entries(linhas).map(([k, t]) => `<tr><th scope="row">${t}</th>${v.map((x, i) => `<td>${i === v.length - 1 ? `<b>${n(x[k])}</b>` : n(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="apoio menor">Cartão de crédito é o que falta pagar das faturas que vencem em ${C.nomeMes(S.mes, C.mesDe(h))}. Os outros saldos são de hoje.${doCasal ? ' A coluna Casa também inclui as contas do casal.' : ''}</p></section>`;
}

// Rosca das despesas do mês: por categoria ou, dentro de uma, por subcategoria.
// Acima de seis partes, as menores dividem a última fatia; a lista mostra todas.
function graficoGastos() {
  const mes = C.resumoMes(db, S.mes), cat = mes.categorias.find((c) => c.id === S.fatia), total = cat ? cat.valor : mes.saiu;
  if (!total) return vazio(`Nenhuma despesa em ${C.nomeMes(S.mes, C.mesDe(hoje()))}. Compras no cartão aparecem no mês em que a fatura vence.`);
  const porcento = (v, t) => { const n = (v / t) * 100; return n < 0.1 ? '<0,1%' : n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'; };
  const partes = (cat ? cat.subs : mes.categorias).map((x, i, l) => ({ ...x, nome: cat ? nome('subcategorias', x.id, 'Sem subcategoria') : nome('categorias', x.id), cor: TONS[l.length > 6 ? Math.min(i, 5) : i] }));
  const fatias = partes.length > 6 ? [...partes.slice(0, 5), { nome: 'Outras', valor: partes.slice(5).reduce((a, x) => a + x.valor, 0), cor: TONS[5] }] : partes;
  let inicio = 0;
  const arcos = fatias.map((x) => {
    const t = (x.valor / total) * 100, vao = fatias.length > 1 ? 0.6 : 0, arco = `<circle cx="60" cy="60" r="48" pathLength="100" stroke="${x.cor}" stroke-dasharray="${Math.max(0.4, t - vao)} 100" stroke-dashoffset="${-inicio}" ${!cat && x.id ? `data-a="fatia" data-v="${x.id}" style="cursor:pointer"` : ''}><title>${esc(x.nome)}: ${C.reais(x.valor)}, ${porcento(x.valor, total)}</title></circle>`;
    inicio += t;
    return arco;
  }).join('');
  const linha = (x) => {
    const dentro = `<i class="cor" style="background:${x.cor}"></i><span class="meio"><span class="entre"><b class="forte">${esc(x.nome)}</b><b class="forte">${C.reais(x.valor)}</b></span><span class="parte"><span><i style="width:${(x.valor / total) * 100}%;background:${x.cor}"></i></span>${porcento(x.valor, total)}</span></span>`;
    return cat || !x.id ? `<div class="linha">${dentro}</div>` : `<button class="linha" data-a="fatia" data-v="${x.id}" aria-label="${esc(x.nome)}, ${C.reais(x.valor)}, ${porcento(x.valor, total)}. Ver subcategorias">${dentro}<span class="apoio">${svg(I.vai, 18)}</span></button>`;
  };
  return `<section>${cat ? `<button class="link" style="align-self:flex-start;margin:-8px 0 -4px -6px" data-a="fatia" data-v="">${svg(I.volta, 20)}Todas as categorias</button>` : ''}
    <div class="rosca"><svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke-width="15" transform="rotate(-90 60 60)">${arcos}</g></svg>
    <div><span class="apoio menor">${cat ? esc(nome('categorias', cat.id)) : 'Total'}</span><b>${C.reais(total)}</b>${cat ? `<span class="apoio menor">${porcento(total, mes.saiu)} do mês</span>` : ''}</div></div></section>
    <section style="gap:0"><h2>${cat ? 'Subcategorias' : 'Categorias'}</h2>${partes.map(linha).join('')}${cat ? '' : '<p class="apoio menor" style="padding-top:12px">Toque em uma categoria para ver as subcategorias. Compras no cartão contam no mês em que a fatura vence; parceladas, só a parcela.</p>'}</section>`;
}

function listaGastos() {
  const limpa = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), q = limpa(S.busca.trim());
  const tudo = [
    ...db.gastos.map((g) => (g.recorrente ? C.cobrancaNoMes(db, g, S.mes, hoje()) : g)).filter(Boolean).map((g) => ({ x: g, html: linhaGasto, txt: `${g.descricao} ${catDe(g)} ${formaDe(g)} ${g.pessoa}` })),
    ...db.entradas.map((e) => ({ x: e, html: linhaEntrada, txt: `${e.tipo} ${e.descricao} ${e.pessoa}` })),
  ].filter((l) => C.mesDe(l.x.data) === S.mes && limpa(l.txt).includes(q))
    .sort((a, b) => b.x.data.localeCompare(a.x.data) || String(b.x.criado_em).localeCompare(String(a.x.criado_em)));
  if (!tudo.length) return vazio(q ? 'Nada encontrado neste mês.' : 'Nenhum lançamento neste mês.', q ? '' : '<a class="link" href="#lancar">Lançar um gasto</a>');
  const dias = new Map();
  for (const l of tudo) dias.set(l.x.data, [...(dias.get(l.x.data) || []), l]);
  const titulo = (d) => (d === hoje() ? 'Hoje' : `${inicial(new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', ''))}, ${Number(d.slice(8))}`);
  return [...dias].map(([d, ls]) => `<section style="gap:0"><h2>${titulo(d)}</h2>${ls.map((l) => l.html(l.x)).join('')}</section>`).join('');
}

function formCartao(sempre = false) {
  const e = S.editCartao ?? (sempre ? { cor: '#6B2FA0' } : null);
  if (!e) {
    return `<section style="gap:0"><h2>Meus cartões</h2>${db.cartoes.map((c) => `<button class="linha" data-a="editCartao" data-v="${c.id}"><span class="meio forte">${esc(c.nome)}</span><span class="menor apoio">Fecha dia ${c.fecha}, vence dia ${c.vence}</span></button>`).join('')}<button class="link" data-a="novoCartao">Cadastrar cartão</button></section>`;
  }
  return `<form data-s="cartao" class="cartao-branco p16 pilha" style="gap:16px"><h2>${e.id ? 'Editar cartão' : 'Novo cartão'}</h2>
    <label class="campo"><span>Nome</span><input name="nome" maxlength="60" autocomplete="off" value="${esc(e.nome)}" required></label>
    <div class="dupla"><label class="campo"><span>Dia que fecha</span><input name="fecha" type="number" inputmode="numeric" min="1" max="31" value="${esc(e.fecha)}" required></label>
    <label class="campo"><span>Dia que vence</span><input name="vence" type="number" inputmode="numeric" min="1" max="31" value="${esc(e.vence)}" required></label></div>
    <div class="campo"><span>Cor</span><div class="opcoes cores">${Object.entries(CORES).map(([c, n]) => `<button type="button" style="background:${c}" data-a="cor" data-v="${c}" aria-label="${n}" aria-pressed="${e.cor === c}"></button>`).join('')}</div></div>
    <button class="botao">Salvar cartão</button>
    ${e.id ? '<button type="button" class="botao apagar" data-a="apagarCartao">Excluir cartão</button>' : ''}
    ${db.cartoes.length ? '<button type="button" class="link" data-a="fechaForm">Cancelar</button>' : ''}</form>`;
}
function formPagar() {
  const p = S.pagar, saldo = pessoa === CASA ? '' : `<p class="apoio">Saldo em conta hoje: ${C.reais(C.saldoEmConta(tudo, pessoa, hoje()).saldo)}</p>`;
  const deQuem = p.pessoa || (pessoa === CASA ? null : pessoa), dividida = new Set(C.faturaDe(tudo, p.cartao_id, p.mes).map((x) => x.g.pessoa)).size > 1;
  return `<form data-s="pagar" class="cartao-branco p16 pilha" style="gap:16px"><h2>${p.id ? 'Editar pagamento' : 'Pagar fatura'} de ${C.nomeMes(p.mes)}</h2>${saldo}
    ${dividida ? '<p class="apoio">Esta fatura tem compras dos dois. O valor abaixo é da fatura inteira.</p>' : ''}
    <label class="campo"><span>Valor pago</span><input name="valor" inputmode="decimal" autocomplete="off" value="${esc(p.valor)}" required></label>
    <label class="campo"><span>O que foi pago</span><select name="quita"><option value="1">A fatura toda</option><option value="0" ${p.quita === false ? 'selected' : ''}>Só uma parte</option></select></label>
    ${p.id || pessoa === CASA ? `<label class="campo"><span>Saiu da conta de</span><select name="pessoa" required>${deQuem ? '' : '<option value="">Escolha</option>'}${PESSOAS.map((x) => `<option ${x === deQuem ? 'selected' : ''}>${x}</option>`).join('')}</select></label>` : ''}
    <label class="campo"><span>Data do pagamento</span><input name="data" type="date" value="${p.data}" required></label>
    <button class="botao">Salvar pagamento</button>${p.id ? '<button type="button" class="botao apagar" data-a="apagarPag">Excluir pagamento</button>' : ''}
    <button type="button" class="link" data-a="fechaForm">Cancelar</button></form>`;
}
// Fatura já paga: abre e mostra as compras que estavam nela e se o valor pago bate com elas.
function faturaPaga(f) {
  const id = `paga:${f.cartao_id}:${f.mes}`, aberta = S.fatura === id, ref = C.mesDe(hoje()), dif = f.pago - f.total;
  const outra = pessoa === CASA ? [] : f.itens.filter((x) => x.g.pessoa !== pessoa), fora = f.itens.filter((x) => x.fora), soma = (l) => l.reduce((a, x) => a + x.valor, 0);
  const item = (x) => (outra.includes(x) ? linhaGasto(x.g, x).replace(/^<button class="linha"[^>]*>/, '<div class="linha">').replace(/<\/button>$/, '</div>') : linhaGasto(x.g, x));
  const notas = [
    outra.length && `${C.reais(soma(outra))} são de ${esc(outra[0].g.pessoa)}. Esse valor foi pago junto, mas não entra no "Saiu" de ${esc(pessoa)}.`,
    fora.length && `${C.reais(soma(fora))} foram lançados no app depois do vencimento e não entram no "Saiu" do mês: ${fora.map((x) => esc(x.g.descricao)).join(', ')}.`,
    dif > 0 && `Foram pagos ${C.reais(dif)} a mais do que as compras lançadas. Pode faltar lançar alguma compra.`,
    dif < 0 && f.quitada && `As compras lançadas somam ${C.reais(-dif)} a mais do que foi pago.`,
  ].filter(Boolean);
  return `<div><button class="linha" data-a="fatura" data-v="${id}" aria-expanded="${aberta}"><span class="meio"><b class="forte">${esc(tudo.cartoes.find((c) => c.id === f.cartao_id)?.nome ?? 'Cartão')}, ${C.nomeMes(f.mes, ref)}</b><br><span class="menor apoio">${f.quitada ? 'Paga' : 'Paga em parte'} em ${dataCurta(f.data)}. <span style="color:var(--azul)">${aberta ? 'Fechar' : 'Ver compras'}</span></span></span><b class="forte">${C.reais(f.pago)}</b></button>
    ${aberta ? `<div class="dentro">${f.itens.length ? `<div>${f.itens.map(item).join('')}</div>` : '<p class="apoio">Nenhuma compra lançada nesta fatura.</p>'}
      <div class="entre"><span>Compras lançadas</span><b>${C.reais(f.total)}</b></div><div class="entre"><span>Valor pago</span><b>${C.reais(f.pago)}</b></div>
      ${notas.map((n) => `<p class="apoio menor">${n}</p>`).join('')}
      ${f.pagamentos.map((p) => `<button class="link" style="align-self:flex-start" data-a="editPag" data-v="${p.id}">Editar pagamento${f.pagamentos.length > 1 ? ` de ${dataCurta(p.data)}, ${C.reais(C.cent(p.valor))}` : ''}</button>`).join('')}</div>` : ''}</div>`;
}
function linhaExtrato(l) {
  const x = l.x, [texto, acao] = {
    entrada: () => [x.tipo + (x.descricao ? `, ${x.descricao}` : ''), 'editEntrada'], gasto: () => [x.descricao, 'editGasto'],
    pagamento: () => [`Fatura ${tudo.cartoes.find((c) => c.id === x.cartao_id)?.nome ?? ''} de ${C.nomeMes(x.mes, C.mesDe(hoje()))}`, 'editPag'],
    movimento: () => [`${x.tipo === 'retirei' ? 'Retirado de' : 'Guardado em'} ${tudo.contas.find((c) => c.id === x.conta_id)?.nome ?? 'conta'}`, 'editMov'],
  }[l.tipo]();
  return `<button class="linha" data-a="${acao}" data-v="${x.id}"><span class="meio">${esc(texto)}<br><span class="menor apoio">${dataCurta(l.data)}</span></span><span class="direita forte" ${l.valor > 0 ? 'style="color:var(--azul)"' : ''}>${l.valor > 0 ? '+' : '-'} ${C.reais(Math.abs(l.valor))}</span></button>`;
}
function formConta(sempre = false) {
  const e = S.editConta ?? (sempre ? {} : null);
  if (!e) return '<button class="link" data-a="novaConta">Cadastrar conta</button>';
  return `<form data-s="conta" class="cartao-branco p16 pilha" style="gap:16px"><h2>${e.id ? 'Editar conta' : 'Nova conta'}</h2>
    <label class="campo"><span>Nome</span><input name="nome" maxlength="60" autocomplete="off" placeholder="Caixinha, poupança" value="${esc(e.nome)}" required></label>
    <label class="campo"><span>Tipo</span><select name="tipo"><option value="guardado">Guardado (caixinha, poupança, investimento)</option><option value="corrente" ${e.tipo === 'corrente' ? 'selected' : ''}>Conta corrente (dia a dia)</option></select></label>
    <label class="campo"><span>Quanto rende (opcional)</span><input name="rende" maxlength="60" autocomplete="off" placeholder="100% do CDI" value="${esc(e.rende)}"></label>
    <label class="campo"><span>De quem é</span><select name="dono">${['Casal', ...PESSOAS].map((p) => `<option ${p === (e.dono ?? (pessoa === CASA ? 'Casal' : pessoa)) ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
    ${e.id ? '' : '<label class="campo"><span>Saldo de hoje</span><input name="saldo" inputmode="decimal" autocomplete="off" placeholder="0,00" required></label>'}
    <button class="botao">Salvar conta</button>
    ${e.id ? '<button type="button" class="botao apagar" data-a="apagarConta">Excluir conta</button>' : ''}
    ${db.contas.length ? '<button type="button" class="link" data-a="fechaForm">Cancelar</button>' : ''}</form>`;
}

// ---------- telas ----------
const telas = {
  login: () => `<main class="sobrio"><h1>Nossa Casa</h1><p class="apoio">Finanças da casa</p>
    <form data-s="entrar">
    <label class="campo"><span>Usuário</span><input name="usuario" autocomplete="username" autocapitalize="none" value="${esc(S.usuario)}" required></label>
    <label class="campo"><span>Senha</span><input name="senha" type="password" autocomplete="current-password" required></label>
    <button class="botao">Entrar</button></form>
    <div class="rodape"><button class="discreto" data-a="exemplo">Ver com dados de exemplo</button></div></main>`,

  quem: () => `<main class="sobrio"><h1>Quem está usando?</h1><p class="apoio">Cada nome mostra só o que é da pessoa. Casa soma os dois. Para trocar depois, toque na inicial na tela do mês.</p>
    <div class="escolha">${PESSOAS.map((p) => `<button data-a="quem" data-v="${p}"><span>${p}</span>${svg(I.vai, 20)}</button>`).join('')}<button data-a="quem" data-v="${CASA}"><span>Casa</span>${svg(I.vai, 20)}</button></div>
    ${S.senhaNova ? '<form data-s="senha"><label class="campo"><span>Nova senha</span><input name="senha" type="password" autocomplete="new-password" minlength="4" required></label><button class="botao">Trocar senha</button></form>' : ''}
    ${loja.demo ? '' : `<div class="rodape entre"><button class="discreto" data-a="senhaNova">${S.senhaNova ? 'Cancelar' : 'Trocar senha'}</button><button class="discreto" data-a="sair">Sair deste celular</button></div>`}</main>`,

  mes() {
    const m = S.mes, atual = C.mesDe(hoje()), r = C.resumoMes(db, m), maior = r.categorias[0]?.valor || 1;
    const s = C.sobraDoMes(tudo, pessoa, m, hoje()), guardou = s.guardou, sobra = s.valor, posto = Math.max(0, guardou), base = Math.max(r.entrou + Math.max(0, -guardou), r.saiu + posto) || 1;
    const rotulo = sobra < 0 && m <= atual ? 'Conta no negativo' : sobra < 0 ? (r.sobra < 0 ? 'Gastos acima do que entrou' : 'Guardado acima do que sobrou') : m === atual ? 'Sobra até agora' : m > atual ? 'Sobra prevista' : 'Sobrou';
    return `${topo('Resumo do mês', { mes: true })}<main>
    ${avisos()}${resumo()}
    <section style="gap:14px"><div><div class="apoio">${rotulo}</div><div class="numero">${C.reais(Math.abs(sobra))}</div></div>
    ${r.entrou || r.saiu || guardou ? `<div class="barra" style="display:flex" role="img" aria-label="Saiu ${C.reais(r.saiu)}${posto ? ` e ${C.reais(posto)} foram guardados` : ''}, de ${C.reais(r.entrou)} que entraram"><i style="border-radius:0;width:${(r.saiu / base) * 100}%"></i><i style="border-radius:0;background:#8C9EEB;width:${(posto / base) * 100}%"></i></div>` : ''}
    <div class="entre"><div><span class="apoio">Saiu</span> <b>${C.reais(r.saiu)}</b></div><div><span class="apoio">Entrou</span> <b>${C.reais(r.entrou)}</b></div></div>
    ${guardou ? `<div><span class="apoio">${guardou > 0 ? 'Foi para a caixinha' : 'Voltou da caixinha'}</span> <b>${C.reais(Math.abs(guardou))}</b></div>` : ''}
    ${[[s.anterior, `Já estava na conta em ${C.nomeMes(m - 1)}`], [s.aberto, 'Fatura do mês ainda não paga'], [s.outros, 'Outros pagamentos e ajustes']].filter(([v]) => v).map(([v, t]) => `<div class="entre"><span class="apoio">${t}</span><b>${v < 0 ? '−' : '+'} ${C.reais(Math.abs(v))}</b></div>`).join('')}
    <p class="apoio menor">${m > atual ? '' : m === atual ? 'A sobra é o saldo em conta de hoje. ' : 'A sobra é o saldo em conta no fim do mês. '}Compras no cartão entram no mês em que a fatura vence.${s.outros ? ' Outros pagamentos e ajustes: correção de saldo ou fatura paga com valor diferente das compras. Veja em Cartões, Faturas pagas.' : ''}</p></section>
    ${entradasSaidas()}
    <section style="gap:4px"><div class="entre"><h2>Para onde foi</h2><a class="link" href="#categorias">Editar categorias</a></div>
    ${r.categorias.map((c) => `<div class="categoria"><button data-a="abrir" data-v="${c.id}" aria-expanded="${S.aberta === c.id}"><span class="entre forte"><span>${esc(nome('categorias', c.id))}</span><span>${C.reais(c.valor)}</span></span><i style="width:${(c.valor / maior) * 100}%"></i></button>
      ${S.aberta === c.id ? `<div class="dentro apoio">${c.subs.map((s) => `<div class="entre"><span>${esc(nome('subcategorias', s.id, 'Sem subcategoria'))}</span><span>${C.reais(s.valor)}</span></div>`).join('')}</div>` : ''}</div>`).join('') || vazio('Nenhum gasto neste mês.', '<a class="link" href="#lancar">Lançar um gasto</a>')}</section>
    ${pessoa === CASA && r.pessoas.length ? `<section style="gap:12px"><h2>Quem gastou</h2>${r.pessoas.map((p) => `<div class="entre"><span style="display:flex;gap:10px;align-items:center">${bolinha(p.id)}${esc(p.id)}</span><b>${C.reais(p.valor)}</b></div>`).join('')}</section>` : ''}
    ${r.entradas.length ? `<section style="gap:0"><h2>O que entrou</h2>${r.entradas.map(linhaEntrada).join('')}</section>` : ''}</main>`;
  },

  gastos: () => `${topo('Gastos', { mes: true })}<main>
    <div class="abas">${opcoes([['lista', 'Lista'], ['grafico', 'Gráfico']], S.visao, 'visao')}</div>
    ${S.visao === 'grafico' ? graficoGastos() : `<div class="campo"><input type="search" data-i="busca" aria-label="Procurar lançamento" placeholder="Procurar por nome ou categoria" value="${esc(S.busca)}"></div>
    <div id="lista" class="pilha" style="gap:12px">${listaGastos()}</div>`}</main>`,

  lancar() {
    const quem = F.quem || pessoa, escolhe = F.tipo !== 'guardado' && (F.id || pessoa === CASA), cartao = acha('cartoes', F.forma), corrente = F.tipo === 'guardado' && acha('contas', F.conta)?.tipo === 'corrente';
    if (corrente) F.mov = 'saldo';
    const cats = db.categorias.map((c) => [c.id, c.nome]), subs = db.subcategorias.filter((s) => s.categoria_id === F.cat).map((s) => [s.id, s.nome]);
    const rotulo = F.tipo === 'gasto' ? (F.rec && cartao ? 'Valor por mês' : 'Valor total') : F.tipo === 'guardado' && F.mov === 'saldo' ? 'Saldo de hoje' : 'Valor';
    const partes = {
      gasto: () => `<label class="campo"><span class="rotulo">O que foi</span><input data-i="desc" maxlength="120" autocomplete="off" placeholder="Tênis, mercado, farmácia" value="${esc(F.desc)}"></label>
        <section><h2>Como pagou</h2><div class="opcoes">${opcoes([...db.cartoes.map((c) => [c.id, c.nome]), ...Object.entries(FORMAS)], F.forma, 'forma')}<button type="button" class="nova" data-a="novoCartao">Novo cartão</button></div></section>
        ${cartao ? `<div class="cartao-branco"><div class="p16 pilha">${F.id && F.rec ? '' : `<div class="opcoes">${opcoes([['uma', 'Compra'], ['rec', 'Recorrente']], F.rec ? 'rec' : 'uma', 'rec')}</div>`}${F.rec ? '' : passo('Parcelas', F.n, 'n') + (F.n > 1 ? passo('Já pagas', F.pagas, 'pagas') : '')}</div><div id="parcelas">${previa(cartao)}</div></div>` : ''}
        <section><h2>Categoria</h2><div class="opcoes">${opcoes(cats, F.cat, 'cat')}<a class="link" href="#categorias" style="padding:0 8px">Criar categoria</a></div></section>
        ${subs.length ? `<section><h2>Subcategoria</h2><div class="opcoes">${opcoes(subs, F.sub, 'sub')}</div></section>` : ''}`,
      entrada: () => `<section><h2>O que entrou</h2><div class="opcoes">${opcoes(TIPOS.map((t) => [t, t]), F.entrada, 'entrada')}</div></section>
        <label class="campo"><span class="rotulo">Observação (opcional)</span><input data-i="desc" maxlength="120" autocomplete="off" value="${esc(F.desc)}"></label>
        ${F.entrada === 'Vale-presente' ? '<p class="apoio">Soma ao saldo do vale-presente, separado do dinheiro do mês.</p>' : ''}`,
      guardado: () => `<section><h2>Conta</h2><div class="opcoes">${opcoes(db.contas.map((c) => [c.id, c.nome]), F.conta, 'conta')}<button type="button" class="nova" data-a="novaConta">Nova conta</button></div></section>
        ${corrente ? '<p class="apoio">Digite o saldo que aparece no banco. A partir dele, o app soma as entradas e desconta o que sair.</p>' : `<section><h2>O que aconteceu</h2><div class="opcoes">${opcoes(Object.entries(MOVS), F.mov, 'mov')}</div></section>
        ${F.mov === 'saldo' && !F.id ? `<label class="campo"><span class="rotulo">Quanto foi colocado desde a última vez (opcional)</span><input data-i="aporte" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(F.aporte)}"></label>` : ''}
        <p class="apoio">${{ guardei: 'Soma ao saldo da conta.', retirei: 'Desconta do saldo da conta.', saldo: 'Digite em cima o saldo que aparece no banco. Tirando o que foi colocado, o que sobrar é rendimento.' }[F.mov]}</p>`}`,
    };
    return `${topo(F.id ? 'Editar' : 'Lançar', { quem })}<main>
    ${F.id ? '' : `<div class="abas">${opcoes([['gasto', 'Gasto'], ['entrada', 'Entrada'], ['guardado', 'Guardado']], F.tipo, 'tipo')}</div>`}
    <form data-s="lancar" class="pilha" style="gap:20px" novalidate>
    <label class="campo" style="gap:2px"><span class="apoio">${rotulo}</span><span class="valorzao">R$<input data-i="valor" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(F.valor)}"></span></label>
    ${partes[F.tipo]()}
    ${escolhe ? `<section><h2>De quem é</h2><div class="opcoes">${opcoes(PESSOAS.map((p) => [p, p]), quem, 'deQuem')}</div></section>` : ''}
    <label class="campo"><span class="rotulo">Quando</span><input type="date" data-i="data" value="${esc(F.data)}"></label>
    ${F.id && F.rec ? '<p class="apoio">Se mudar o valor, o novo vale a partir da próxima fatura em aberto. Para parar a cobrança, use Cancelar em Cartões, Assinaturas e recorrentes.</p>' : ''}
    <button class="botao">Salvar</button>
    ${F.id ? '<button type="button" class="botao apagar" data-a="apagarLanc">Excluir</button><button type="button" class="link" data-a="cancelar">Cancelar</button>' : ''}</form></main>`;
  },

  cartoes() {
    const h = hoje();
    if (!db.cartoes.length) return `${topo('Cartões de crédito')}<main>${S.editCartao ? '' : vazio('Cadastre os cartões para acompanhar faturas e parcelas.')}${formCartao(true)}</main>`;
    const lista = db.cartoes.filter((c) => S.filtro === 'todos' || c.id === S.filtro);
    const compras = db.gastos.filter((g) => g.forma === 'cartao' && g.parcelas > 1 && lista.some((c) => c.id === g.cartao_id))
      .map((g) => ({ g, s: C.situacao(db, g) }))
      .filter((x) => x.s.falta.length).sort((a, b) => b.s.valorFalta - a.s.valorFalta);
    const por = new Map();
    for (const x of compras) for (const p of x.s.falta) por.set(p.mes, (por.get(p.mes) || 0) + p.valor);
    const ini = Math.min(...por.keys()), fim = Math.max(...por.keys()), maior = Math.max(...por.values());
    const meses = compras.length ? Array.from({ length: fim - ini + 1 }, (_, i) => [ini + i, por.get(ini + i) || 0]) : [];
    const fatura = (c, f) => {
      const id = `${c.id}:${f.mes}`, itens = C.faturaDe(db, c.id, f.mes), aberta = S.fatura === id, total = itens.reduce((a, x) => a + x.valor, 0), pagando = S.pagar && !S.pagar.id && S.pagar.cartao_id === c.id && S.pagar.mes === f.mes;
      const pago = total - f.valor;
      return `<div class="cartao-branco"><div class="p16"><div class="nome-cartao"><span class="sigla" style="background:${esc(c.cor)}" aria-hidden="true">${esc(sigla(c.nome))}</span><b>${esc(c.nome)}</b><button class="icone" data-a="fatura" data-v="${id}" aria-expanded="${aberta}" aria-label="Ver compras da fatura de ${esc(c.nome)}">${svg(I.nota, 24)}</button></div>
      <dl class="tres"><div><dt>Fatura</dt><dd>${inicial(C.nomeMes(f.mes))}</dd></div><div><dt>Fechamento</dt><dd>${dataMes(C.fechamento(c, f.mes))}</dd></div><div><dt>Vencimento</dt><dd>${dataMes(C.vencimento(c, f.mes))}</dd></div></dl>
      ${f.valor && pago > 0 ? `<div class="progresso"><span><i style="width:${(pago / total) * 100}%"></i></span>${Math.round((pago / total) * 100)}%</div>` : ''}
      <div class="entre total-fatura"><span>Fatura <span class="selo ${f.vencida ? 'vencida' : ''}">${svg(I.aberto, 18)}${f.vencida ? 'Vencida' : 'Aberta'}</span></span><b>${C.reais(f.valor)}</b></div></div>
      ${pagando ? formPagar() : f.valor ? `<div class="entre" style="padding:0 16px 14px"><span class="apoio menor">${f.valor < total ? `Faltam ${C.reais(f.valor)} de ${C.reais(total)}` : f.vencida ? 'Sem pagamento registrado' : ''}</span><button class="botao leve" data-a="pagar" data-v="${id}">Pagar fatura</button></div>` : ''}
      ${aberta ? `<div style="padding:2px 16px 12px">${itens.map((x) => linhaGasto(x.g, x)).join('') || '<p class="apoio" style="padding-top:12px">Nenhuma compra nesta fatura.</p>'}</div>` : ''}</div>`;
    };
    const ativos = recorrentesVivos().filter((g) => g.fim == null);
    const pagas = C.faturasPagas(tudo, db.pagamentos.filter((x) => lista.some((c) => c.id === x.cartao_id)));
    return `${topo('Cartões de crédito')}<main>${db.cartoes.length > 1 ? `<div class="abas">${opcoes([['todos', 'Todos'], ...db.cartoes.map((c) => [c.id, c.nome])], S.filtro, 'filtro')}</div>` : ''}
    <section class="solta"><h2>Faturas</h2>${lista.flatMap((c) => C.faturasAbertas(db, c, h).map((f) => fatura(c, f))).join('')}</section>
    ${S.pagar?.id ? formPagar() : ''}
    ${pagas.length ? `<section style="gap:0"><h2>Faturas pagas</h2>${pagas.map(faturaPaga).join('')}</section>` : ''}
    <a class="linha cartao-branco p16" style="border:0;color:inherit;text-decoration:none" href="#recorrentes"><span class="meio"><b class="forte">Assinaturas e recorrentes</b><br><span class="menor apoio">${ativos.length ? `${ativos.length === 1 ? '1 ativa' : ativos.length + ' ativas'}, ${C.reais(ativos.reduce((a, g) => a + C.cent(g.valor), 0))} por mês` : 'Academia, internet e outros gastos fixos'}</span></span><span class="apoio">${svg(I.vai)}</span></a>
    <section style="gap:12px"><div><h2>Parcelas que ainda faltam</h2><div class="numero medio">${C.reais(compras.reduce((a, x) => a + x.s.valorFalta, 0))}</div></div>
    ${meses.length ? `<div class="grafico">${meses.map(([m, v]) => `<div><b>${Math.round(v / 100).toLocaleString('pt-BR')}</b><i style="height:${(v / maior) * 84}px"></i><span class="apoio">${C.nomeMes(m).slice(0, 3)}</span></div>`).join('')}</div>` : ''}</section>
    ${compras.length ? `<section class="solta"><h2>Compras parceladas</h2>${compras.map(({ g, s }) => `<button class="cartao-branco" data-a="editGasto" data-v="${g.id}"><div class="p16" style="padding-bottom:12px"><div class="entre" style="font-size:16px;font-weight:700"><span>${esc(g.descricao)}</span><span>${C.reais(s.falta.at(-1).valor)} por mês</span></div><div class="entre menor apoio"><span>${esc(catDe(g))}</span><span>${esc(nome('cartoes', g.cartao_id))}</span></div></div>
      <div style="padding:0 16px">${progresso(g.parcelas, s.pagas)}</div><div class="p16 entre" style="padding-top:8px"><span>${textoFalta(s.pagas, s.falta.length)}</span><b>${C.reais(s.valorFalta)}</b></div></button>`).join('')}</section>` : ''}
    ${formCartao()}</main>`;
  },

  guardado() {
    const m = C.mesDe(hoje()), r = C.guardado(db, m), v = C.vale(db);
    const serie = Array.from({ length: 6 }, (_, i) => [m - 5 + i, C.guardado(db, m - 5 + i).total]), maior = Math.max(1, ...serie.map((x) => x[1]));
    const historico = (y, corrente) => `<div class="entre"><button class="link" style="color:inherit;font-weight:400" data-a="editMov" data-v="${y.id}" aria-label="Editar movimento de ${dataCurta(y.data)}">${dataCurta(y.data)} ${corrente ? 'Saldo' : y.inicial ? 'Saldo inicial' : { guardei: 'Guardou', retirei: 'Retirou', saldo: 'Rendeu' }[y.tipo]}</button><span style="display:flex;align-items:center">${C.reais(y.tipo === 'saldo' && !y.inicial && !corrente ? y.rendeu : C.cent(y.valor))}<button class="icone" data-a="apagarMov" data-v="${y.id}" aria-label="Excluir movimento de ${dataCurta(y.data)}">${svg(I.lixo, 18)}</button></span></div>`;
    const conta = (c) => {
      const corrente = C.ehCorrente(c), x = C.conta(db, c.id), aberta = S.conta === c.id, rendeu = x.historico.filter((y) => C.mesDe(y.data) === m).reduce((a, y) => a + y.rendeu, 0);
      const abre = `data-a="conta" data-v="${c.id}" aria-expanded="${aberta}"`, nome = `<b class="forte">${esc(c.nome)}</b><br><span class="menor apoio">${esc([c.rende, c.dono].filter(Boolean).join(', '))}</span>`;
      return `<div>${corrente ? `<button class="linha" ${abre}><span class="meio">${nome}</span><span class="direita"><b class="forte">${C.reais(x.saldo)}</b><br><span class="menor apoio">${x.historico.length ? 'em ' + dataCurta(x.historico.at(-1).data) : 'sem saldo'}</span></span></button>`
        : `<div class="linha"><button class="meio" style="text-align:left" ${abre}>${nome}</button><span class="direita"><b class="forte">${C.reais(x.saldo)}</b><br><button class="rendeu" data-a="render" data-v="${c.id}" aria-expanded="${S.render?.id === c.id}" aria-label="Atualizar rendimento de ${esc(c.nome)}">rendeu ${C.reais(rendeu)}</button></span></div>`}
      ${S.render?.id === c.id ? `<form data-s="render" class="pilha" style="gap:12px;padding:14px 0" novalidate><label class="campo"><span class="rotulo">Saldo que aparece no banco hoje</span><input data-r inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(S.render.valor)}"></label>
        <p id="rendimento" aria-live="polite">${previaRender()}</p><p class="apoio menor">Não mexe no saldo em conta. Se você guardou ou retirou dinheiro, lance isso antes, para não contar como rendimento.</p>
        <button class="botao">Salvar</button><button type="button" class="link" style="justify-content:center" data-a="fechaForm">Cancelar</button></form>` : ''}
      ${aberta ? `<div class="dentro" style="padding-top:10px"><div class="entre"><button class="link" data-a="atualizarSaldo" data-v="${c.id}">Atualizar saldo</button><button class="link" data-a="editConta" data-v="${c.id}">Editar conta</button></div>${x.historico.slice().reverse().map((y) => historico(y, corrente)).join('') || '<p class="apoio">Nenhum movimento ainda.</p>'}</div>` : ''}</div>`;
    };
    const guardadas = db.contas.filter((c) => !C.ehCorrente(c)), casal = db.contas.filter((c) => C.ehCorrente(c) && c.dono === 'Casal');
    const emConta = (p) => {
      const e = C.saldoEmConta(tudo, p, hoje()), aberta = S.conta === p;
      return `<div><button class="linha" data-a="conta" data-v="${p}" aria-expanded="${aberta}"><span class="meio"><b class="forte">${p}</b><br><span class="menor apoio">Ver extrato</span></span><b class="forte">${C.reais(e.saldo)}</b></button>
      ${aberta ? `<div style="padding:4px 0 14px 16px"><button class="link" data-a="corrigir" data-v="${p}">Corrigir saldo</button>${e.extrato.slice(0, 40).map(linhaExtrato).join('')}${e.desde ? `<div class="entre" style="padding:12px 0"><span>Saldo informado em ${dataCurta(e.desde)}</span><b class="forte">${C.reais(e.base)}</b></div>` : e.extrato.length ? '' : '<p class="apoio">Lance uma entrada ou corrija o saldo para começar.</p>'}${e.extrato.length > 40 ? '<p class="apoio menor" style="padding-top:8px">Mostrando os 40 mais recentes.</p>' : ''}</div>` : ''}</div>`;
    };
    return `${topo('Guardado')}<main>${guardadas.length ? `<section><div class="numero">${C.reais(r.total)}</div><p style="font-size:16px">Em ${C.nomeMes(m)}, ${pessoa === CASA ? `vocês ${r.guardou < 0 ? 'retiraram' : 'guardaram'}` : `você ${r.guardou < 0 ? 'retirou' : 'guardou'}`} <b>${C.reais(Math.abs(r.guardou))}</b> e o dinheiro rendeu <b>${C.reais(r.rendeu)}</b>.</p></section>
    <section><h2>Últimos seis meses</h2><div class="grafico guardado">${serie.map(([k, t]) => `<div><b>${(t / 100000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b><i style="height:${(Math.max(0, t) / maior) * 110}px"></i><span class="apoio">${C.nomeMes(k).slice(0, 3)}</span></div>`).join('')}</div><p class="apoio menor">Em milhares de reais.</p></section>
    <section style="gap:0"><h2>Onde está guardado</h2>${guardadas.map(conta).join('')}</section>` : S.editConta ? '' : vazio('Cadastre onde o dinheiro fica guardado para acompanhar saldo e rendimento.')}
    <section style="gap:0"><h2>Saldo em conta</h2>${(pessoa === CASA ? PESSOAS : [pessoa]).map(emConta).join('')}${casal.map(conta).join('')}<p class="apoio menor" style="padding-top:8px">Sobe com as entradas e desce com Pix, débito, dinheiro, faturas pagas e o que vai para a caixinha. Não entra no total guardado.</p></section>
    ${formConta()}
    <section class="cartao-branco p16"><div class="entre"><h2>Vale-presente</h2><b>${C.reais(v.saldo)}</b></div>${v.recebido ? `<div class="barra" style="height:12px;background:var(--linha)" role="img" aria-label="Restam ${C.reais(v.saldo)} de ${C.reais(v.recebido)}"><i style="background:var(--amarelo);width:${Math.max(0, (v.saldo / v.recebido) * 100)}%"></i></div>` : ''}<p class="apoio menor">${v.recebido ? `Restam ${C.reais(v.saldo)} dos ${C.reais(v.recebido)} recebidos. Não entra no total guardado.` : 'Para começar, lance uma entrada do tipo Vale-presente.'}</p></section></main>`;
  },

  recorrentes() {
    const lista = recorrentesVivos(), ativos = lista.filter((g) => g.fim == null), total = ativos.reduce((a, g) => a + C.cent(g.valor), 0);
    return `${topo('Recorrentes', { volta: 'cartoes' })}<main>
    <section><div class="apoio">Por mês</div><div class="numero">${C.reais(total)}</div><p>${ativos.length ? `${ativos.length === 1 ? 'Uma cobrança ativa' : ativos.length + ' cobranças ativas'}, ${C.reais(total * 12)} por ano.` : 'Nenhuma cobrança ativa.'}</p></section>
    ${lista.length ? `<section style="gap:0"><h2>Assinaturas e gastos fixos</h2>${lista.map(linhaRecorrente).join('')}</section>` : ''}
    <p class="apoio menor" style="padding:0 4px">Para incluir uma, lance um gasto no cartão e toque em Recorrente. Toque em uma cobrança para mudar o valor.</p>
    <button class="botao" data-a="novoRec">Lançar recorrente</button></main>`;
  },

  categorias() {
    const volta = S.volta || 'mes';
    const linhaSub = (s) => `<div class="entre"><span>${esc(s.nome)}</span><span style="display:flex"><button class="link" data-a="renomear" data-t="subcategorias" data-v="${s.id}" aria-label="Renomear ${esc(s.nome)}">Renomear</button><button class="icone" data-a="apagarCat" data-t="subcategorias" data-v="${s.id}" aria-label="Excluir ${esc(s.nome)}">${svg(I.lixo, 18)}</button></span></div>`;
    return `${topo('Categorias', { volta })}<main>
    <form data-s="categoria" class="emlinha cartao-branco p16"><input name="nome" aria-label="Nome da nova categoria" placeholder="Nova categoria" maxlength="60" autocomplete="off" required><button class="botao">Criar</button></form>
    <div class="cartao-branco p16" style="padding-block:2px">${db.categorias.map((c) => {
      const subs = db.subcategorias.filter((s) => s.categoria_id === c.id), aberta = S.aberta === c.id;
      return `<div class="categoria"><button data-a="abrir" data-v="${c.id}" aria-expanded="${aberta}"><span class="entre"><span class="forte" style="font-size:16px">${esc(c.nome)}</span><span class="apoio menor">${subs.length === 1 ? '1 subcategoria' : subs.length + ' subcategorias'}</span></span></button>
      ${aberta ? `<div class="pilha" style="padding:2px 0 18px">${subs.map(linhaSub).join('')}
        <form data-s="subcategoria" class="emlinha"><input name="nome" aria-label="Nome da nova subcategoria" placeholder="Nova subcategoria" maxlength="60" autocomplete="off" required><button class="botao leve">Adicionar</button></form>
        <div class="entre"><button class="link" data-a="renomear" data-t="categorias" data-v="${c.id}">Renomear categoria</button><button class="link" style="color:var(--erro)" data-a="apagarCat" data-t="categorias" data-v="${c.id}">Excluir categoria</button></div></div>` : ''}</div>`;
    }).join('')}</div></main>`;
  },
};

// ---------- desenhar e navegar ----------
let ultima = null;
function desenhar() {
  const t = !loja.demo && !nuvem.temSessao() ? 'login' : !pessoa || !db ? 'quem' : S.tela;
  const foco = { ...document.activeElement?.dataset }, y = scrollY;
  const item = ([k, n]) => `<a href="#${k}" ${k === t ? 'aria-current="page"' : ''}>${svg(I[k], 24)}${n}</a>`;
  const menu = ['login', 'quem'].includes(t) ? '' : `${t === 'lancar' ? '' : `<a class="flutuante" href="#lancar" aria-label="Lançar">${svg(I.mais, 26)}</a>`}<nav aria-label="Principal">${Object.entries(MENU).filter(([k]) => k !== 'lancar').map(item).join('')}</nav>`;
  $('meta[name=theme-color]').content = menu ? '#3F51B6' : '#FFFFFF';
  const faixa = loja.demo ? '<div class="exemplo entre"><span>Dados de exemplo, só neste aparelho.</span><button class="forte" style="min-height:32px;text-decoration:underline" data-a="sair">Sair do exemplo</button></div>' : '';
  $('#app').innerHTML = faixa + telas[t]() + menu;
  scrollTo(0, ultima === t ? y : 0);
  if (ultima === t && foco.a) [...document.querySelectorAll(`[data-a="${foco.a}"]`)].find((b) => b.dataset.v === foco.v && b.dataset.k === foco.k)?.focus({ preventScroll: true });
  if (S.rolar) { $(`[data-s=${S.rolar}]`)?.scrollIntoView({ block: 'center' }); S.rolar = null; }
  ultima = t;
}
function rota() {
  const t = location.hash.slice(1), nova = t in MENU || ['categorias', 'recorrentes'].includes(t) ? t : 'mes';
  if (nova !== S.tela) {
    if (nova === 'categorias') S.volta = S.tela;
    S.aberta = null;
    if (nova !== 'cartoes') { S.editCartao = null; S.pagar = null; }
    if (nova !== 'recorrentes') S.cancelar = null;
    if (nova !== 'guardado') S.editConta = S.render = null;
    if (F.id && !['lancar', 'categorias'].includes(nova)) F = formNovo();
  }
  S.tela = nova;
  desenhar();
}
const ir = (t) => { if (location.hash.slice(1) === t) rota(); else location.hash = t; };

async function tentar(fn) {
  if (ocupado) return;
  ocupado = true;
  const travar = (v) => document.querySelectorAll('form .botao').forEach((b) => { b.disabled = v; });
  travar(true);
  try { await fn(); } catch (e) {
    if (e instanceof SemLogin && !loja.demo && !nuvem.temSessao()) { tudo = null; db = null; pessoa = null; if (ultima !== 'login') desenhar(); }
    avisar(e.message || 'Algo deu errado. Tente de novo.', true);
  } finally { ocupado = false; travar(false); }
}
async function recarregar() {
  tudo = C.preparar(await loja.carregar());
  for (const t of ['categorias', 'subcategorias', 'cartoes', 'contas']) tudo[t].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  db = C.visao(tudo, pessoa || CASA);
}
const gravar = async (fn, msg) => { const r = await fn(); await recarregar(); avisar(msg); return r; };
// Dois itens não podem ter o mesmo nome no banco: o segundo ganha o nome da pessoa.
const nomeLivre = (t, n, quem, id) => (quem && quem !== CASA && tudo[t].some((x) => x.nome === n && x.id !== id) ? `${n} ${quem}` : n);
// O banco exige uma pessoa no movimento, mas quem manda na divisão é o dono da conta.
const pessoaDaConta = (dono) => [dono, pessoa].find((p) => PESSOAS.includes(p)) || PESSOAS[0];
const falha = (m) => { throw new Error(m); };
const emTexto = (v) => (C.cent(v) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

// Quanto a conta rendeu: o saldo digitado menos o que o app já tem (último saldo, mais o que guardou, menos o que retirou).
function previaRender() {
  const x = C.conta(db, S.render.id), ult = x.historico.filter((y) => y.tipo === 'saldo').at(-1), v = C.lerValor(S.render.valor);
  if (!x.historico.length) return 'Este será o saldo inicial.';
  if (v == null) return `No app: <b>${C.reais(x.saldo)}</b>${ult ? `, atualizado em ${dataCurta(ult.data)}` : ''}.`;
  const d = v - x.saldo, desde = ult ? ` desde ${dataCurta(ult.data)}` : '';
  return d < 0 ? `O saldo está <b>${C.reais(-d)}</b> menor do que no app.` : `Rendeu <b>${C.reais(d)}</b>${desde}.`;
}

// ---------- toques ----------
const acoes = {
  exemplo: () => { loja = demonstracao; pessoa = null; tudo = null; db = null; desenhar(); },
  sair: () => tentar(async () => { await loja.sair(); loja = nuvem; tudo = null; db = null; pessoa = null; S.senhaNova = false; S.filtro = 'todos'; F = formNovo(); desenhar(); }),
  quem: (v) => tentar(async () => { if (!tudo) await recarregar(); if (v !== S.antes) { F = formNovo(); S.filtro = 'todos'; S.conta = S.fatura = S.aberta = S.editCartao = S.editConta = S.pagar = S.render = null; } pessoa = S.antes = v; db = C.visao(tudo, v); desenhar(); }),
  trocar: () => { pessoa = null; desenhar(); },
  senhaNova: () => { S.senhaNova = !S.senhaNova; desenhar(); },
  mes: (v) => { S.mes += Number(v); desenhar(); },
  visao: (v) => { S.visao = v; S.fatia = null; desenhar(); },
  novoRec: () => { F = { ...formNovo(), rec: true }; ir('lancar'); },
  irMes: (v) => { S.mes = Number(v); desenhar(); },
  ignorar: (v) => { const s = ignorados(); s.add(v); localStorage.setItem(IGNORA, JSON.stringify([...s].slice(-200))); desenhar(); },
  avisoPagar: (v) => { const [cartao_id, mes] = v.split(':'), m = Number(mes); S.filtro = 'todos'; S.pagar = { cartao_id, mes: m, valor: emTexto(C.emAberto(tudo, cartao_id, m) / 100), data: hoje() }; S.rolar = 'pagar'; ir('cartoes'); },
  avisoCat: (v) => { S.mes = C.mesDe(hoje()); S.visao = 'grafico'; S.fatia = v; ir('gastos'); },
  fatia: (v) => { S.fatia = v || null; desenhar(); if (v) scrollTo(0, 0); },
  abrir: (v) => { S.aberta = S.aberta === v ? null : v; desenhar(); },
  fatura: (v) => { S.fatura = S.fatura === v ? null : v; desenhar(); },
  conta: (v) => { if (S.tela === 'lancar') F.conta = v; else S.conta = S.conta === v ? null : v; desenhar(); },
  filtro: (v) => { S.filtro = v; desenhar(); },
  tipo: (v) => { F.tipo = v; desenhar(); },
  forma: (v) => { F.forma = v; F.primeira = null; desenhar(); },
  cat: (v) => { F.cat = v; F.sub = null; desenhar(); },
  rec: (v) => { F.rec = v === 'rec'; if (F.rec) { F.n = 1; F.pagas = 0; } desenhar(); },
  sub: (v) => { F.sub = F.sub === v ? null : v; desenhar(); },
  entrada: (v) => { F.entrada = v; desenhar(); },
  mov: (v) => { F.mov = v; desenhar(); },
  deQuem: (v) => { F.quem = v; desenhar(); },
  passo: (v, d) => {
    if (d.k === 'n') { F.n = Math.min(48, Math.max(1, F.n + Number(v))); if (F.primeira == null) F.pagas = Math.min(F.pagas, F.n - 1); } else { F.pagas = Math.min(F.n - 1, Math.max(0, F.pagas + Number(v))); F.primeira = null; }
    desenhar();
  },
  cancelar: () => { F = formNovo(); history.back(); },
  editGasto: (v) => {
    const g = acha('gastos', v), c = acha('cartoes', g.cartao_id);
    F = { ...formNovo(), id: g.id, quem: g.pessoa, valor: emTexto(g.valor), desc: g.descricao, forma: g.cartao_id || g.forma, n: g.parcelas, pagas: c ? C.situacao(db, g).pagas : 0, primeira: c ? C.mesDe(g.primeira_fatura) : null, cat: g.categoria_id, sub: g.subcategoria_id, data: g.data, rec: !!g.recorrente, fim: g.fim ?? null };
    ir('lancar');
  },
  editEntrada: (v) => {
    const e = acha('entradas', v);
    F = { ...formNovo('entrada'), id: e.id, quem: e.pessoa, valor: emTexto(e.valor), desc: e.descricao, entrada: e.tipo, data: e.data };
    ir('lancar');
  },
  editMov: (v) => {
    const x = acha('movimentos', v);
    F = { ...formNovo('guardado'), id: x.id, quem: x.pessoa, valor: emTexto(x.valor), conta: x.conta_id, mov: x.tipo, data: x.data };
    ir('lancar');
  },
  apagarLanc: () => confirm(F.rec ? 'Excluir este recorrente apaga também os meses anteriores. Para só parar a cobrança, use Cancelar em Cartões. Excluir mesmo assim?' : 'Excluir este lançamento? Não dá para desfazer.') && tentar(async () => {
    const t = { gasto: 'gastos', entrada: 'entradas', guardado: 'movimentos' }[F.tipo], id = F.id;
    await gravar(() => loja.excluir(t, id), 'Lançamento excluído'); F = formNovo(); ir(t === 'movimentos' ? 'guardado' : 'gastos');
  }),
  apagarMov: (v) => confirm('Excluir este movimento? O saldo será recalculado.') && tentar(async () => { await gravar(() => loja.excluir('movimentos', v), 'Movimento excluído'); desenhar(); }),
  atualizarSaldo: (v) => { F = { ...formNovo('guardado'), conta: v, mov: 'saldo' }; ir('lancar'); },
  render: (v) => { S.render = S.render?.id === v ? null : { id: v, valor: '' }; desenhar(); $('[data-r]')?.focus(); },
  novoCartao: () => { S.editCartao = { cor: '#6B2FA0' }; S.rolar = 'cartao'; ir('cartoes'); },
  editCartao: (v) => { S.editCartao = { ...acha('cartoes', v) }; S.rolar = 'cartao'; desenhar(); },
  novaConta: () => { S.editConta = {}; S.rolar = 'conta'; ir('guardado'); },
  editConta: (v) => { S.editConta = { ...acha('contas', v) }; S.rolar = 'conta'; desenhar(); },
  cancelarRec: (v) => { S.cancelar = v; desenhar(); },
  reativar: (v) => tentar(async () => { const g = acha('gastos', v); await gravar(() => loja.alterar('gastos', v, { descricao: C.textoRecorrente(g.descricao, null) }), 'Recorrência reativada'); desenhar(); }),
  fechaForm: () => { S.editCartao = null; S.editConta = null; S.pagar = null; S.cancelar = null; S.render = null; desenhar(); },
  pagar: (v) => {
    const [cartao_id, mes] = v.split(':'), m = Number(mes);
    S.pagar = { cartao_id, mes: m, valor: emTexto(C.emAberto(tudo, cartao_id, m) / 100), data: hoje() }; S.rolar = 'pagar'; desenhar();
  },
  editPag: (v) => { const x = acha('pagamentos', v); S.pagar = { ...x, valor: emTexto(x.valor) }; S.filtro = 'todos'; S.rolar = 'pagar'; ir('cartoes'); },
  apagarPag: () => confirm('Excluir este pagamento? A fatura volta a ficar em aberto e o valor volta para o saldo.') && tentar(async () => { await gravar(() => loja.excluir('gastos', S.pagar.id), 'Pagamento excluído'); S.pagar = null; desenhar(); }),
  corrigir: (v) => {
    const c = tudo.contas.find((x) => C.ehCorrente(x) && x.dono === v);
    if (c) { F = { ...formNovo('guardado'), conta: c.id, mov: 'saldo' }; ir('lancar'); } else { S.editConta = { nome: 'Conta corrente', tipo: 'corrente', dono: v }; S.rolar = 'conta'; desenhar(); }
  },
  cor: (v, d, b) => { const f = new FormData(b.closest('form')); S.editCartao = { ...S.editCartao, nome: f.get('nome'), fecha: f.get('fecha'), vence: f.get('vence'), cor: v }; desenhar(); },
  apagarCartao: () => confirm('Excluir este cartão?') && tentar(async () => { await gravar(() => loja.excluir('cartoes', S.editCartao.id), 'Cartão excluído'); S.editCartao = null; S.filtro = 'todos'; desenhar(); }),
  apagarConta: () => confirm('Excluir esta conta e todo o histórico dela? Não dá para desfazer.') && tentar(async () => { await gravar(() => loja.excluir('contas', S.editConta.id), 'Conta excluída'); S.editConta = null; desenhar(); }),
  renomear: (v, d) => {
    const n = prompt('Novo nome', nome(d.t, v))?.trim().slice(0, 60);
    if (n) tentar(async () => { await gravar(() => loja.alterar(d.t, v, { nome: n }), 'Nome alterado'); desenhar(); });
  },
  apagarCat: (v, d) => confirm(d.t === 'categorias' ? 'Excluir esta categoria e as subcategorias dela?' : 'Excluir esta subcategoria? Os gastos dela ficam só com a categoria.') && tentar(async () => { await gravar(() => loja.excluir(d.t, v), 'Excluída'); desenhar(); }),
};

// ---------- formulários ----------
// Preço novo de um recorrente vale da fatura em aberto para a frente; as anteriores ficam como foram.
async function mudouPreco(id, o) {
  const g = acha('gastos', id), c = acha('cartoes', g.cartao_id);
  if (!g.recorrente || !c || o.forma !== 'cartao' || C.cent(g.valor) === C.cent(o.valor)) return false;
  const ini = C.mesDe(g.primeira_fatura), corte = C.faturasAbertas(tudo, c, hoje()).at(-1).mes;
  if (corte <= ini || (g.fim != null && g.fim < corte)) return false;
  const novo = { ...o, primeira_fatura: C.mesIso(corte), data: C.diaDoMes(C.mesDe(g.data) + corte - ini, Number(g.data.slice(8))) };
  await loja.alterar('gastos', id, { descricao: C.textoRecorrente(g.descricao, corte - 1) });
  await loja.inserir('gastos', novo);
  return true;
}

const envios = {
  async cancelar(f) {
    const g = acha('gastos', S.cancelar), fim = Number(f.get('fim'));
    await gravar(() => loja.alterar('gastos', g.id, { descricao: C.textoRecorrente(g.descricao, fim) }), 'Recorrência cancelada');
    S.cancelar = null; desenhar();
  },
  async entrar(f) { S.usuario = f.get('usuario'); await nuvem.entrar(f.get('usuario'), f.get('senha')); desenhar(); },
  async senha(f) { await nuvem.trocarSenha(f.get('senha')); S.senhaNova = false; desenhar(); avisar('Senha trocada'); },
  async categoria(f) {
    const n = f.get('nome').trim() || falha('Digite o nome da categoria.');
    const x = await gravar(() => loja.inserir('categorias', { nome: n }), 'Categoria criada');
    S.aberta = x.id; F.cat = x.id; F.sub = null; desenhar();
  },
  async subcategoria(f) {
    const n = f.get('nome').trim() || falha('Digite o nome da subcategoria.'), c = S.aberta;
    if (db.subcategorias.some((s) => s.categoria_id === c && s.nome === n)) falha('Essa subcategoria já existe.');
    await gravar(() => loja.inserir('subcategorias', { categoria_id: c, nome: n }), 'Subcategoria criada');
    desenhar();
  },
  async cartao(f) {
    const id = S.editCartao?.id;
    const o = { nome: f.get('nome').trim() || falha('Digite o nome do cartão.'), fecha: Number(f.get('fecha')), vence: Number(f.get('vence')), cor: S.editCartao?.cor || '#6B2FA0' };
    o.nome = nomeLivre('cartoes', o.nome, pessoa, id);
    const x = await gravar(() => (id ? loja.alterar('cartoes', id, o) : loja.inserir('cartoes', o)), 'Cartão salvo');
    S.editCartao = null; if (!id) F.forma = x.id; desenhar();
  },
  async pagar(f) {
    const p = S.pagar, v = C.lerValor(f.get('valor')) || falha('Digite o valor pago, por exemplo 750,00.'), quem = f.get('pessoa') || pessoa;
    if (!PESSOAS.includes(quem)) falha('Escolha de qual conta saiu.');
    const o = { pessoa: quem, descricao: C.textoPagamento({ ...p, quita: f.get('quita') === '1' }), valor: v / 100, data: f.get('data'), forma: 'debito', cartao_id: null, parcelas: 1, primeira_fatura: null, categoria_id: null, subcategoria_id: null };
    await gravar(() => (p.id ? loja.alterar('gastos', p.id, o) : loja.inserir('gastos', o)), 'Pagamento salvo');
    S.pagar = null; S.fatura = null; desenhar();
  },
  async render() {
    const c = acha('contas', S.render.id), v = C.lerValor(S.render.valor) ?? falha('Digite o saldo que aparece no banco, por exemplo 1.250,00.');
    await gravar(() => loja.inserir('movimentos', { conta_id: c.id, pessoa: pessoaDaConta(c.dono), tipo: 'saldo', valor: v / 100, data: hoje() }), 'Saldo atualizado');
    S.render = null; desenhar();
  },
  async conta(f) {
    const id = S.editConta?.id, o = { nome: f.get('nome').trim() || falha('Digite o nome da conta.'), rende: f.get('rende').trim(), dono: f.get('dono'), tipo: f.get('tipo') };
    o.nome = nomeLivre('contas', o.nome, o.dono, id);
    const saldo = id ? null : C.lerValor(f.get('saldo')) ?? falha('Digite o saldo, por exemplo 1.250,00.');
    await gravar(async () => {
      if (id) return loja.alterar('contas', id, o);
      const c = await loja.inserir('contas', o);
      return loja.inserir('movimentos', { conta_id: c.id, pessoa: pessoaDaConta(o.dono), tipo: 'saldo', valor: saldo / 100, data: hoje() });
    }, 'Conta salva');
    S.editConta = null; desenhar();
  },
  async lancar() {
    const v = C.lerValor(F.valor), saldo = F.tipo === 'guardado' && F.mov === 'saldo';
    if (v == null || (!v && !saldo)) falha('Digite o valor, por exemplo 214,70.');
    if (!/^\d{4}-\d\d-\d\d$/.test(F.data)) falha('Escolha a data.');
    const base = { pessoa: F.quem || pessoa, valor: v / 100, data: F.data };
    if (F.tipo === 'guardado') base.pessoa = pessoaDaConta(acha('contas', F.conta)?.dono); else if (base.pessoa === CASA) falha('Escolha de quem é.');
    let t, o;
    if (F.tipo === 'gasto') {
      const c = acha('cartoes', F.forma), rec = !!c && F.rec;
      if (rec && F.desc.trim().length > 100) falha('Use um nome mais curto, de até 100 letras.');
      t = 'gastos';
      o = { ...base, descricao: F.desc.trim() || falha('Escreva o que foi.'), forma: c ? 'cartao' : F.forma || falha('Escolha como pagou.'), cartao_id: c?.id ?? null, parcelas: c ? F.n : 1, primeira_fatura: c ? C.mesIso(primeiraFatura(c)) : null, categoria_id: F.cat || falha('Escolha a categoria.'), subcategoria_id: F.sub };
      if (rec) o.descricao = C.textoRecorrente(o.descricao, F.fim);
    } else if (F.tipo === 'entrada') {
      t = 'entradas'; o = { ...base, tipo: F.entrada, descricao: F.desc.trim() };
    } else {
      t = 'movimentos'; o = { ...base, tipo: F.mov, conta_id: F.conta || falha('Escolha a conta.') };
    }
    const id = F.id, usaAporte = !id && saldo && acha('contas', F.conta)?.tipo !== 'corrente' && F.aporte.trim();
    const aporte = usaAporte ? C.lerValor(F.aporte) ?? falha('Confira quanto foi colocado, por exemplo 500,00.') : 0;
    await gravar(async () => {
      if (id && t === 'gastos' && F.rec && await mudouPreco(id, o)) return null;
      if (id) return loja.alterar(t, id, o);
      if (aporte) await loja.inserir('movimentos', { ...o, tipo: 'guardei', valor: aporte / 100 });
      return loja.inserir(t, o);
    }, t === 'movimentos' ? 'Conta atualizada' : `Salvo em nome de ${base.pessoa}`);
    S.mes = C.mesDe(o.data);
    if (t === 'movimentos') { const c = acha('contas', o.conta_id); S.conta = C.ehCorrente(c) && c.dono !== 'Casal' ? c.dono : c.id; }
    F = formNovo();
    ir(t === 'movimentos' ? 'guardado' : 'gastos');
  },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (b) acoes[b.dataset.a](b.dataset.v, b.dataset, b);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target, dados = new FormData(f);
  tentar(() => envios[f.dataset.s](dados));
});
document.addEventListener('input', (e) => {
  if ('r' in e.target.dataset) { S.render.valor = e.target.value; $('#rendimento').innerHTML = previaRender(); return; }
  const k = e.target.dataset.i;
  if (!k) return;
  if (k === 'busca') { S.busca = e.target.value; $('#lista').innerHTML = listaGastos(); return; }
  F[k] = e.target.value;
  if (k === 'data' && !F.pagas) F.primeira = null;
  const c = acha('cartoes', F.forma);
  if (c && $('#parcelas')) $('#parcelas').innerHTML = previa(c);
});
addEventListener('hashchange', rota);
// Ao voltar para o app, busca o que a outra pessoa lançou, sem atrapalhar quem está digitando.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !db || !pessoa || ocupado || ['lancar', 'categorias'].includes(S.tela) || S.editCartao || S.editConta || S.pagar || S.cancelar || S.render) return;
  tentar(async () => { await recarregar(); desenhar(); });
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); // opcional: o app funciona sem ele
rota();
