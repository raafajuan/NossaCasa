import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { hojeIso, mesDe, diaDoMes, mesIso } from './calculos.js';

export const TABELAS = ['categorias', 'subcategorias', 'cartoes', 'contas', 'gastos', 'entradas', 'movimentos'];
const GUARDA = 'nossacasa.sessao', EXEMPLO = 'nossacasa.exemplo2';

// O Supabase exige e-mail e senha de 6 ou mais caracteres. O app monta os dois
// a partir do usuário e da senha curta que a pessoa digita.
// Também aceita o e-mail e a senha completos, como estão no painel do Supabase.
const usuario = (u) => u.trim().toLowerCase().replace(/@nossacasa\.test$/, '');
const email = (u) => usuario(u) + '@nossacasa.test';
const senhaCompleta = (u, s) => (s.startsWith(usuario(u) + '-') ? s : usuario(u) + '-' + s);

let sessao = null, renovando = null;
try { sessao = JSON.parse(localStorage.getItem(GUARDA)); } catch { /* sessão ilegível: pede login */ }
const guardar = (s) => { sessao = s; s ? localStorage.setItem(GUARDA, JSON.stringify(s)) : localStorage.removeItem(GUARDA); };

export class SemLogin extends Error {}

async function chamar(caminho, opcoes = {}) {
  try {
    return await fetch(SUPABASE_URL + caminho, { ...opcoes, headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...opcoes.headers } });
  } catch { throw new Error('Sem conexão. Verifique a internet e tente de novo.'); }
}
async function token(tipo, corpo) {
  const r = await chamar('/auth/v1/token?grant_type=' + tipo, { method: 'POST', body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 429) throw new Error('Muitas tentativas. Espere um minuto e tente de novo.');
    if (r.status >= 500) throw new Error('O banco não respondeu. Tente de novo em instantes.');
    if (j.error_code === 'email_not_confirmed') throw new Error('O usuário existe, mas não foi confirmado no Supabase.');
    if (tipo === 'password' && j.error_code !== 'invalid_credentials') throw new Error('O Supabase recusou o login: ' + (j.msg || r.status));
    throw new SemLogin('Usuário ou senha incorretos.');
  }
  guardar({ acesso: j.access_token, renova: j.refresh_token, vence: Date.now() + j.expires_in * 1000 });
}
async function acesso() {
  if (!sessao) throw new SemLogin('Entre de novo.');
  if (Date.now() > sessao.vence - 60000) {
    renovando ??= token('refresh_token', { refresh_token: sessao.renova }).finally(() => { renovando = null; });
    try { await renovando; } catch (e) { if (e instanceof SemLogin) { guardar(null); throw new SemLogin('Entre de novo.'); } throw e; }
  }
  return { Authorization: 'Bearer ' + sessao.acesso };
}
async function rest(caminho, opcoes = {}) {
  const r = await chamar('/rest/v1/' + caminho, { ...opcoes, headers: { ...(await acesso()), ...opcoes.headers } });
  if (r.ok) return r.status === 204 ? null : r.json();
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { guardar(null); throw new SemLogin('Entre de novo.'); }
  if (j.code === 'PGRST205') throw new Error('As tabelas ainda não existem. Execute o arquivo SQL no Supabase.');
  if (j.code === 'PGRST204') throw new Error('O banco precisa ser atualizado. Execute o novo arquivo SQL no Supabase.');
  if (j.code === '23505') throw new Error('Já existe um item com esse nome.');
  if (j.code === '23503') throw new Error('Não dá para excluir: há lançamentos usando este item.');
  throw new Error('Não foi possível concluir. ' + (j.message || ''));
}
const DEVOLVE = { Prefer: 'return=representation' };
const umaLinha = (l) => { if (!l?.length) throw new Error('Esse item não existe mais. Atualize e tente de novo.'); return l[0]; };

