// Testes do Contas.gs: ligar, trocar, conferir e desligar cada serviço pelo app, e o publicador.
// Nada sai para a internet: todos os serviços são de mentira. Rodar: node appsscript/teste_contas.js
const fs = require('fs'), path = require('path'), { PLANILHA, PROJETO, formatDate, parseDate } = require('./teste_fuso.js');
const ler = f => fs.readFileSync(path.join(__dirname, f), 'utf8'), codigo = ['Formulario.gs', 'Agente.gs', 'Instagram.gs', 'Canais.gs', 'Curiosidades.gs', 'Contas.gs', 'Fichas.gs'].map(ler).join('\n');
const INICIO = Date.UTC(2026, 11, 25, 12, 0), T = 'x'.repeat(50);
// as chaves que cada serviço de mentira aceita
const BOAS = {
  fotos: { SUPABASE_URL: 'https://abcdefgh.supabase.co', SUPABASE_ANON_KEY: 'anon' + T, AGENTE_EMAIL: 'app@loja.com', AGENTE_SENHA: 'segredo1' },
  ia: { ANTHROPIC_API_KEY: 'sk-ant-' + T }, instagram: { INSTAGRAM_TOKEN: 'IG' + T }, facebook: { FACEBOOK_PAGINA: '1234567890', FACEBOOK_TOKEN: 'FB' + T },
  site: { SHOPIFY_LOJA: 'cairo', SHOPIFY_CLIENT_ID: 'id' + T, SHOPIFY_CLIENT_SECRET: 'sec' + T },
  mercadolivre: { ML_APP_ID: '7788990011', ML_SECRET: 'ml' + T, ML_RETORNO: 'https://script.google.com/macros/s/x/exec' }
};
const IG_FACE = 'EAA' + T, FB_PESSOA = 'EAAP' + T;
const SEGREDOS = [IG_FACE, FB_PESSOA].concat(Object.values(BOAS).flatMap(o => Object.entries(o)).filter(([k]) => /KEY|SENHA|TOKEN|SECRET/.test(k)).map(([, v]) => v), 'REFRESH-1', 'ACESSO-1');

