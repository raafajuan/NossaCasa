import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/calculos.js';
const nu = { id: 'nu', fecha: 3, vence: 10 }, fim = { id: 'fim', fecha: 28, vence: 5 };
const M = (s) => C.mesDe(s + '-01');
const g = (o) => ({ id: 'g', pessoa: 'Rafael', forma: 'cartao', cartao_id: 'nu', parcelas: 1, primeira_fatura: '2027-01-01', data: '2026-12-16', valor: 100, categoria_id: 'a', subcategoria_id: 's', ...o });

test('lê valores digitados de várias formas', () => {
  assert.deepEqual(['2.899,00', '214.70', '2.899', 'R$ 50', '18,5', '0,29'].map(C.lerValor), [289900, 21470, 289900, 5000, 1850, 29]);
  assert.deepEqual(['', 'abc', '-5', '1,234'].map(C.lerValor), [null, null, null, null]);
});
test('compra antes e depois do fechamento cai na fatura certa', () => {
  assert.equal(C.faturaDaCompra(nu, '2026-12-02'), M('2026-12'));
  assert.equal(C.faturaDaCompra(nu, '2026-12-03'), M('2027-01'));
  assert.equal(C.faturaDaCompra(fim, '2026-12-27'), M('2027-01'));
  assert.equal(C.faturaDaCompra(fim, '2026-12-28'), M('2027-02'));
});
test('fechamento dia 31 funciona em mês curto', () => {
  assert.equal(C.faturaDaCompra({ fecha: 31, vence: 10 }, '2027-02-27'), M('2027-03'));
  assert.equal(C.faturaDaCompra({ fecha: 31, vence: 10 }, '2027-02-28'), M('2027-04'));
  assert.equal(C.vencimento({ vence: 31 }, M('2027-02')), '2027-02-28');
});
test('próxima fatura: o dia do vencimento ainda conta como aberta', () => {
  assert.equal(C.proximaFatura(nu, '2026-12-10'), M('2026-12'));
  assert.equal(C.proximaFatura(nu, '2026-12-11'), M('2027-01'));
});
test('parcelas somam exatamente o total', () => {
  const ps = C.parcelasDe(g({ valor: 100, parcelas: 3 }));
  assert.deepEqual(ps.map((p) => p.valor), [3334, 3333, 3333]);
});
test('parcelas: pagas antes do app e quitadas pela fatura', () => {
  const x = g({ valor: 2899, parcelas: 10, primeira_fatura: '2026-09-01', criado_em: '2026-12-16T12:00:00Z' });
  const db = { cartoes: [nu], gastos: [x], pagamentos: [], todosPagamentos: [] }, s = C.situacao(db, x);
  assert.deepEqual([s.pagas, s.falta.length, s.valorFalta], [4, 6, 173940]);
  const pg = { cartao_id: 'nu', mes: M('2027-01'), quita: true, data: '2027-01-08', criado_em: '2027-01-08T12:00:00Z', valor: 289.9, pessoa: 'Rafael' };
  assert.equal(C.situacao({ ...db, todosPagamentos: [pg] }, x).falta.length, 5);
});
test('resumo do mês: cartão pela fatura, vale-presente fora', () => {
  const db = { cartoes: [nu], gastos: [g({ valor: 300, parcelas: 3 }), g({ forma: 'pix', cartao_id: null, primeira_fatura: null, valor: 50 }), g({ forma: 'vale', valor: 20 })],
    entradas: [{ tipo: 'Salário', valor: 1000, data: '2026-12-05' }, { tipo: 'Vale-presente', valor: 300, data: '2026-12-05' }] };
  const d = C.resumoMes(db, M('2026-12')), j = C.resumoMes(db, M('2027-01'));
  assert.deepEqual([d.entrou, d.saiu, d.sobra], [100000, 5000, 95000]);
  assert.equal(j.saiu, 10000);
  assert.equal(C.vale(db).saldo, 28000);
});
test('rendimento é a diferença ao atualizar o saldo', () => {
  const mv = (tipo, valor, data) => ({ conta_id: 'c', tipo, valor, data, criado_em: data });
  const db = { contas: [{ id: 'c' }], movimentos: [mv('saldo', 1070.5, '2026-12-20'), mv('saldo', 1000, '2026-11-01'), mv('guardei', 100, '2026-12-02'), mv('retirei', 50, '2026-12-05')] };
  assert.deepEqual(C.guardado(db, M('2026-12')), { total: 107050, rendeu: 2050, guardou: 5000 });
  assert.deepEqual(C.guardado(db, M('2026-11')), { total: 100000, rendeu: 0, guardou: 0 });
});
test('conta corrente não entra no guardado', () => {
  const mv = (conta_id, valor, data) => ({ conta_id, tipo: 'saldo', valor, data, criado_em: data });
  const db = { contas: [{ id: 'c', tipo: 'guardado' }, { id: 'k', tipo: 'corrente' }], movimentos: [mv('c', 1000, '2026-12-01'), mv('k', 500, '2026-12-01'), mv('k', 900, '2026-12-10')] };
  assert.deepEqual(C.guardado(db, M('2026-12')), { total: 100000, rendeu: 0, guardou: 0 });
  assert.equal(C.conta(db, 'k').saldo, 90000);
});
test('Casa é a soma dos dois e cada pessoa vê só o que é dela', () => {
  const ct = (id, dono, tipo) => ({ id, dono, tipo }), mv = (conta_id, valor) => ({ conta_id, tipo: 'saldo', valor, data: '2026-12-01', criado_em: '1' });
  const tudo = { cartoes: [nu, { id: 'it', fecha: 13, vence: 20 }, { id: 'novo', fecha: 1, vence: 9 }],
    contas: [ct('a', 'Rafael', 'guardado'), ct('b', 'Thayná', 'guardado'), ct('c', 'Thayná', 'corrente'), ct('d', 'Casal', 'guardado')], movimentos: [mv('a', 100), mv('b', 200), mv('c', 30), mv('d', 1000)],
    gastos: [g({ valor: 50 }), g({ pessoa: 'Thayná', cartao_id: 'it', valor: 70, primeira_fatura: '2026-12-01' }), g({ pessoa: 'Thayná', forma: 'vale', cartao_id: null, valor: 10 })],
    entradas: [{ pessoa: 'Thayná', tipo: 'Vale-presente', valor: 60, data: '2026-12-01' }, { pessoa: 'Rafael', tipo: 'Vale-presente', valor: 5, data: '2026-12-01' }] };
  const s = (q) => C.saldos(tudo, q, '2026-12-16', M('2026-12'));
  assert.deepEqual(s('Rafael'), { guardado: 10000, corrente: 0, fatura: 0, vale: 500 });
  assert.deepEqual(s('Thayná'), { guardado: 20000, corrente: 3000, fatura: 7000, vale: 5000 });
  assert.deepEqual(s('Casa'), { guardado: 130000, corrente: 3000, fatura: 7000, vale: 5500 });
  assert.equal(C.saldos(tudo, 'Rafael', '2026-12-16', M('2027-01')).fatura, 5000); // só aparece em janeiro
  assert.deepEqual(C.visao(tudo, 'Rafael').cartoes.map((c) => c.id), ['nu', 'novo']);
});
test('parcelas já pagas antes de lançar no app não pesam no mês', () => {
  const cartoes = [{ id: 'nu', fecha: 4, vence: 11 }], criado_em = '2026-12-16T15:00:00+00:00';
  const db = { cartoes, entradas: [], gastos: [
    g({ valor: 3600, parcelas: 10, primeira_fatura: '2026-12-01', criado_em }),
    g({ valor: 2400, parcelas: 10, primeira_fatura: '2026-05-01', criado_em }),
    g({ valor: 500, parcelas: 10, primeira_fatura: '2027-01-01', criado_em }),
    g({ valor: 60, primeira_fatura: '2027-01-01', criado_em })] };
  assert.deepEqual(['2026-11', '2026-12', '2027-01', '2027-02'].map((x) => C.resumoMes(db, M(x)).saiu), [0, 0, 71000, 65000]);
  assert.equal(C.situacao(db, db.gastos[1]).pagas, 8);
  // fatura que vence depois do lançamento continua contando, mesmo já vencida
  assert.equal(C.resumoMes({ ...db, gastos: [g({ valor: 400, parcelas: 4, primeira_fatura: '2026-12-01', criado_em: '2026-12-11T15:00:00+00:00' })] }, M('2026-12')).saiu, 10000);
});
const UID = '11111111-2222-3333-4444-555555555555';
test('pagamento de fatura: grava, separa dos gastos, baixa a fatura e o saldo', () => {
  const card = { id: UID, nome: 'Nubank', fecha: 4, vence: 11 }, T = (d) => d + 'T12:00:00Z';
  const compra = (valor, d) => g({ cartao_id: UID, valor, data: d, criado_em: T(d), primeira_fatura: '2027-01-01' });
  const paga = (valor, d, quita) => ({ pessoa: 'Rafael', forma: 'debito', valor, data: d, criado_em: T(d), descricao: C.textoPagamento({ cartao_id: UID, mes: M('2027-01'), quita }) });
  const base = { cartoes: [card], contas: [], movimentos: [], entradas: [{ pessoa: 'Rafael', tipo: 'Salário', valor: 3000, data: '2026-12-20', criado_em: T('2026-12-20') }] };
  const com = (...x) => C.preparar({ ...base, gastos: [compra(750.25, '2026-12-16'), ...x] });
  const ver = (db, h) => { const s = C.saldos(db, 'Rafael', h, M('2027-01')); return [s.corrente, s.fatura]; };
  assert.deepEqual(ver(com(), '2026-12-16'), [0, 75025]); // salário futuro ainda não conta
  assert.deepEqual(ver(com(), '2027-01-05'), [300000, 75025]);
  assert.deepEqual(C.faturasAbertas(com(), card, '2027-01-12').map((f) => [f.mes, f.vencida, f.valor]), [[M('2027-01'), true, 75025], [M('2027-02'), false, 0]]);
  const pago = com(paga(750.24, '2027-01-08', true)); // centavo de diferença não deixa resto
  assert.equal(pago.gastos.length, 1);
  assert.deepEqual(ver(pago, '2027-01-08'), [224976, 0]);
  assert.equal(C.faturasAbertas(pago, card, '2027-01-08')[0].mes, M('2027-02'));
  assert.equal(C.resumoMes(pago, M('2027-01')).saiu, 75025); // pagar não conta como gasto de novo
  assert.deepEqual(ver(com(paga(300, '2027-01-08', false)), '2027-01-08'), [270000, 45025]);
  // pagou antes de fechar e comprou mais: só a compra nova fica em aberto
  const antes = com(paga(750.25, '2026-12-28', true), compra(50, '2026-12-30'));
  assert.deepEqual(ver(antes, '2027-01-02'), [224975, 5000]);
});
test('saldo em conta: caixinha, correção de saldo e vale-presente', () => {
  const r = (o) => ({ pessoa: 'Rafael', criado_em: o.data + 'T10:00:00Z', ...o });
  const tudo = C.preparar({ cartoes: [], contas: [{ id: 'cx', dono: 'Rafael', tipo: 'guardado' }, { id: 'cc', dono: 'Rafael', tipo: 'corrente' }],
    entradas: [r({ tipo: 'Salário', valor: 1000, data: '2026-12-05' }), r({ tipo: 'Vale-presente', valor: 99, data: '2026-12-05' })],
    gastos: [g(r({ forma: 'pix', cartao_id: null, valor: 100, data: '2026-12-06', descricao: 'Feira' })), g(r({ forma: 'vale', cartao_id: null, valor: 9, data: '2026-12-06', descricao: 'x' }))],
    movimentos: [r({ conta_id: 'cx', tipo: 'saldo', valor: 5000, data: '2026-12-01' }), r({ conta_id: 'cx', tipo: 'guardei', valor: 200, data: '2026-12-07' })] });
  assert.equal(C.saldoEmConta(tudo, 'Rafael', '2026-12-16').saldo, 70000);
  tudo.movimentos.push(r({ conta_id: 'cc', tipo: 'saldo', valor: 650, data: '2026-12-10' }));
  tudo.gastos.push(g(r({ forma: 'debito', cartao_id: null, valor: 50, data: '2026-12-12', descricao: 'Pão' })));
  assert.equal(C.saldoEmConta(tudo, 'Rafael', '2026-12-16').saldo, 60000);
  assert.equal(C.saldoEmConta(tudo, 'Thayná', '2026-12-16').saldo, 0);
});
test('o que vai para a caixinha sai da sobra do mês', () => {
  const ct = (id, dono, tipo = 'guardado') => ({ id, dono, tipo }), mv = (conta_id, pessoa, tipo, valor, data = '2026-12-17') => ({ conta_id, pessoa, tipo, valor, data });
  const tudo = { contas: [ct('a', 'Rafael'), ct('b', 'Thayná'), ct('k', 'Rafael', 'corrente'), ct('d', 'Casal')],
    movimentos: [mv('a', 'Rafael', 'saldo', 10000), mv('a', 'Rafael', 'guardei', 2000), mv('a', 'Rafael', 'guardei', 70, '2027-01-02'), mv('b', 'Thayná', 'retirei', 300), mv('k', 'Rafael', 'saldo', 500), mv('d', 'Thayná', 'guardei', 100)] };
  assert.deepEqual(['Rafael', 'Thayná', 'Casa'].map((p) => C.guardouNoMes(tudo, p, M('2026-12'))), [200000, -20000, 180000]);
  assert.equal(C.guardouNoMes(tudo, 'Rafael', M('2027-01')), 7000);
});
test('fatura paga mostra as compras dos dois e compara com o valor pago', () => {
  const UID = '11111111-1111-4111-8111-111111111111', card = { id: UID, fecha: 13, vence: 20 };
  const compra = (id, pessoa, valor, criado = '2026-12-10T10:00:00Z', parcelas = 1) => g({ id, pessoa, valor, parcelas, cartao_id: UID, data: '2026-12-02', primeira_fatura: '2026-12-01', descricao: id, criado_em: criado });
  const pg = (valor, data, quita) => ({ id: 'p' + data, pessoa: 'Thayná', forma: 'debito', cartao_id: null, valor, data, criado_em: data + 'T10:00:00Z', descricao: C.textoPagamento({ cartao_id: UID, mes: M('2026-12'), quita }) });
  const tudo = C.preparar({ cartoes: [card], contas: [], movimentos: [], entradas: [], gastos: [compra('a', 'Thayná', 100), compra('b', 'Rafael', 59.99), compra('c', 'Thayná', 60, '2026-12-28T10:00:00Z', 2), pg(50, '2026-12-19', false), pg(150, '2026-12-20', true)] });
  const [f, ...resto] = C.faturasPagas(tudo, C.visao(tudo, 'Thayná').pagamentos);
  assert.equal(resto.length, 0);
  assert.deepEqual([f.pago, f.total, f.data, f.quitada], [20000, 18999, '2026-12-20', true]);
  assert.deepEqual(f.itens.map((x) => [x.g.id, x.fora]), [['a', false], ['b', false], ['c', true]]);
});
test('sobra do mês é igual ao saldo em conta, com a diferença explicada', () => {
  const UID = '11111111-1111-4111-8111-111111111111', r = (o) => ({ pessoa: 'Thayná', criado_em: o.data + 'T10:00:00Z', ...o });
  const tudo = C.preparar({ cartoes: [{ id: UID, fecha: 13, vence: 20 }], contas: [{ id: 'cx', dono: 'Thayná', tipo: 'guardado' }, { id: 'cc', dono: 'Casal', tipo: 'corrente' }],
    entradas: [r({ tipo: 'Salário', valor: 5000, data: '2026-12-05' }), r({ tipo: 'Salário', valor: 100, data: '2026-11-05' })],
    movimentos: [r({ conta_id: 'cx', tipo: 'guardei', valor: 1000, data: '2026-12-06' }), r({ conta_id: 'cc', tipo: 'saldo', valor: 10, data: '2026-12-06' })],
    gastos: [g(r({ cartao_id: UID, valor: 1000, data: '2026-12-02', primeira_fatura: '2026-12-01', descricao: 'Compras' }))] });
  const s = (m, h = '2026-12-30', q = 'Thayná') => C.sobraDoMes(tudo, q, M(m), h);
  assert.deepEqual(s('2026-12'), { valor: 410000, guardou: 100000, anterior: 10000, aberto: 100000, outros: 0 });
  tudo.pagamentos.push({ id: 'p', pessoa: 'Thayná', valor: 1050, data: '2026-12-20', criado_em: '2026-12-20T10:00:00Z', cartao_id: UID, mes: M('2026-12'), quita: true });
  assert.deepEqual(s('2026-12'), { valor: 305000, guardou: 100000, anterior: 10000, aberto: 0, outros: -5000 });
  assert.equal(s('2026-12').valor, C.saldos(tudo, 'Thayná', '2026-12-30', M('2026-12')).corrente);
  assert.equal(s('2026-12', '2026-12-30', 'Casa').valor, C.saldos(tudo, 'Casa', '2026-12-30', M('2026-12')).corrente);
  assert.deepEqual([s('2027-01', '2027-01-02').valor, s('2027-01', '2027-01-02').anterior, s('2026-12', '2027-01-02').valor], [305000, 305000, 305000]);
});
test('avisos: fatura perto do vencimento, lançamento repetido e categoria acima da média', () => {
  const r = (o) => ({ pessoa: 'Rafael', criado_em: '2026-12-17T10:00:00Z', parcelas: 1, ...o });
  const pix = (id, valor, data, cat = 'a', descricao = 'Mercado', criado = '2026-12-17T10:00:00Z') => r({ id, forma: 'pix', cartao_id: null, valor, data, categoria_id: cat, descricao, criado_em: criado });
  const db = C.preparar({ cartoes: [{ id: 'nu', fecha: 13, vence: 20 }], contas: [], movimentos: [], entradas: [], pagamentos: [],
    gastos: [r({ id: 'c', forma: 'cartao', cartao_id: 'nu', valor: 900.5, data: '2026-12-01', primeira_fatura: '2026-12-01', categoria_id: 'b', descricao: 'Loja', criado_em: '2026-12-01T10:00:00Z' }),
      pix('x', 50, '2026-12-17'), pix('y', 50, '2026-12-17', 'a', 'mercado '), pix('z', 50, '2026-12-16'),
      pix('o1', 100, '2026-10-05', 'a', 'Feira', '2026-10-05T10:00:00Z'), pix('o2', 100, '2026-11-05', 'a', 'Feira', '2026-11-05T10:00:00Z')] });
  const a = C.avisos(db, '2026-12-17');
  assert.deepEqual(a.map((x) => x.chave), ['fatura:nu:' + M('2026-12'), 'rep:x:y', 'cat:a:' + M('2026-12')]);
  assert.equal(a[0].dias, 3);
  assert.equal(a[0].valor, 90050);
  assert.deepEqual(C.avisos(db, '2026-12-30').map((x) => x.tipo), ['fatura', 'categoria']); // venceu sem pagamento; o repetido já passou de 7 dias
  assert.equal(C.avisos(db, '2026-12-30')[0].dias, -10);
});
test('recorrente entra todo mês até o cancelamento', () => {
  const card = { id: UID, fecha: 4, vence: 11 }, criado_em = '2026-12-16T12:00:00Z';
  const db = (fim, ...x) => C.preparar({ cartoes: [card], contas: [], movimentos: [], entradas: [], gastos: [g({ cartao_id: UID, valor: 59.99, descricao: C.textoRecorrente('Academia', fim), criado_em }), ...x] });
  const em = (d) => ['2026-12', '2027-01', '2027-02', '2028-06'].map((m) => C.resumoMes(d, M(m)).saiu);
  assert.deepEqual(em(db(null)), [0, 5999, 5999, 5999]);
  assert.deepEqual(em(db(M('2027-01'))), [0, 5999, 0, 0]);
  assert.equal(db(null).gastos[0].descricao, 'Academia');
  const pg = { pessoa: 'Rafael', forma: 'debito', valor: 59.99, data: '2027-01-10', criado_em: '2027-01-10T12:00:00Z', descricao: C.textoPagamento({ cartao_id: UID, mes: M('2027-01'), quita: true }) };
  assert.deepEqual(C.faturasAbertas(db(null, pg), card, '2027-01-12').map((f) => [f.mes, f.valor]), [[M('2027-02'), 5999]]);
  assert.deepEqual(C.faturasAbertas(db(null), card, '2027-02-12').map((f) => f.vencida), [true, true, false]);
  const d = db(null), lista = (m, h) => C.cobrancaNoMes(d, d.gastos[0], M(m), h)?.data;
  assert.deepEqual([lista('2026-11', '2027-01-20'), lista('2026-12', '2027-01-20'), lista('2027-01', '2027-01-20'), lista('2027-01', '2027-01-10')], [undefined, '2026-12-16', '2027-01-16', undefined]);
});