export const nuvem = {
  temSessao: () => !!sessao,
  entrar: (u, s) => token('password', { email: email(u), password: senhaCompleta(u, s) }),
  async sair() {
    try { await chamar('/auth/v1/logout?scope=local', { method: 'POST', headers: await acesso() }); } catch { /* sai deste celular mesmo sem internet */ }
    guardar(null);
  },
  async trocarSenha(s) {
    const r = await chamar('/auth/v1/user', { method: 'PUT', headers: await acesso(), body: JSON.stringify({ password: senhaCompleta('NossaCasa', s) }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).msg || 'Não foi possível trocar a senha.');
  },
  async carregar() {
    const listas = await Promise.all(TABELAS.map(async (t) => {
      const tudo = [];
      for (;;) { // o banco devolve no máximo 1.000 linhas por vez
        const l = await rest(`${t}?select=*&order=criado_em,id&limit=1000&offset=${tudo.length}`);
        tudo.push(...l);
        if (l.length < 1000) return tudo;
      }
    }));
    return Object.fromEntries(TABELAS.map((t, i) => [t, listas[i]]));
  },
  inserir: async (t, linha) => umaLinha(await rest(t, { method: 'POST', headers: DEVOLVE, body: JSON.stringify(linha) })),
  alterar: async (t, id, linha) => umaLinha(await rest(`${t}?id=eq.${id}`, { method: 'PATCH', headers: DEVOLVE, body: JSON.stringify(linha) })),
  excluir: (t, id) => rest(`${t}?id=eq.${id}`, { method: 'DELETE' }),
};

// Modo exemplo: mesmos comandos, dados fictícios guardados só neste aparelho.
const id = () => crypto.randomUUID();
function exemplo() {
  const hoje = hojeIso(), m = mesDe(hoje), d = (dia, menos = 0) => { const x = diaDoMes(m - menos, dia); return x > hoje ? hoje : x; };
  const db = Object.fromEntries(TABELAS.map((t) => [t, []]));
  let n = 0;
  const agora = Date.now() - 60000;
  const por = (t, o) => { const x = { id: id(), criado_em: new Date(agora + n++).toISOString(), ...o }; db[t].push(x); return x.id; };
  const cat = {}, sub = {};
  for (const [nome, subs] of Object.entries({ 'Alimentação': ['Mercado', 'Padaria', 'Restaurante'], Moradia: ['Aluguel', 'Luz', 'Internet'], Transporte: ['Combustível', 'Manutenção'], Casa: ['Eletrodomésticos', 'Móveis'], 'Saúde': ['Farmácia', 'Consultas'], Lazer: ['Passeios', 'Streaming', 'Presentes'], 'Vestuário': ['Roupas', 'Calçados'] })) {
    cat[nome] = por('categorias', { nome });
    for (const s of subs) sub[s] = por('subcategorias', { categoria_id: cat[nome], nome: s });
  }
  const nu = por('cartoes', { nome: 'Nubank', fecha: 3, vence: 10, cor: '#6B2FA0' }), it = por('cartoes', { nome: 'Itaú', fecha: 8, vence: 15, cor: '#1D3F94' });
  const g = (pessoa, descricao, valor, c, s, data, forma = 'pix', extra = {}) => por('gastos', { pessoa, descricao, valor, forma, cartao_id: null, parcelas: 1, primeira_fatura: null, categoria_id: cat[c], subcategoria_id: sub[s], data, ...extra });
  const k = (cartao_id, parcelas, desde) => ['cartao', { cartao_id, parcelas, primeira_fatura: mesIso(m + desde) }];
  const R = 'Rafael', T = 'Thayná';
  g(R, 'Aluguel', 1900, 'Moradia', 'Aluguel', d(5)); g(T, 'Conta de luz', 210.4, 'Moradia', 'Luz', d(8)); g(R, 'Internet', 119.9, 'Moradia', 'Internet', d(10), 'debito');
  g(T, 'Pão e café', 18.5, 'Alimentação', 'Padaria', hoje); g(T, 'Feira', 86, 'Alimentação', 'Mercado', d(12), 'debito'); g(R, 'Gasolina', 180, 'Transporte', 'Combustível', d(9)); g(T, 'Farmácia', 64.9, 'Saúde', 'Farmácia', d(14), 'debito');
  g(R, 'Mercado do mês', 612.35, 'Alimentação', 'Mercado', d(20, 1), ...k(nu, 1, 0)); g(R, 'Almoço de domingo', 92, 'Alimentação', 'Restaurante', d(14), ...k(nu, 1, 1)); g(R, 'Mercado', 214.7, 'Alimentação', 'Mercado', hoje, ...k(nu, 1, 1));
  g(R, 'Geladeira', 2899, 'Casa', 'Eletrodomésticos', d(12, 4), ...k(nu, 10, -3)); g(R, 'Tênis', 359.7, 'Vestuário', 'Calçados', hoje, ...k(nu, 3, 1)); g(T, 'Sofá', 4188, 'Casa', 'Móveis', d(20, 9), ...k(it, 12, -8)); g(R, 'Pneus', 1260, 'Transporte', 'Manutenção', d(2, 1), ...k(it, 6, 0));
  g(R, '[rec] Academia', 59.99, 'Saúde', 'Consultas', d(10), ...k(nu, 1, 1)); g(T, '[rec] Plano do celular', 35, 'Moradia', 'Internet', d(12), ...k(it, 1, 1));
  g(T, 'Presente da sobrinha', 120, 'Lazer', 'Presentes', d(13), 'vale');
  const e = (pessoa, tipo, valor, data) => por('entradas', { pessoa, tipo, descricao: '', valor, data });
  e(T, 'Salário', 4100, d(5)); e(R, 'Salário', 3720, d(5)); e(R, 'Adiantamento', 2480, d(15)); e(T, 'Vale-presente', 300, d(6));
  const c = (nome, dono, rende, ini, dep, taxa) => {
    const conta_id = por('contas', { nome, dono, rende, tipo: 'guardado' }), pessoa = dono === T ? T : R; let s = ini;
    por('movimentos', { conta_id, pessoa, tipo: 'saldo', valor: s, data: d(1, 5) });
    for (let i = 4; i >= 0; i--) {
      por('movimentos', { conta_id, pessoa, tipo: 'guardei', valor: dep, data: d(6, i) });
      s = Math.round((s + dep) * (1 + taxa) * 100) / 100;
      por('movimentos', { conta_id, pessoa, tipo: 'saldo', valor: s, data: d(15, i) });
    }
  };
  c('Caixinha Nubank', R, '100% do CDI', 9800, 400, .0085); c('Tesouro Selic', R, 'Selic', 7000, 150, .0086); c('Poupança Itaú', T, 'Poupança', 4200, 200, .0058);
  const cc = por('contas', { nome: 'Conta corrente Itaú', dono: T, rende: '', tipo: 'corrente' });
  por('movimentos', { conta_id: cc, pessoa: T, tipo: 'saldo', valor: 1840.5, data: d(10) });
  return db;
}
let ex = null;
const salvarEx = () => localStorage.setItem(EXEMPLO, JSON.stringify(ex));
export const demonstracao = {
  demo: true,
  async sair() { localStorage.removeItem(EXEMPLO); ex = null; },
  async carregar() {
    if (!ex) { try { ex = JSON.parse(localStorage.getItem(EXEMPLO)); } catch { /* recria */ } ex ||= exemplo(); salvarEx(); }
    return structuredClone(ex);
  },
  async inserir(t, o) {
    if (['categorias', 'cartoes', 'contas'].includes(t) && ex[t].some((x) => x.nome === o.nome)) throw new Error('Já existe um item com esse nome.');
    const x = { id: id(), criado_em: new Date().toISOString(), ...o }; ex[t].push(x); salvarEx(); return x;
  },
  async alterar(t, i, o) { const x = ex[t].find((y) => y.id === i); Object.assign(x, o); salvarEx(); return x; },
  async excluir(t, i) {
    if (ex.gastos.some((g) => (t === 'cartoes' && g.cartao_id === i) || (t === 'categorias' && g.categoria_id === i))) throw new Error('Não dá para excluir: há lançamentos usando este item.');
    if (t === 'categorias') ex.subcategorias = ex.subcategorias.filter((s) => s.categoria_id !== i);
    if (t === 'contas') ex.movimentos = ex.movimentos.filter((s) => s.conta_id !== i);
    if (t === 'subcategorias') for (const g of ex.gastos) if (g.subcategoria_id === i) g.subcategoria_id = null;
    ex[t] = ex[t].filter((x) => x.id !== i); salvarEx();
  },
};