function carregar({ props = {}, leitura = false, acesso = true, url = 'https://script.google.com/macros/s/x/exec', semGatilho = false, mexer = c => c, tela = ler('Formulario.html') } = {}) {
  const g = { relogio: INICIO, props: { ...props }, cache: {}, guardadas: {}, log: [], idas: [], gatilhos: [], fora: '', contasIg: [{ id: '178', username: 'cairobikes' }], abas: { 'Consignações': [['ID_Consignação', 'ID_Bike', 'Tipo', 'Item / Produto', 'Proprietário', 'Valor (R$)', 'Status', 'Data Entrada', 'Data Saída']], 'Bicicletas': [['ID_Bike']], 'Componentes': [['ID_Componente']], 'Proprietários': [['ID_Cliente', 'Nome']] } };
  class Relogio extends Date { constructor(...a) { a.length ? super(...a) : super(g.relogio); } static now() { return g.relogio; } }
  const aba = n => { const m = g.abas[n]; return { getLastRow: () => m.length, getMaxRows: () => 1000, getMaxColumns: () => 26, getLastColumn: () => Math.max(...m.map(r => r.length)), appendRow: r => m.push([...r]), setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) { const o = { getValue: () => (m[r - 1] || [])[c - 1] ?? '', getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (m[r - 1 + i] || [])[c - 1 + j] ?? '')), setValue(v) { while (m.length < r) m.push([]); m[r - 1][c - 1] = v; return o; }, setNumberFormat: () => o }; return o; } }; };
  const ss = { getName() { if (!acesso) throw new Error('sem permissão'); return 'x'; }, getSpreadsheetTimeZone: () => PLANILHA, setSpreadsheetTimeZone() { if (leitura) throw new Error('You do not have permission'); }, getSheetByName: n => g.abas[n] ? aba(n) : null, insertSheet: n => { g.abas[n] = []; return aba(n); } };
  const R = (c, d) => ({ getResponseCode: () => c, getContentText: () => typeof d === 'string' ? d : JSON.stringify(d) });
  const rede = (u, op = {}) => {
    const h = op.headers || {}, quem = /supabase/.test(u) ? 'fotos' : /anthropic/.test(u) ? 'ia' : /graph\.instagram/.test(u) ? 'instagram' : /graph\.facebook/.test(u) ? 'facebook' : /myshopify/.test(u) ? 'site' : 'mercadolivre', b = BOAS[quem];
    g.idas.push((op.method || 'get') + ' ' + u); if (g.fora === quem) throw new Error('Address unavailable: ' + u);
    if (quem === 'fotos') {
      if (/auth\/v1/.test(u)) { const d = JSON.parse(op.payload); return h.apikey === b.SUPABASE_ANON_KEY && d.email === b.AGENTE_EMAIL && d.password === b.AGENTE_SENHA ? R(200, { access_token: 'JWT' }) : R(400, { error: 'invalid_grant' }); }
      if (/public\/posts/.test(u)) return R(g.semPublico ? 400 : 200, 'jpg'); if (op.method === 'delete') return R(200, []);
      if (g.semPasta) return R(400, { error: 'Bucket not found' }); g.guardadas[u] = 1; return R(200, {});
    }
    if (quem === 'ia') return h['x-api-key'] !== b.ANTHROPIC_API_KEY ? R(401, {}) : g.semModelo ? R(404, {}) : g.engasgou ? R(529, {}) : R(200, { id: 'm' });
    // token do login do Facebook: a conta vem numa lista, em outro endereço
    if (h.Authorization === 'Bearer ' + IG_FACE && quem === 'facebook') return g.venceu ? R(400, { error: { code: 190 } }) : /assigned/.test(u) ? R(200, { data: g.contasIg }) : /limit/.test(u) ? R(200, { data: [{ quota_usage: 2 }] }) : /accounts/.test(u) ? R(200, { data: [] }) : R(400, { error: { code: 100 } });
    if (quem === 'instagram') { if (h.Authorization !== 'Bearer ' + b.INSTAGRAM_TOKEN || g.venceu) return R(400, { error: { code: 190, message: 'x' } }); if (/media_type/.test(u)) return R(200, { data: g.midias || [] }); return /limit/.test(u) ? (g.semPermissao ? R(403, { error: { code: 10 } }) : R(200, { data: [{ quota_usage: 2 }] })) : R(200, { user_id: 178, username: 'cairobikes' }); }
    // Facebook: o token da Página, ou o de um usuário, que alcança as Páginas dele
    if (quem === 'facebook') {
      const pessoa = h.Authorization === 'Bearer ' + FB_PESSOA, pagina = h.Authorization === 'Bearer ' + b.FACEBOOK_TOKEN;
      if (!pessoa && !pagina) return R(400, { error: { code: 190 } });
      if (/debug_token/.test(u)) return g.semDebug ? R(400, { error: { code: 100 } }) : R(200, { data: { is_valid: true, expires_at: g.vence || 0, scopes: g.escopos } });
      if (/\/me\?/.test(u)) return R(200, pessoa ? { id: '55', name: 'App da loja' } : { id: b.FACEBOOK_PAGINA, name: 'Cairo Bikes' });
      if (/me\/accounts/.test(u)) return pessoa ? R(200, { data: g.paginas || [{ id: b.FACEBOOK_PAGINA, name: 'Cairo Bikes', access_token: b.FACEBOOK_TOKEN }] }) : R(400, { error: { code: 100 } });
      if (/access_token/.test(u)) return g.direto ? R(200, { name: 'Cairo Bikes', access_token: b.FACEBOOK_TOKEN }) : R(400, { error: { code: 100 } });
      if (!u.includes(b.FACEBOOK_PAGINA)) return R(400, { error: { code: 100, message: 'Unsupported get request' } });
      return R(200, { name: 'Cairo Bikes', data: [] });
    }
    if (quem === 'site') { if (/oauth/.test(u)) return op.payload.client_secret === b.SHOPIFY_CLIENT_SECRET && op.payload.client_id === b.SHOPIFY_CLIENT_ID ? R(200, { access_token: 'SHOP' }) : R(g.codigoShop || 400, g.motivoShop || 'invalid'); if (/accessScopes/.test(op.payload)) return R(200, { data: { currentAppInstallation: { accessScopes: ['write_products', 'write_files', 'write_inventory', 'read_locations', 'write_publications'].filter(x => !(g.faltaEscopo || []).includes(x)).map(handle => ({ handle })) } } }); return R(200, g.semEscopo ? { errors: [{ message: 'Access denied for locations' }] } : { data: { locations: { nodes: g.semLocal ? [] : [{ id: 1 }] } } }); }
    if (/oauth/.test(u)) return op.payload.client_secret === b.ML_SECRET && (op.payload.code === 'BOM' || /^REFRESH/.test(op.payload.refresh_token)) ? R(200, { access_token: 'ACESSO-1', refresh_token: 'REFRESH-1', expires_in: 21600 }) : R(400, { error: g.erroMl || 'invalid_grant' });
    return h.Authorization === 'Bearer ACESSO-1' ? R(200, { nickname: 'CAIROBIKES' }) : R(401, {});
  };
  const p2 = x => String(x).padStart(2, '0');
  const ctx = {
    Date: Relogio, console: { warn: t => g.log.push(String(t)), log() {} }, Logger: { log: (f, ...a) => g.log.push(String(f).replace(/%s/g, () => a.shift())) },
    HtmlService: { createHtmlOutput: h => ({ h, setTitle() { return this; }, addMetaTag(n, v) { this[n] = v; return this; } }), createHtmlOutputFromFile(n) { if (n !== 'Formulário_visual') throw new Error('No HTML file named ' + n); return { getContent: () => tela }; } }, SpreadsheetApp: { getActive: () => Object.assign(ss, { getSheets: () => [], getSpreadsheetLocale: () => 'pt_BR' }), flush() {}, create: () => ({ getId: () => 'copia1', getSheets: () => [], rename() {}, setSpreadsheetLocale() {}, setSpreadsheetTimeZone() {} }) },
    LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock() {} }), getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => g.props[k] || null, setProperty: (k, v) => { g.props[k] = v; }, deleteProperty: k => { delete g.props[k]; } }), getUserProperties: () => ({ getProperty: () => null }) },
    CacheService: { getScriptCache: () => ({ get: k => g.cache[k] || null, put: (k, v) => { g.cache[k] = v; }, remove: k => { delete g.cache[k]; }, removeAll: ks => ks.forEach(k => delete g.cache[k]) }) },
    Session: { getScriptTimeZone: () => PROJETO, getActiveUser: () => ({ getEmail: () => 'cairo@loja.com' }), getEffectiveUser: () => ({ getEmail: () => 'cairo@loja.com' }) },
    ScriptApp: { getService: () => ({ getUrl: () => url }), getProjectTriggers: () => g.gatilhos.slice(), deleteTrigger: t => { g.gatilhos = g.gatilhos.filter(x => x !== t); },
      newTrigger: f => ({ timeBased: () => ({ everyMinutes: m => ({ create() { if (semGatilho) throw new Error('Authorization is required'); g.gatilhos.push({ getHandlerFunction: () => f, m }); } }), everyHours: h => ({ create() { g.gatilhos.push({ getHandlerFunction: () => f, h }); } }) }) }) },
    Utilities: { sleep: n => { g.relogio += n; }, getUuid: () => 'uuid-1', base64Decode: x => x, formatDate, parseDate },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail() {} }, UrlFetchApp: { fetch: rede, fetchAll: rs => rs.map(r => rede(r.url, r)) }
  };
  Object.assign(g, new Function(...Object.keys(ctx), mexer(codigo) + '\nreturn { partesVelhas_, estadoContas, conferirConta, salvarConta, desligarConta, ligarPublicador, prepararTudo, publicarPosts, listarPosts, linkMercadoLivre, receberMercadoLivre_, prop_, perfilDoInstagram, lerErros, salvarErros, limparErros, CONTAS, contasRuins_, vigiarContas_ };')(...Object.values(ctx)));
  g.conta = id => g.estadoContas().find(c => c.id === id);
  g.salvar = (id, o) => g.salvarConta({ id, valores: { ...BOAS[id], ...o } });
  return g;
}
const TODAS = Object.assign({}, ...Object.values(BOAS), { ML_REFRESH: 'REFRESH-0' });

