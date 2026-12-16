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
export function situacao(gasto, cartao, hoje) {
  const ps = parcelasDe(gasto), falta = ps.filter((p) => vencimento(cartao, p.mes) >= hoje);
  return { pagas: ps.length - falta.length, falta, valorFalta: falta.reduce((a, p) => a + p.valor, 0) };
}

// Gastos que pesam no mês: cartão pela fatura que vence nele; o resto pela data.
// Vale-presente fica de fora, porque é um saldo separado.
export function gastosDoMes(db, m) {
  const r = [];
  for (const g of db.gastos) {
    if (g.forma === 'vale') continue;
    if (g.forma === 'cartao') { for (const p of parcelasDe(g)) if (p.mes === m) r.push({ g, valor: p.valor, parcela: p.i }); }
    else if (mesDe(g.data) === m) r.push({ g, valor: cent(g.valor), parcela: 1 });
  }
  return r;
}
export const faturaDe = (db, cartaoId, m) => gastosDoMes(db, m).filter((x) => x.g.cartao_id === cartaoId);

// Parcela que já tinha vencido quando a compra parcelada foi lançada no app ("já pagas"):
// foi paga antes do controle começar, então não pesa em nenhum mês.
function pagaAntesDoApp(db, { g }, m) {
  if (g.forma !== 'cartao' || g.parcelas < 2) return false;
  const cartao = db.cartoes.find((c) => c.id === g.cartao_id), lancado = new Date(g.criado_em);
  return !!cartao && !Number.isNaN(lancado.getTime()) && vencimento(cartao, m) < hojeIso(lancado);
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
// O que cada opção da entrada enxerga: "Casa" vê tudo; uma pessoa vê só o que é dela.
// Cartão não tem dono: some da visão de quem nunca comprou nele, se a outra pessoa já comprou.
export function visao(tudo, quem) {
  if (quem === 'Casa') return tudo;
  const minha = (x) => x.pessoa === quem, contas = tudo.contas.filter((c) => c.dono === quem), ids = new Set(contas.map((c) => c.id));
  return {
    ...tudo, contas,
    gastos: tudo.gastos.filter(minha), entradas: tudo.entradas.filter(minha), movimentos: tudo.movimentos.filter((x) => ids.has(x.conta_id)),
    cartoes: tudo.cartoes.filter((c) => { const g = tudo.gastos.filter((x) => x.cartao_id === c.id); return !g.length || g.some(minha); }),
  };
}
// Os quatro saldos de hoje: guardado, conta corrente, próximas faturas e vale-presente.
export function saldos(db, hoje) {
  const soma = (l) => l.reduce((a, x) => a + x, 0), de = (f) => soma(db.contas.filter(f).map((c) => conta(db, c.id).saldo));
  return {
    guardado: de((c) => !ehCorrente(c)), corrente: de(ehCorrente),
    fatura: soma(db.cartoes.map((c) => soma(faturaDe(db, c.id, proximaFatura(c, hoje)).map((x) => x.valor)))),
    vale: vale(db).saldo,
  };
}
export function vale(db) {
  const recebido = db.entradas.filter((e) => e.tipo === 'Vale-presente').reduce((a, e) => a + cent(e.valor), 0);
  const usado = db.gastos.filter((g) => g.forma === 'vale').reduce((a, g) => a + cent(g.valor), 0);
  return { recebido, saldo: recebido - usado };
}
