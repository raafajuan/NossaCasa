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
test('faltam parcelas diminui conforme as faturas vencem', () => {
  const x = g({ valor: 2899, parcelas: 10, primeira_fatura: '2026-09-01' });
  const s = C.situacao(x, nu, '2026-12-16');
  assert.equal(s.pagas, 4); assert.equal(s.falta.length, 6); assert.equal(s.valorFalta, 173940);
  assert.equal(C.situacao(x, nu, '2027-01-11').falta.length, 5);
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
  const s = (q) => C.saldos(C.visao(tudo, q), '2026-12-16');
  assert.deepEqual(s('Rafael'), { guardado: 10000, corrente: 0, fatura: 5000, vale: 500 });
  assert.deepEqual(s('Thayná'), { guardado: 20000, corrente: 3000, fatura: 7000, vale: 5000 });
  assert.deepEqual(s('Casa'), { guardado: 130000, corrente: 3000, fatura: 12000, vale: 5500 });
  assert.deepEqual(C.visao(tudo, 'Rafael').cartoes.map((c) => c.id), ['nu', 'novo']);
});
test('parcelas já pagas antes de lançar no app não pesam no mês', () => {
  const cartoes = [{ id: 'nu', fecha: 4, vence: 11 }], criado_em = '2026-12-16T15:00:00+00:00';
  const db = { cartoes, entradas: [], gastos: [
    g({ valor: 3815.06, parcelas: 10, primeira_fatura: '2026-12-01', criado_em }),
    g({ valor: 2500, parcelas: 10, primeira_fatura: '2026-05-01', criado_em }),
    g({ valor: 400, parcelas: 10, primeira_fatura: '2027-01-01', criado_em }),
    g({ valor: 53, primeira_fatura: '2027-01-01', criado_em })] };
  assert.deepEqual(['2026-11', '2026-12', '2027-01', '2027-02'].map((x) => C.resumoMes(db, M(x)).saiu), [0, 0, 72450, 67150]);
  assert.equal(C.situacao(db.gastos[1], cartoes[0], '2026-12-16').pagas, 8);
  // fatura que vence depois do lançamento continua contando, mesmo já vencida
  assert.equal(C.resumoMes({ ...db, gastos: [g({ valor: 400, parcelas: 4, primeira_fatura: '2026-12-01', criado_em: '2026-12-11T15:00:00+00:00' })] }, M('2026-12')).saiu, 10000);
});