let falhas = 0, total = 0;
function caso(nome, fn) { total++; try { fn(); if (process.argv[2] === '-v') console.log('  ✓ ' + nome); } catch (e) { falhas++; console.log('  ✗ ' + nome + ': ' + e.message); } }
function igual(a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('esperado ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); }
function falha(fn, trecho) { try { fn(); } catch (e) { if (!e.message.includes(trecho)) throw new Error('erro errado: ' + e.message); return e.message; } throw new Error('deveria ter recusado'); }

// ------------------------------------------------------------- começando do zero
caso('sem nada ligado, a lista diz para que serve cada um', () => { const e = carregar().estadoContas(); igual(e.map(c => c.id), ['relogio', 'fotos', 'ia', 'instagram', 'facebook', 'site', 'mercadolivre']); igual(e.map(c => c.estado).join(), Array(7).fill('falta').join()); igual(e.every(c => c.texto.length > 20 && c.texto.length < 90), true); });
caso('a lista não faz nenhuma chamada na rede', () => { const g = carregar({ props: TODAS }); g.estadoContas(); igual(g.idas, []); });
caso('toda conta tem passo a passo e campos com nome', () => carregar().CONTAS.forEach(c => { if (c.passos.length < 2 || !c.campos.length || c.campos.some(f => f.length < 4 || !f[1] || !(f[2] instanceof RegExp))) throw new Error(c.id); }));

// ------------------------------------------------------------------ ligar
for (const [id, dito] of [['fotos', 'As fotos dos posts são guardadas aqui.'], ['ia', 'Lê a descrição e as fotos da bike.'], ['instagram', 'Conectado à conta @cairobikes.'], ['facebook', 'Conectado à Página Cairo Bikes.'], ['site', 'O app cria o produto como rascunho.']])
  caso('liga ' + id + ' e anota quem ligou', () => { const g = carregar(), c = g.salvar(id).find(x => x.id === id); igual([c.estado, c.texto, c.quem, c.quando], ['ligada', dito, 'cairo@loja.com', '2026-12-25T09:00']); for (const k in BOAS[id]) igual(g.props[k], BOAS[id][k]); });
caso('espaço, aspas e endereço inteiro colados junto são limpos', () => {
  const g = carregar(); g.salvar('ia', { ANTHROPIC_API_KEY: '  "sk-ant-' + T + '" \n' }); igual(g.props.ANTHROPIC_API_KEY, 'sk-ant-' + T);
  g.salvar('site', { SHOPIFY_LOJA: 'https://Cairo.myshopify.com/admin' }); igual(g.props.SHOPIFY_LOJA, 'cairo'); g.salvar('fotos', { SUPABASE_URL: 'https://abcdefgh.supabase.co//' }); igual(g.props.SUPABASE_URL, 'https://abcdefgh.supabase.co');
});
caso('aspas numa senha fazem parte dela', () => { const g = carregar(); falha(() => g.salvar('fotos', { AGENTE_SENHA: '"segredo1"' }), 'não aceitou'); });
caso('a foto de teste é apagada', () => { const g = carregar(); g.salvar('fotos'); igual(g.idas.some(i => /^delete/.test(i)), true); });

// ------------------------------------------------------------ chave que não presta
for (const [id, o, m] of [['ia', { ANTHROPIC_API_KEY: 'sk-ant-' + 'y'.repeat(50) }, 'não reconheceu'], ['ia', { ANTHROPIC_API_KEY: 'abc' }, 'começa com sk-ant-'], ['instagram', { INSTAGRAM_TOKEN: 'z'.repeat(60) }, 'não reconheceu este token. Copie'], ['instagram', { INSTAGRAM_TOKEN: 'curto' }, 'incompleto'],
  ['facebook', { FACEBOOK_PAGINA: 'cairobikes' }, 'apenas dígitos'], ['facebook', { FACEBOOK_TOKEN: 'z'.repeat(60) }, 'não reconheceu este token'], ['site', { SHOPIFY_CLIENT_SECRET: 'z'.repeat(40) }, 'recusou o acesso'], ['site', { SHOPIFY_LOJA: 'cairo.com.br/x' }, 'começo do endereço'],
  ['fotos', { AGENTE_SENHA: 'errada123' }, 'não aceitou o e-mail, a senha'], ['fotos', { SUPABASE_URL: 'https://malandro.com' }, 'supabase.co'], ['fotos', { SUPABASE_URL: 'https://x.supabase.co.malandro.com' }, 'supabase.co'], ['fotos', { SUPABASE_URL: 'http://abcdefgh.supabase.co' }, 'supabase.co'], ['mercadolivre', { ML_RETORNO: 'https://malandro.com/exec' }, 'endereço deste app'],
  ['mercadolivre', { ML_RETORNO: 'https://script.google.com/macros/s/x/dev' }, '/exec'], ['ia', { ANTHROPIC_API_KEY: '' }, 'Preencha: Chave da Anthropic']])
  caso('recusa em ' + id + ': ' + m, () => { const g = carregar(); falha(() => g.salvar(id, o), m); igual(Object.keys(g.props), []); });
caso('Instagram pelo login do Facebook: liga, diz a conta e cai com aviso', () => {
  const g = carregar(), c = g.salvar('instagram', { INSTAGRAM_TOKEN: IG_FACE }).find(x => x.id === 'instagram'); igual([c.estado, c.texto, g.props.INSTAGRAM_TOKEN, JSON.stringify(c).includes(IG_FACE)], ['ligada', 'Conectado à conta @cairobikes.', IG_FACE, false]);
  g.venceu = true; igual(g.conferirConta('instagram').find(x => x.id === 'instagram').estado, 'erro'); igual(g.log.join().includes(IG_FACE), false);
});
caso('Instagram pelo login do Facebook: nenhuma conta ou mais de uma não é guardado', () => {
  for (const [l, m] of [[[], 'Este token não dá acesso a nenhuma conta do Instagram. Vincule a conta da loja ao aplicativo no portfólio da Meta e gere outro'], [[{ id: '1', username: 'loja' }, { id: '2', username: 'pessoal' }], '@loja, @pessoal']]) { const g = carregar(); g.contasIg = l; falha(() => g.salvar('instagram', { INSTAGRAM_TOKEN: IG_FACE }), m); igual(Object.keys(g.props), []); }
});
caso('trocar o token por um do outro login muda o endereço na hora', () => {
  const g = carregar({ props: { ...TODAS } }); g.conferirConta('instagram'); igual(/graph\.instagram/.test(g.cache.conta_ig), true); g.salvar('instagram', { INSTAGRAM_TOKEN: IG_FACE }); igual([/graph\.facebook/.test(g.cache.conta_ig), g.conta('instagram').estado], [true, 'ligada']);
});
caso('chave ruim não derruba a que funcionava', () => {
  const g = carregar({ props: { ...TODAS } }); falha(() => g.salvar('instagram', { INSTAGRAM_TOKEN: 'z'.repeat(60) }), 'não reconheceu'); igual([g.props.INSTAGRAM_TOKEN, g.prop_('INSTAGRAM_TOKEN'), g.conferirConta('instagram').find(c => c.id === 'instagram').estado], [BOAS.instagram.INSTAGRAM_TOKEN, BOAS.instagram.INSTAGRAM_TOKEN, 'ligada']);
});
caso('acesso conseguido com a chave recusada não fica guardado', () => { const g = carregar(); g.semPasta = true; falha(() => g.salvar('fotos'), 'posts.sql'); igual(g.cache.token_agente, undefined); });
caso('site: diz pelo nome as permissões que faltam, e liga quando elas entram', () => {
  const g = carregar(); g.faltaEscopo = ['write_files']; falha(() => g.salvar('site'), 'está sem write_files. Em dev.shopify.com'); g.faltaEscopo = ['write_files', 'read_locations', 'write_publications']; falha(() => g.salvar('site'), 'está sem write_files, read_locations e write_publications.'); igual(g.props, {});
  g.faltaEscopo = []; g.salvar('site'); igual(g.props.SHOPIFY_LOJA, 'cairo');
});
caso('serviço fora do ar não guarda nada e explica', () => { const g = carregar(); g.fora = 'site'; igual(/myshopify|Address/.test(falha(() => g.salvar('site'), 'não respondeu')), false); igual(g.props, {}); });
caso('pasta que não é pública é avisada', () => { const g = carregar(); g.semPublico = true; falha(() => g.salvar('fotos'), 'posts.sql'); });
caso('token sem permissão de publicar é recusado', () => { const g = carregar(); g.semPermissao = true; falha(() => g.salvar('instagram'), 'Sem permissão para publicar. Gere um novo token com a permissão de publicar conteúdo'); });
caso('chave da IA sem o modelo é recusada', () => { const g = carregar(); g.semModelo = true; falha(() => g.salvar('ia'), 'Chave sem acesso ao modelo'); });
caso('Shopify sem permissão e sem local de estoque', () => { let g = carregar(); g.semEscopo = true; falha(() => g.salvar('site'), 'Falta uma permissão'); g = carregar(); g.semLocal = true; falha(() => g.salvar('site'), 'local de estoque'); });

// ------------------------------------------- o que pode dar errado com as contas de verdade
const TOKENP = { FACEBOOK_PAGINA: '', FACEBOOK_TOKEN: FB_PESSOA }, LOJA = BOAS.facebook;
caso('Facebook: token de usuário vira o da Página, sem precisar do número', () => { const g = carregar(), c = g.salvar('facebook', TOKENP).find(x => x.id === 'facebook'); igual([c.estado, c.texto, g.props.FACEBOOK_PAGINA, g.props.FACEBOOK_TOKEN], ['ligada', 'Conectado à Página Cairo Bikes.', LOJA.FACEBOOK_PAGINA, LOJA.FACEBOOK_TOKEN]); igual(Object.values(g.props).join().includes(FB_PESSOA), false); });
caso('Facebook: token da Página também dispensa o número', () => { const g = carregar(); g.salvar('facebook', { FACEBOOK_PAGINA: '' }); igual(g.props.FACEBOOK_PAGINA, LOJA.FACEBOOK_PAGINA); });
caso('Facebook: usuário que não lista a Página mas a alcança pelo número', () => { const g = carregar(); g.paginas = []; g.direto = true; g.salvar('facebook', { FACEBOOK_TOKEN: FB_PESSOA }); igual(g.props.FACEBOOK_TOKEN, LOJA.FACEBOOK_TOKEN); });
caso('Facebook: nenhuma Página, duas Páginas e número de outra', () => {
  let g = carregar(); g.paginas = []; falha(() => g.salvar('facebook', TOKENP), 'não dá acesso a nenhuma Página'); falha(() => g.salvar('facebook', { FACEBOOK_TOKEN: FB_PESSOA }), 'não dá acesso à Página 1234567890'); igual(g.props, {});
  g.paginas = [{ id: '11111', name: 'Pessoal', access_token: 'a' }, { id: LOJA.FACEBOOK_PAGINA, name: 'Cairo Bikes', access_token: LOJA.FACEBOOK_TOKEN }]; falha(() => g.salvar('facebook', TOKENP), 'mais de uma Página: Pessoal (11111), Cairo Bikes (1234567890)'); igual(g.props, {});
  g.salvar('facebook', { FACEBOOK_TOKEN: FB_PESSOA }); igual(g.props.FACEBOOK_TOKEN, LOJA.FACEBOOK_TOKEN);
  g = carregar(); falha(() => g.salvar('facebook', { FACEBOOK_PAGINA: '999999' }), 'é da Página Cairo Bikes, de número 1234567890'); igual(g.props, {});
});
caso('Facebook: token que vence em horas ou sem permissão não é guardado', () => {
  const g = carregar(); g.vence = (INICIO + 3600000) / 1000; falha(() => g.salvar('facebook', TOKENP), 'vence em 25/12 às 10:00'); g.vence = 0; g.escopos = ['pages_read_engagement']; falha(() => g.salvar('facebook', TOKENP), 'sem pages_manage_posts'); igual(g.props, {});
  g.semDebug = true; g.salvar('facebook', TOKENP); igual(g.conta('facebook').estado, 'ligada');
});
caso('Facebook: trocar para um token de outra Página recusa pelo número digitado e aceita com ele vazio', () => { const g = carregar({ props: { FACEBOOK_PAGINA: '22222', FACEBOOK_TOKEN: 'velho' } }); falha(() => g.salvar('facebook', { FACEBOOK_PAGINA: '22222' }), 'Confira o número'); g.salvar('facebook', { FACEBOOK_PAGINA: '' }); igual(g.props.FACEBOOK_PAGINA, LOJA.FACEBOOK_PAGINA); });
for (const [motivo, c, m] of [['app_not_installed', 400, 'ainda não está instalado na loja'], ['application_cannot_be_found', 400, 'não encontrou esse Client ID'], ['shop_not_permitted', 400, 'mesma organização'], ['Not Found', 404, 'não encontrou essa loja'], ['x', 503, 'não respondeu (503)'], ['x', 400, 'Confira o endereço da loja, o Client ID e o Client secret']])
  caso('Shopify recusa: ' + motivo + ' ' + c, () => { const g = carregar(); g.motivoShop = motivo; g.codigoShop = c; const e = falha(() => g.salvar('site', { SHOPIFY_CLIENT_ID: 'z'.repeat(20) }), m); igual([/SHOPIFY_/.test(e), g.props], [false, {}]); });
caso('endereço da loja copiado do painel da Shopify é entendido', () => { const g = carregar(); for (const u of ['https://admin.shopify.com/store/cairo/products?x=1', 'admin.shopify.com/store/cairo', 'cairo.myshopify.com']) { g.salvar('site', { SHOPIFY_LOJA: u }); igual(g.props.SHOPIFY_LOJA, 'cairo'); } });
caso('Mercado Livre: cada recusa do login diz o que fazer, e a ligação de antes fica', () => {
  const g = carregar({ props: { ...TODAS } });
  for (const [erro, m] of [['invalid_grant', 'endereço de retorno'], ['invalid_client', 'não reconheceu o ID'], ['invalid_operator_user_id', 'colaborador']]) { g.erroMl = erro; g.linkMercadoLivre(); igual([g.receberMercadoLivre_({ code: 'RUIM', state: 'uuid-1' }).h.includes(m), g.props.ML_REFRESH], [true, 'REFRESH-0']); }
  igual([g.receberMercadoLivre_({ error: 'access_denied', state: 'x' }).h.includes('não foi concluído'), g.receberMercadoLivre_({ error: 'invalid_operator_user_id', state: 'x' }).h.includes('colaborador')], [true, true]);
  g.linkMercadoLivre(); igual(g.receberMercadoLivre_({ code: 'BOM', state: 'uuid-1' }).h.includes('conectado à conta CAIROBIKES.'), true);
});

// ------------------------------------------------------------------ trocar
caso('campo vazio mantém o que estava', () => { const g = carregar({ props: { ...BOAS.facebook } }); g.salvarConta({ id: 'facebook', valores: { FACEBOOK_TOKEN: '' } }); igual([g.props.FACEBOOK_PAGINA, g.props.FACEBOOK_TOKEN], Object.values(BOAS.facebook)); });
caso('token novo do Instagram recomeça a contagem da renovação', () => { const g = carregar({ props: { INSTAGRAM_TOKEN: 'v'.repeat(60), INSTAGRAM_RENOVADO: '1' } }); g.salvar('instagram'); igual(g.props.INSTAGRAM_RENOVADO, undefined); });
caso('conta de antes guardada na memória não aparece no lugar da nova', () => { const g = carregar(); g.cache.conta_ig = '{"id":"9","nome":"velha"}'; igual(g.salvar('instagram').find(c => c.id === 'instagram').texto, 'Conectado à conta @cairobikes.'); });

// ------------------------------------------------------------- Mercado Livre
caso('Mercado Livre: guarda, pede para entrar, e entra', () => {
  const g = carregar(); igual(g.conta('mercadolivre').campos.find(c => c.chave === 'ML_RETORNO').valor, 'https://script.google.com/macros/s/x/exec');
  igual(g.salvar('mercadolivre').find(c => c.id === 'mercadolivre').estado, 'entrar'); const u = new URL(g.linkMercadoLivre()); igual([u.searchParams.get('client_id'), u.searchParams.get('redirect_uri')], ['7788990011', BOAS.mercadolivre.ML_RETORNO]);
  igual(/Mercado Livre conectado/.test(g.receberMercadoLivre_({ code: 'BOM', state: 'uuid-1' }).h), true); const c = g.conta('mercadolivre'); igual([c.estado, c.texto], ['ligada', 'Conectado à conta CAIROBIKES.']);
});
caso('trocar a chave do Mercado Livre pede para entrar de novo', () => { const g = carregar({ props: { ...TODAS, ML_ACESSO: '{}' } }); g.salvar('mercadolivre', { ML_APP_ID: '1111111111' }); igual([g.conta('mercadolivre').estado, g.props.ML_REFRESH, g.props.ML_ACESSO], ['entrar', undefined, undefined]); });
caso('guardar sem mudar nada não desliga', () => { const g = carregar({ props: { ...TODAS } }); g.salvar('mercadolivre'); igual([g.conta('mercadolivre').estado, !!g.props.ML_REFRESH], ['ligada', true]); });
caso('endereço de teste não é sugerido como retorno', () => igual(carregar({ url: 'https://script.google.com/macros/s/x/dev' }).conta('mercadolivre').campos.find(c => c.chave === 'ML_RETORNO').valor, ''));

// ------------------------------------------------------------ segredo não volta
caso('nenhuma resposta traz chave, senha ou token', () => {
  const g = carregar({ props: { ...TODAS } }), saem = [g.estadoContas(), g.salvar('instagram'), g.salvar('fotos'), g.salvar('mercadolivre'), g.conferirConta('site'), g.listarPosts(), g.ligarPublicador()]; g.venceu = true; saem.push(g.conferirConta('instagram')); saem.push(g.log);
  const t = JSON.stringify(saem); SEGREDOS.forEach(s => { if (t.includes(s)) throw new Error('vazou ' + s.slice(0, 8)); });
});
caso('mensagem de erro também não traz a chave', () => { const g = carregar(), ruim = 'sk-ant-' + 'q'.repeat(40); igual(falha(() => g.salvar('ia', { ANTHROPIC_API_KEY: ruim }), 'não reconheceu').includes('qqqq'), false); igual(JSON.stringify(g.log).includes('qqqq'), false); });
caso('a tela sabe só que existe', () => { const c = carregar({ props: { ...TODAS } }).conta('fotos').campos; igual(c.filter(x => x.segredo).map(x => [x.chave, x.tem, x.valor]), [['SUPABASE_ANON_KEY', true, ''], ['AGENTE_SENHA', true, '']]); });

// ----------------------------------------------------------------- quem pode
caso('quem só vê a planilha não liga, não desliga e não cria acionador', () => { const g = carregar({ leitura: true, props: { ...TODAS } }); for (const f of [() => g.salvar('ia'), () => g.desligarConta('ia'), () => g.ligarPublicador(), () => g.prepararTudo()]) falha(f, 'Sua conta não pode editar a planilha. Solicite acesso ao proprietário'); igual([g.props.ANTHROPIC_API_KEY, g.gatilhos.length], [BOAS.ia.ANTHROPIC_API_KEY, 0]); });
caso('sem acesso à planilha não vê nem o estado', () => { const g = carregar({ acesso: false }); for (const f of [() => g.estadoContas(), () => g.conferirConta('ia'), () => g.salvar('ia'), () => g.ligarPublicador()]) falha(f, 'não tem acesso'); });
caso('sem acesso, conferir não chama serviço nem muda a anotação', () => { const g = carregar({ acesso: false, props: { ...TODAS } }); falha(() => g.conferirConta('ia'), 'não tem acesso'); igual([g.idas.length, g.props.CONTA_ia], [0, undefined]); });
caso('serviço engasgado não conta como chave boa', () => { const g = carregar(); g.engasgou = true; falha(() => g.salvar('ia'), 'não respondeu (529)'); igual(g.props, {}); });
for (const id of ['cofre', '', 'constructor', '__proto__']) caso('conta inventada: ' + (id || 'vazia'), () => { const g = carregar(); falha(() => g.salvarConta({ id, valores: { ANTHROPIC_API_KEY: 'x' } }), 'desconhecida'); falha(() => g.desligarConta(id), 'desconhecida'); });
caso('propriedade que não é da conta é ignorada', () => { const g = carregar(); g.salvar('ia', { ML_SECRET: 'invasor' + T, POSTS_RELOGIO: '9' }); igual([g.props.ML_SECRET, g.props.POSTS_RELOGIO], [undefined, undefined]); });

// ---------------------------------------------------------- conferir e desligar
caso('conta que caiu vira erro com o motivo, e volta ao normal', () => {
  const g = carregar({ props: { ...TODAS } }); g.venceu = true; let c = g.conferirConta('instagram').find(x => x.id === 'instagram'); igual([c.estado, /expirou ou foi revogado\. Gere um novo token no painel da Meta|Este link expirou ou já foi usado\. Volte ao app e conecte novamente/.test(c.texto), g.contasRuins_(), g.listarPosts().contasRuins], ['erro', true, ['Instagram'], ['Instagram']]);
  g.venceu = false; c = g.conferirConta('instagram').find(x => x.id === 'instagram'); igual([c.estado, g.contasRuins_()], ['ligada', []]);
});
caso('conferir conta incompleta não chama ninguém', () => { const g = carregar({ props: { FACEBOOK_PAGINA: '1234567890' } }); igual([g.conferirConta('facebook').find(c => c.id === 'facebook').texto, g.idas.length], ['Falta: token de acesso.', 0]); });
caso('desligar apaga as chaves, a renovação e o acesso', () => { const g = carregar({ props: { ...TODAS, ML_ACESSO: '{}', INSTAGRAM_RENOVADO: '1' } }); g.desligarConta('mercadolivre'); g.desligarConta('instagram'); igual(['ML_APP_ID', 'ML_SECRET', 'ML_REFRESH', 'ML_ACESSO', 'INSTAGRAM_TOKEN', 'INSTAGRAM_RENOVADO'].filter(k => g.props[k]), []); igual([g.conta('instagram').estado, g.props.ANTHROPIC_API_KEY], ['falta', BOAS.ia.ANTHROPIC_API_KEY]); });
caso('as chaves do assistente não saem por engano', () => { const g = carregar({ props: { ...TODAS } }); falha(() => g.desligarConta('fotos'), 'assistente'); igual(g.props.SUPABASE_URL, BOAS.fotos.SUPABASE_URL); });
caso('erro antigo some quando a chave é trocada', () => { const g = carregar({ props: { INSTAGRAM_TOKEN: 'v'.repeat(60) } }); g.conferirConta('instagram'); igual(g.conta('instagram').estado, 'erro'); g.salvar('instagram'); igual(g.conta('instagram').estado, 'ligada'); });

// ------------------------------------------------------------------ publicador
caso('ligar cria um acionador de 5 em 5 minutos', () => { const g = carregar(); igual(g.ligarPublicador()[0].estado, 'indo'); igual(g.gatilhos.map(t => [t.getHandlerFunction(), t.m || t.h]), [['publicarPosts', 5], ['rondaDoApp', 1]]); g.relogio += 300000; g.publicarPosts(); igual(g.conta('relogio').estado, 'ligada'); });
caso('ligar duas vezes não cria dois', () => { const g = carregar(); g.ligarPublicador(); g.ligarPublicador(); igual(g.gatilhos.length, 2); g.publicarPosts(); g.ligarPublicador(); g.relogio += 86400000; g.publicarPosts(); igual(g.gatilhos.length, 2); });
caso('publicador de outra pessoa rodando: não cria outro', () => { const g = carregar({ props: { POSTS_RELOGIO: String(INICIO - 200000) } }); g.ligarPublicador(); igual(g.gatilhos.length, 0); });
caso('parou de rodar: troca o acionador velho por um novo', () => { const g = carregar(); g.gatilhos = [{ getHandlerFunction: () => 'publicarPosts' }, { getHandlerFunction: () => 'outra' }]; g.ligarPublicador(); igual(g.gatilhos.map(t => t.getHandlerFunction()), ['outra', 'publicarPosts', 'rondaDoApp']); });
caso('sem autorização não anota que criou', () => { const g = carregar({ semGatilho: true }); falha(() => g.ligarPublicador(), 'Authorization'); igual(g.conta('relogio').estado, 'falta'); });
caso('criado e nunca rodou: volta a dizer que está parado', () => { const g = carregar(); g.ligarPublicador(); g.relogio += 16 * 60000; igual(g.conta('relogio').estado, 'falta'); });
caso('confere as contas uma vez por dia, sem ninguém pedir', () => {
  const g = carregar({ props: { ...TODAS } }); g.publicarPosts(); const n = g.idas.length; igual(n > 5, true); g.relogio += 300000; g.publicarPosts(); igual(g.idas.length - n < 3, true); g.venceu = true; g.relogio += 86400000; g.publicarPosts(); igual(g.contasRuins_(), []); g.relogio += 300000; g.publicarPosts(); igual(g.contasRuins_(), ['Instagram']); g.venceu = false; g.relogio += 1800000; g.publicarPosts(); igual(g.contasRuins_(), ['Instagram']); g.relogio += 1800000; g.publicarPosts(); igual(g.contasRuins_(), []);
});
caso('serviço que só engasgou numa rodada não vira aviso de conta caída', () => { const g = carregar({ props: { ...TODAS } }); g.fora = 'site'; g.publicarPosts(); igual(g.contasRuins_(), []); g.fora = ''; g.relogio += 300000; g.publicarPosts(); igual(g.contasRuins_(), []); const n = g.idas.length; g.relogio += 300000; g.publicarPosts(); igual(g.idas.length - n < 3, true); });
caso('conta quebrada não para o publicador', () => { const g = carregar({ props: { ...TODAS } }); g.fora = 'fotos'; g.publicarPosts(); g.relogio += 300000; g.publicarPosts(); igual([g.contasRuins_(), g.conta('relogio').estado], [['Pasta das fotos'], 'ligada']); });

// ------------------------------------------------------------------- pelo editor
caso('prepararTudo cria as abas, liga o publicador e diz o que falta', () => {
  const g = carregar({ props: { ...BOAS.fotos } }); igual(g.prepararTudo(), false); igual(['Posts', 'Taxas', 'Kits', 'Anúncios'].filter(a => !g.abas[a]), []); igual(g.gatilhos.length, 2);
  const t = g.log.join('\n'); ['OK    Pasta das fotos', 'FALTA Instagram', 'FALTA taxa do Mercado Livre'].forEach(x => { if (!t.includes(x)) throw new Error('faltou "' + x + '" em ' + t); });
});
caso('arquivo que ficou numa versão antiga é apontado pelo nome', () => {
  const v = /^var VERSAO = '([\d.]+)'/m.exec(codigo)[1], velhos = g => { const bom = g.prepararTudo(); return [bom, g.log.filter(l => /colar novamente/.test(l)).map(l => /arquivo (\S+):/.exec(l)[1])]; };
  igual(carregar().partesVelhas_(), []);
  igual(velhos(carregar({ props: { ...TODAS }, mexer: c => c.replace("VERSAO_INSTAGRAM = '" + v, "VERSAO_INSTAGRAM = '4.0").replace(/^var VERSAO_CANAIS.*$/m, '') })), [false, ['Canais.gs', 'Instagram.gs']]);
  igual(velhos(carregar({ props: { ...TODAS }, tela: ler('Formulario.html').replace("VERSAO_TELA = '" + v, "VERSAO_TELA = '4.0") })), [false, ['Formulário_visual']]);
  igual(velhos(carregar({ props: { ...TODAS } }))[1], []);
});
caso('prepararTudo de novo não repete aba nem acionador', () => { const g = carregar({ props: { ...TODAS } }); g.prepararTudo(); const n = g.abas.Posts.length; g.prepararTudo(); igual([g.abas.Posts.length, g.gatilhos.length], [n, 2]); });

// ------------------------------------------------------ registro de erros
const ERRO = (t, o) => ({ q: '2026-12-25T09:00', t, f: 'lerFotos', a: 'estoque', d: 'iPhone, iOS 18.5', v: '5.5.6', n: 1, ...o });
caso('erro guardado perde nome entre aspas, telefone, e-mail, endereço e chave', () => {
  const g = carregar(); g.salvarErros([ERRO('Já existe outro cliente chamado "Fulano de Tal": (34) 99999-1234, fulano@x.com, https://x.com/a?token=SEGREDO e EAA' + T)]);
  const s = g.props.REGISTRO_ERROS; for (const x of ['Fulano', '99999', 'fulano', 'SEGREDO', T]) if (s.includes(x)) throw new Error('ficou ' + x + ': ' + s); igual(g.lerErros()[0].u, 'cairo');
});
caso('erro repetido soma em vez de ocupar outra linha', () => { const g = carregar(); g.salvarErros([ERRO('caiu'), ERRO('caiu', { q: '2026-12-25T10:00', n: 3 })]); g.salvarErros([ERRO('caiu')]); igual(g.lerErros().map(e => [e.n, e.q]), [[5, '2026-12-25T10:00']]); });
caso('o registro cabe na propriedade e fica com os mais novos', () => {
  const g = carregar(); for (let i = 0; i < 90; i++) g.salvarErros([ERRO('ação número ' + i + ' ' + 'ç ã é '.repeat(40), { q: '2026-12-25T' + String(10 + Math.floor(i / 60)) + ':' + String(i % 60).padStart(2, '0') })]);
  if (Buffer.byteLength(g.props.REGISTRO_ERROS) > 9000) throw new Error(Buffer.byteLength(g.props.REGISTRO_ERROS) + ' bytes'); const xs = g.lerErros(); if (xs.length < 5 || !/número 89/.test(xs[xs.length - 1].t)) throw new Error(xs.length + ' ' + xs[xs.length - 1].t);
});
caso('lista torta não derruba nem apaga o que havia', () => { const g = carregar(); g.salvarErros([ERRO('caiu')]); g.salvarErros([null, 7, 'x', {}, { t: '' }, { t: 'outro', q: 'ontem', n: 'mil' }]); igual(g.lerErros().map(e => [e.t, e.n]), [['caiu', 1], ['outro', 1]]); falha(() => g.salvarErros('x'), 'inválido'); g.props.REGISTRO_ERROS = '{ruim'; igual(g.lerErros(), []); });
caso('quem só vê a planilha anota erro, mas não limpa; estranho não faz nada', () => { const g = carregar({ leitura: true }); igual(g.salvarErros([ERRO('caiu')]), 1); falha(() => g.limparErros(), 'não pode editar'); const e = carregar({ acesso: false }); for (const f of ['lerErros', 'salvarErros', 'limparErros', 'perfilDoInstagram']) falha(() => e[f]([]), 'não tem acesso'); });
caso('limpar esvazia o registro, e ele não aparece nas contas', () => { const g = carregar({ props: { ...TODAS } }); g.salvarErros([ERRO('caiu feio')]); if (JSON.stringify(g.estadoContas()).includes('caiu feio')) throw new Error('vazou'); g.limparErros(); igual([g.lerErros(), 'REGISTRO_ERROS' in g.props], [[], false]); });

// ------------------------------------------------------ prévia do perfil
caso('perfil: foto, capa do vídeo, post sem imagem e a hora de cá', () => {
  const g = carregar({ props: { INSTAGRAM_TOKEN: BOAS.instagram.INSTAGRAM_TOKEN } });
  g.midias = [{ media_type: 'CAROUSEL_ALBUM', media_url: 'https://a/1.jpg', permalink: 'https://www.instagram.com/p/1/', timestamp: '2026-12-24T21:00:00+0000' }, { media_type: 'VIDEO', media_url: 'https://a/2.mp4', thumbnail_url: 'https://a/2.jpg', timestamp: '2026-12-23T12:00:00+0000' }, { media_type: 'VIDEO' }];
  const p = g.perfilDoInstagram(); igual(p.posts.map(x => x.foto), ['https://a/1.jpg', 'https://a/2.jpg', '']); igual([p.nome, p.posts[0].quando, p.posts[1].link], ['cairobikes', '2026-12-24T18:00', '']); if (JSON.stringify(p).includes(BOAS.instagram.INSTAGRAM_TOKEN)) throw new Error('token');
});

console.log('\n' + (falhas ? falhas + ' de ' + total + ' falharam' : total + ' testes passaram')); process.exit(falhas ? 1 : 0);
