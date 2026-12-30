// Regras de dinheiro. Tudo em centavos (inteiros); mês = ano * 12 + (0 a 11).
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const p2 = (n) => String(n).padStart(2, '0');

export const cent = (v) => Math.round(Number(v) * 100);
export const reais = (c, casas = 2) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

// "2.899,00", "214.70", "2.899" e "R$ 50" viram centavos; texto inválido vira null.
export function lerValor(txt) {
  let s = String(txt).replace(/R\$|\s/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d{0,2})?$/.test(s) ? cent(s) : null;
}

export const hojeIso = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const mesDe = (iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
export const mesIso = (m) => `${Math.floor(m / 12)}-${p2(m % 12 + 1)}-01`;
export const nomeMes = (m, ref = m) => MESES[m % 12] + (Math.floor(m / 12) !== Math.floor(ref / 12) ? ' de ' + Math.floor(m / 12) : '');
const ultimoDia = (m) => new Date(Math.floor(m / 12), m % 12 + 1, 0).getDate();
export const diaDoMes = (m, dia) => mesIso(m).slice(0, 8) + p2(Math.min(dia, ultimoDia(m)));

export const vencimento = (cartao, m) => diaDoMes(m, cartao.vence);

// Mês em que vence a fatura que recebe uma compra feita em `data`.
// Compra no dia do fechamento já cai na fatura seguinte.
export function faturaDaCompra(cartao, data) {
  let fecha = mesDe(data);
  if (data >= diaDoMes(fecha, cartao.fecha)) fecha++;
  return cartao.vence > cartao.fecha ? fecha : fecha + 1;
}
// Próxima fatura que ainda não venceu.
export function proximaFatura(cartao, hoje) {
  const m = mesDe(hoje);
  return vencimento(cartao, m) >= hoje ? m : m + 1;
}

// Parcelas em centavos; a sobra da divisão entra na primeira.
export function parcelasDe(gasto) {
  const total = cent(gasto.valor), n = gasto.parcelas, base = Math.floor(total / n), ini = mesDe(gasto.primeira_fatura);
  return Array.from({ length: n }, (_, i) => ({ i: i + 1, mes: ini + i, valor: i ? base : total - base * (n - 1) }));
}
export function situacao(db, gasto) {
  const ps = parcelasDe(gasto), falta = ps.filter((p) => !parcelaPaga(db, gasto, p.mes));
  return { pagas: ps.length - falta.length, falta, valorFalta: falta.reduce((a, p) => a + p.valor, 0) };
}

// ---------- gasto recorrente no cartão ----------
// Uma linha só no banco, que vale para todas as faturas a partir da primeira, até o mês do
// cancelamento (fim). A marca fica no começo da descrição; preparar() a transforma em campos.
const RECORRENTE = /^\[rec(?::(\d{4}-\d{2}))?\] /;
export const textoRecorrente = (descricao, fim) => `[rec${fim == null ? '' : ':' + mesIso(fim).slice(0, 7)}] ${descricao}`;
const cobraEm = (g, m) => m >= mesDe(g.primeira_fatura) && (g.fim == null || m <= g.fim);
// Cobranças de um recorrente para a lista de gastos: uma por mês de compra, até hoje.
export function cobrancaNoMes(db, g, m, hoje) {
  const origem = mesDe(g.data), fatura = m + mesDe(g.primeira_fatura) - origem, data = diaDoMes(m, Number(g.data.slice(8)));
  if (m === origem) return cobraEm(g, fatura) ? g : null;
  return m > origem && cobraEm(g, fatura) && data <= hoje && !venceuAntesDeLancar(db, g, fatura) ? { ...g, data } : null;
}

// Gastos que pesam no mês: cartão pela fatura que vence nele; o resto pela data.
// Vale-presente fica de fora, porque é um saldo separado.
export function gastosDoMes(db, m) {
  const r = [];
  for (const g of db.gastos) {
    if (g.forma === 'vale') continue;
    if (g.recorrente) { if (cobraEm(g, m)) r.push({ g, valor: cent(g.valor), parcela: 1 }); }
    else if (g.forma === 'cartao') { for (const p of parcelasDe(g)) if (p.mes === m) r.push({ g, valor: p.valor, parcela: p.i }); }
    else if (mesDe(g.data) === m) r.push({ g, valor: cent(g.valor), parcela: 1 });
  }
  return r;
}
export const faturaDe = (db, cartaoId, m) => gastosDoMes(db, m).filter((x) => x.g.cartao_id === cartaoId);

// Parcela que já tinha vencido quando a compra parcelada foi lançada no app ("já pagas"):
// foi paga antes do controle começar, então não pesa em nenhum mês.
export function pagaAntesDoApp(db, { g }, m) {
  if (g.forma !== 'cartao' || (g.parcelas < 2 && !g.recorrente)) return false;
  return venceuAntesDeLancar(db, g, m);
}
function venceuAntesDeLancar(db, g, m) {
  const cartao = db.cartoes.find((c) => c.id === g.cartao_id), lancado = new Date(g.criado_em);
  return !!cartao && !Number.isNaN(lancado.getTime()) && vencimento(cartao, m) < hojeIso(lancado);
}

// ---------- pagamento de fatura ----------
// Fica guardado na tabela de gastos com esta descrição, para não exigir mudança no banco.
// preparar() separa os pagamentos dos gastos de verdade assim que os dados chegam.
export const textoPagamento = (p) => `[fatura:${p.cartao_id}:${mesIso(p.mes).slice(0, 7)}:${p.quita ? 1 : 0}]`;
const PAGAMENTO = /^\[fatura:([0-9a-f-]{36}):(\d{4}-\d{2}):([01])\]$/;
export function preparar(bruto) {
  const gastos = [], pagamentos = [];
  for (const g of bruto.gastos) {
    const r = PAGAMENTO.exec(g.descricao), rec = RECORRENTE.exec(g.descricao);
    if (r) pagamentos.push({ id: g.id, pessoa: g.pessoa, valor: g.valor, data: g.data, criado_em: g.criado_em, cartao_id: r[1], mes: mesDe(r[2] + '-01'), quita: r[3] === '1' });
    else if (rec) gastos.push({ ...g, descricao: g.descricao.slice(rec[0].length), recorrente: true, fim: rec[1] ? mesDe(rec[1] + '-01') : null });
    else gastos.push(g);
  }
  return { ...bruto, gastos, pagamentos, todosPagamentos: pagamentos };
}
export const fechamento = (cartao, m) => diaDoMes(cartao.vence > cartao.fecha ? m : m - 1, cartao.fecha);

// Parcela paga: venceu antes de a compra ser lançada, ou a fatura dela foi quitada.
// Compra lançada depois de uma quitação feita antes do fechamento continua em aberto.
export function parcelaPaga(db, g, m) {
  const cartao = db.cartoes.find((c) => c.id === g.cartao_id);
  if (!cartao) return false;
  return venceuAntesDeLancar(db, g, m) || (db.todosPagamentos || []).some((p) => p.quita && p.cartao_id === cartao.id && p.mes === m
    && (p.data >= fechamento(cartao, m) || String(g.criado_em) <= String(p.criado_em)));
}
// Faturas com pagamento registrado por quem está na tela, da mais nova para a mais antiga. As compras
// vêm de `tudo`, porque o pagamento é da fatura inteira, mesmo com compras da outra pessoa.
export function faturasPagas(tudo, pagamentos) {
  const mapa = new Map();
  for (const p of pagamentos) mapa.set(`${p.cartao_id}:${p.mes}`, [...(mapa.get(`${p.cartao_id}:${p.mes}`) || []), p]);
  return [...mapa.values()].map((ps) => {
    const { cartao_id, mes } = ps[0], itens = faturaDe(tudo, cartao_id, mes).map((x) => ({ ...x, fora: pagaAntesDoApp(tudo, x, mes) }));
    const pago = ps.reduce((a, p) => a + cent(p.valor), 0), total = itens.reduce((a, x) => a + x.valor, 0);
    return { cartao_id, mes, pagamentos: ps, itens, pago, total, data: ps.map((p) => p.data).sort().at(-1), quitada: ps.some((p) => p.quita) };
  }).sort((a, b) => b.data.localeCompare(a.data));
}
export function emAberto(db, cartaoId, m) {
  const pagos = (db.pagamentos || []).filter((p) => p.cartao_id === cartaoId && p.mes === m), quitou = pagos.filter((p) => p.quita).map((p) => String(p.criado_em)).sort().at(-1) || '';
  const falta = faturaDe(db, cartaoId, m).filter((x) => !parcelaPaga(db, x.g, m)).reduce((a, x) => a + x.valor, 0);
  const parcial = pagos.filter((p) => !p.quita && String(p.criado_em) > quitou).reduce((a, p) => a + cent(p.valor), 0);
  return Math.max(0, falta - parcial);
}
// Faturas a mostrar: as vencidas sem pagamento e a próxima que ainda não foi quitada.
export function faturasAbertas(db, cartao, hoje) {
  const prox = proximaFatura(cartao, hoje), meses = new Set();
  for (const g of db.gastos) {
    if (g.cartao_id !== cartao.id) continue;
    if (g.recorrente) for (let k = mesDe(g.primeira_fatura); k < prox && cobraEm(g, k); k++) meses.add(k);
    else for (const p of parcelasDe(g)) if (p.mes < prox) meses.add(p.mes);
  }
  const lista = [...meses].sort((a, b) => a - b).map((mes) => ({ mes, vencida: true, valor: emAberto(db, cartao.id, mes) })).filter((f) => f.valor > 0);
  let m = prox;
  while ((db.todosPagamentos || []).some((p) => p.quita && p.cartao_id === cartao.id && p.mes === m) && emAberto(db, cartao.id, m) === 0) m++;
  return [...lista, { mes: m, vencida: false, valor: emAberto(db, cartao.id, m) }];
}

// ---------- saldo em conta ----------
// Sobe com as entradas e desce com o que sai: Pix, débito, dinheiro, faturas pagas e o que vai
// para a caixinha. Saldo informado em "Corrigir saldo" vira o novo ponto de partida.
export function saldoEmConta(tudo, quem, hoje) {
  const chave = (x) => x.data + '|' + x.criado_em, dono = new Map(tudo.contas.map((c) => [c.id, c]));
  let base = 0, desde = '';
  for (const c of tudo.contas) {
    if (!ehCorrente(c) || c.dono !== quem) continue;
    const ult = conta(tudo, c.id, hoje).historico.at(-1);
    if (ult) { base += ult.saldo; if (chave(ult) > desde) desde = chave(ult); }
  }
  const meu = (x) => x.pessoa === quem, linha = (tipo, sinal) => (x) => ({ tipo, x, data: x.data, criado_em: x.criado_em, valor: sinal * cent(x.valor) });
  const extrato = [
    ...tudo.entradas.filter((e) => meu(e) && e.tipo !== 'Vale-presente').map(linha('entrada', 1)),
    ...tudo.gastos.filter((g) => meu(g) && ['pix', 'debito', 'dinheiro'].includes(g.forma)).map(linha('gasto', -1)),
    ...(tudo.pagamentos || []).filter(meu).map(linha('pagamento', -1)),
    ...tudo.movimentos.filter((x) => {
      const c = dono.get(x.conta_id);
      return x.tipo !== 'saldo' && c && !ehCorrente(c) && (c.dono === quem || (c.dono === 'Casal' && meu(x)));
    }).map((x) => linha('movimento', x.tipo === 'retirei' ? 1 : -1)(x)),
  ].filter((l) => l.data <= hoje && chave(l) > desde).sort((a, b) => chave(b).localeCompare(chave(a)));
  return { base, desde: desde.slice(0, 10), extrato, saldo: base + extrato.reduce((a, l) => a + l.valor, 0) };
}
export function resumoMes(db, m) {
  const itens = gastosDoMes(db, m).filter((x) => !pagaAntesDoApp(db, x, m)), soma = (l) => l.reduce((a, x) => a + x.valor, 0);
  const entradas = db.entradas.filter((e) => e.tipo !== 'Vale-presente' && mesDe(e.data) === m);
  const agrupa = (lista, chave) => {
    const mapa = new Map();
    for (const x of lista) mapa.set(x.g[chave], (mapa.get(x.g[chave]) || 0) + x.valor);
    return [...mapa].map(([id, valor]) => ({ id, valor })).sort((a, b) => b.valor - a.valor);
  };
  const entrou = entradas.reduce((a, e) => a + cent(e.valor), 0), saiu = soma(itens);
  return {
    entrou, saiu, sobra: entrou - saiu, entradas,
    categorias: agrupa(itens, 'categoria_id').map((c) => ({ ...c, subs: agrupa(itens.filter((x) => x.g.categoria_id === c.id), 'subcategoria_id') })),
    pessoas: agrupa(itens, 'pessoa'),
  };
}

// Saldo e rendimento de uma conta. Ao informar o saldo do banco, a diferença para
// o saldo calculado é rendimento. O primeiro saldo informado é só o ponto de partida.
export function conta(db, contaId, ate = '9999-12-31') {
  const movs = db.movimentos.filter((x) => x.conta_id === contaId && x.data <= ate)
    .sort((a, b) => a.data.localeCompare(b.data) || String(a.criado_em).localeCompare(String(b.criado_em)));
  let saldo = 0;
  const historico = movs.map((x, i) => {
    const v = cent(x.valor);
    let rendeu = 0, guardou = 0;
    if (x.tipo === 'guardei') { saldo += v; guardou = v; }
    else if (x.tipo === 'retirei') { saldo -= v; guardou = -v; }
    else { if (i) rendeu = v - saldo; saldo = v; }
    return { ...x, saldo, rendeu, guardou, inicial: x.tipo === 'saldo' && !i };
  });
  return { saldo, historico };
}
// Conta corrente é dinheiro do dia a dia: fica fora do total guardado e não rende.
export const ehCorrente = (c) => c.tipo === 'corrente';
export function guardado(db, m) {
  let total = 0, rendeu = 0, guardou = 0;
  for (const c of db.contas) {
    if (ehCorrente(c)) continue;
    const r = conta(db, c.id, diaDoMes(m, 31));
    total += r.saldo;
    for (const h of r.historico) if (mesDe(h.data) === m) { rendeu += h.rendeu; guardou += h.guardou; }
  }
  return { total, rendeu, guardou };
}
// ---------- avisos do Resumo ----------
// Fatura que vence em até 5 dias ou já venceu sem pagamento, gasto lançado duas vezes nos
// últimos 7 dias e categoria do mês 30% (e R$ 50) acima da média dos meses anteriores.
const dias = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
const simples = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export function avisos(db, hoje) {
  const r = [], atual = mesDe(hoje);
  for (const c of db.cartoes) for (const f of faturasAbertas(db, c, hoje)) {
    const vence = vencimento(c, f.mes), d = dias(vence, hoje);
    if (f.valor && d <= 5) r.push({ tipo: 'fatura', chave: `fatura:${c.id}:${f.mes}`, cartao: c, mes: f.mes, valor: f.valor, vence, dias: d });
  }
  const gs = db.gastos.filter((g) => !g.recorrente && g.forma !== 'vale').sort((a, b) => String(a.criado_em).localeCompare(String(b.criado_em)));
  gs.forEach((g, i) => {
    const criado = String(g.criado_em).slice(0, 10);
    if (!/^\d{4}-\d\d-\d\d$/.test(criado) || dias(hoje, criado) > 7) return;
    const h = gs.slice(0, i).find((x) => x.data === g.data && cent(x.valor) === cent(g.valor) && (simples(x.descricao) === simples(g.descricao) || x.categoria_id === g.categoria_id));
    if (h) r.push({ tipo: 'repetido', chave: `rep:${h.id}:${g.id}`, gasto: g, outro: h });
  });
  const antes = [1, 2, 3].map((k) => resumoMes(db, atual - k)).filter((x) => x.saiu > 0);
  if (antes.length >= 2) for (const c of resumoMes(db, atual).categorias) {
    const media = Math.round(antes.reduce((a, x) => a + (x.categorias.find((y) => y.id === c.id)?.valor || 0), 0) / antes.length);
    if (media > 0 && c.valor >= media * 1.3 && c.valor - media >= 5000) r.push({ tipo: 'categoria', chave: `cat:${c.id}:${atual}`, id: c.id, valor: c.valor, media, meses: antes.length });
  }
  return r;
}

// Quanto foi para a caixinha no mês, menos o que voltou: sai da sobra, mas não é gasto.
// Na conta do casal, conta para quem lançou, como no saldo em conta.
export function guardouNoMes(tudo, quem, m) {
  const donos = new Map(tudo.contas.filter((c) => !ehCorrente(c)).map((c) => [c.id, c.dono]));
  return tudo.movimentos.filter((x) => x.tipo !== 'saldo' && donos.has(x.conta_id) && mesDe(x.data) === m
    && (quem === 'Casa' || donos.get(x.conta_id) === quem || (donos.get(x.conta_id) === 'Casal' && x.pessoa === quem)))
    .reduce((a, x) => a + (x.tipo === 'retirei' ? -1 : 1) * cent(x.valor), 0);
}
// O que cada opção da entrada enxerga: "Casa" vê tudo; uma pessoa vê só o que é dela.
// Cartão não tem dono: some da visão de quem nunca comprou nele, se a outra pessoa já comprou.
export function visao(tudo, quem) {
  if (quem === 'Casa') return tudo;
  const minha = (x) => x.pessoa === quem, contas = tudo.contas.filter((c) => c.dono === quem), ids = new Set(contas.map((c) => c.id));
  return {
    ...tudo, contas,
    pagamentos: (tudo.pagamentos || []).filter(minha), gastos: tudo.gastos.filter(minha), entradas: tudo.entradas.filter(minha), movimentos: tudo.movimentos.filter((x) => ids.has(x.conta_id)),
    cartoes: tudo.cartoes.filter((c) => { const g = tudo.gastos.filter((x) => x.cartao_id === c.id); return !g.length || g.some(minha); }),
  };
}
// Saldo em conta numa data: o mesmo número na tabela do Resumo e na sobra do mês.
export function saldoNaConta(tudo, quem, ate) {
  const pessoas = quem === 'Casa' ? ['Rafael', 'Thayná'] : [quem], casal = quem === 'Casa' ? tudo.contas.filter((c) => ehCorrente(c) && c.dono === 'Casal') : [];
  return pessoas.reduce((a, p) => a + saldoEmConta(tudo, p, ate).saldo, 0) + casal.reduce((a, c) => a + conta(tudo, c.id, ate).saldo, 0);
}
// Sobra do mês: é o saldo em conta (o de hoje; em mês passado, o do último dia). As outras partes
// explicam o caminho de entrou - saiu - caixinha até ele. Em mês futuro é só a previsão.
export function sobraDoMes(tudo, quem, m, hoje) {
  const db = visao(tudo, quem), r = resumoMes(db, m), guardou = guardouNoMes(tudo, quem, m), doMes = r.sobra - guardou, atual = mesDe(hoje);
  if (m > atual) return { valor: doMes, guardou, anterior: 0, aberto: 0, outros: 0 };
  const valor = saldoNaConta(tudo, quem, m === atual ? hoje : diaDoMes(m, 31)), anterior = saldoNaConta(tudo, quem, diaDoMes(m - 1, 31));
  const aberto = db.cartoes.reduce((a, c) => a + emAberto(db, c.id, m), 0);
  return { valor, guardou, anterior, aberto, outros: valor - doMes - anterior - aberto };
}
// Guardado, em conta e vale-presente de hoje, e o que falta pagar das faturas que vencem no mês m.
export function saldos(tudo, quem, hoje, m) {
  const db = visao(tudo, quem), soma = (l) => l.reduce((a, x) => a + x, 0), de = (f) => soma(db.contas.filter(f).map((c) => conta(db, c.id).saldo));
  return {
    guardado: de((c) => !ehCorrente(c)),
    corrente: saldoNaConta(tudo, quem, hoje),
    fatura: soma(db.cartoes.map((c) => emAberto(db, c.id, m))),
    vale: vale(db).saldo,
  };
}
export function vale(db) {
  const recebido = db.entradas.filter((e) => e.tipo === 'Vale-presente').reduce((a, e) => a + cent(e.valor), 0);
  const usado = db.gastos.filter((g) => g.forma === 'vale').reduce((a, g) => a + cent(g.valor), 0);
  return { recebido, saldo: recebido - usado };
}
