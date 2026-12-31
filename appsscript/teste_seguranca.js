// Ataque ao servidor: chama TODAS as funções públicas (as que o navegador alcança) como faria alguém com o link do app.
// Estranho: conta do Google sem acesso à planilha. Leitor: só pode ver. Nada sai para a internet. Rodar: node appsscript/teste_seguranca.js
const fs = require('fs'), path = require('path'), { formatDate, parseDate } = require('./teste_fuso.js');
const ARQUIVOS = ['Formulario.gs', 'Agente.gs', 'Instagram.gs', 'Canais.gs', 'Curiosidades.gs', 'Contas.gs', 'Fichas.gs'];
const codigo = ARQUIVOS.map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const PUBLICAS = [...codigo.matchAll(/^function (\w+)\(/gm)].map(m => m[1]).filter(n => !n.endsWith('_'));
const T = 'q'.repeat(40);
const SEGREDOS = { SUPABASE_ANON_KEY: 'SEGanon' + T, AGENTE_SENHA: 'SEGsenha' + T, ANTHROPIC_API_KEY: 'sk-ant-SEG' + T, INSTAGRAM_TOKEN: 'IGSEG' + T, FACEBOOK_TOKEN: 'EAASEG' + T, SHOPIFY_CLIENT_SECRET: 'shSEG' + T, ML_SECRET: 'mlSEG' + T, ML_REFRESH: 'reSEG' + T };
const PROPS = { ...SEGREDOS, SUPABASE_URL: 'https://x.supabase.co', AGENTE_EMAIL: 'app@loja.com', FACEBOOK_PAGINA: '77', SHOPIFY_LOJA: 'cairo', SHOPIFY_CLIENT_ID: 'id' + T, ML_APP_ID: '7788', ML_RETORNO: 'https://script.google.com/macros/s/x/exec' };
const DADOS = {
  'Consignações': [['ID_Consignação', 'ID_Bike', 'ID_Componente', 'ID_Cliente', 'Tipo', 'Item / Produto', 'Proprietário', 'Valor (R$)', 'Loja', 'Status', 'Data Entrada', 'Data Saída', 'Observações'], [101, 11, '', 1, 'Bicicleta', 'Trek Madone', 'DONO-SIGILOSO', 24900, '', 'Em estoque', '2026-10-01', '', '']],
  'Bicicletas': [['ID_Bike', 'Nome/Descrição', 'Marca', 'Modelo', 'Categoria', 'Tamanho', 'Material', 'Ano', 'Status'], [11, 'Trek Madone', 'Trek', 'Madone', 'Speed', 56, 'Carbono', 2021, 'Em estoque']],
  'Componentes': [['ID_Componente', 'Nome/Descrição', 'Marca', 'Categoria', 'Status']], 'Proprietários': [['ID_Cliente', 'Nome', 'Contato', 'Cidade'], [1, 'DONO-SIGILOSO', '34900000000', 'Uberlândia']],
  'Posts': [['ID', 'ID_Consignação', 'Bike', 'Valor', 'Quando', 'Situação', 'Fotos', 'Legenda', 'Contêiner', 'Link', 'Aviso', 'Tipo', 'Onde', 'Quem'], ['post-abc-123', '101', 'Trek Madone', '24900', '2026-12-24T18:00', 'Agendado', '1', 'x', '', '', '', '', 'Instagram', '']]
};
// pedidos plausíveis: quem ataca lê o código da tela e sabe o formato de cada um
const F = { id: 101, chave: 'post-xyz-999', nome: 'Trek Madone', legenda: 'R$ 24.900', quando: '2026-12-25T10:00', onde: ['instagram', 'facebook'], fotos: ['/9j/' + 'A'.repeat(200)], canal: 'site', texto: 'oi', donoId: '1', contato: '34999990000', tipo: 'bike', descricao: 'x', valor: 1, preco: 1, comissao: 1, tipoSaida: 'Vendido', consignacao: 101, valores: { INSTAGRAM_TOKEN: 'IG' + T }, assunto: 'x' };
const ARGS = [[], [F, F], ['101', F], ['101', 'site', F], ['post-abc-123', F], [['post-abc-123'], '2026-12-25T10:00'], ['instagram', 'cruas'], ['faturamento total', []], [true, 'ladrao@exemplo.com'], ['101', 'https://x.supabase.co/a.jpg'], [{ parameter: { code: 'ABCDEF123456', state: 'x' } }], [{ parameter: { code: "<script>alert(1)</script>", state: "<img onerror=x>", error: '<b>' } }], ['tema', 'escuro'], ['__proto__', { a: 1 }], [{ ...F, id: 'instagram' }]];

function carregar(papel) {
  const g = { idas: [], props: { ...PROPS }, gravou: [], mail: 0, relogio: Date.UTC(2026, 11, 24, 21, 30), pub: [], usuario: {} };
  class Relogio extends Date { constructor(...a) { a.length ? super(...a) : super(g.relogio); } static now() { return g.relogio; } }
  const nega = () => { throw new Error('You do not have permission to access the requested document.'); }, grava = q => (...a) => { if (papel !== 'editor') nega(); g.gravou.push(q); };
  const aba = n => { const m = DADOS[n]; return new Proxy({ getName: () => n, getLastRow: () => m.length, getLastColumn: () => m[0].length, getMaxRows: () => 1000, getMaxColumns: () => 26,
    getRange: (r, c, nr = 1, nc = 1) => { const o = new Proxy({ getValue: () => (m[r - 1] || [])[c - 1] ?? '', getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (m[r - 1 + i] || [])[c - 1 + j] ?? '')), getDataValidation: () => null }, { get: (t, k) => t[k] || ((...a) => { grava(n + '.' + String(k))(); return o; }) }); return o; } }, { get: (t, k) => t[k] || grava(n + '.' + String(k)) }); };
  const ss = papel === 'estranho' ? new Proxy({}, { get: () => nega }) : { getName: () => 'x', getUrl: () => '', getSpreadsheetTimeZone: () => 'America/Sao_Paulo', setSpreadsheetTimeZone: grava('fuso'), getSheetByName: n => DADOS[n] ? aba(n) : null, insertSheet: n => { grava('aba ' + n)(); return aba('Posts'); }, getSheets: () => Object.keys(DADOS).map(aba) };
  const rede = (u, op = {}) => { g.idas.push((op.method || 'get') + ' ' + u + ' ' + (op.payload || '')); 
    // os logins funcionam: quem passar da porta chega até o fim
    const d = /auth\/v1/.test(u) ? { access_token: 'JWT' } : /oauth/.test(u) ? { access_token: 'ACESSO', refresh_token: SEGREDOS.ML_REFRESH, expires_in: 21600 } : /user_id/.test(u) ? { user_id: 178, username: 'loja' } : /graphql/.test(u) ? { data: {} } : { id: 'c1', data: [], results: [], status_code: 'FINISHED' };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify(d), getHeaders: () => ({}), getBlob: () => null };
  };
  const loja = o => ({ getProperty: k => o[k] || null, getProperties: () => ({ ...o }), setProperty: (k, v) => { if (o === g.props) g.pub.push(k); o[k] = v; }, deleteProperty: k => { if (o === g.props) g.pub.push('-' + k); delete o[k]; } }), saida = h => ({ h, getContent: () => h, setTitle() { return this; }, addMetaTag() { return this; }, setFaviconUrl() { return this; }, setXFrameOptionsMode() { return this; } }), cache = {};
  const ctx = {
    Date: Relogio, console: { warn() {}, log() {}, error() {} }, Logger: { log() {} }, SpreadsheetApp: { getActive: () => ss, getActiveSpreadsheet: () => ss, flush() {}, newDataValidation: grava('validação') },
    HtmlService: { createHtmlOutput: saida, createHtmlOutputFromFile: () => saida('<html></html>'), XFrameOptionsMode: {} }, LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock() {} }), getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => loja(g.props), getUserProperties: () => loja(g.usuario) }, CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, removeAll() {} }) },
    Session: { getScriptTimeZone: () => 'America/Sao_Paulo', getActiveUser: () => ({ getEmail: () => papel + '@exemplo.com' }), getEffectiveUser: () => ({ getEmail: () => papel + '@exemplo.com' }) },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/x/exec' }), getProjectTriggers: () => [], deleteTrigger: () => g.pub.push('acionador'), newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => g.pub.push('acionador') }), everyHours: () => ({ create: () => g.pub.push('acionador') }) }) }) },
    Utilities: { sleep() {}, getUuid: () => 'uuid', base64Decode: x => x, base64Encode: x => x, newBlob: x => x, computeDigest: () => [1, 2], DigestAlgorithm: {}, formatDate, parseDate }, MailApp: { getRemainingDailyQuota: () => 100, sendEmail: () => g.mail++ }, UrlFetchApp: { fetch: rede, fetchAll: rs => rs.map(r => rede(r.url, r)) }
  };
  g.f = new Function(...Object.keys(ctx), codigo + '\nreturn {' + PUBLICAS.join(',') + '};')(...Object.values(ctx));
  return g;
}
let falhas = 0; const ruim = t => { falhas++; console.log('  ✗ ' + t); }, texto = x => { try { return typeof x === 'string' ? x : JSON.stringify(x) || ''; } catch (e) { return String(x); } };
let tentativas = 0;
for (const papel of ['estranho', 'leitor', 'editor']) for (const nome of PUBLICAS) {
  const vistos = new Set(); const uma = t => { if (!vistos.has(t)) { vistos.add(t); ruim(papel + ' em ' + nome + ': ' + t); } };
  for (const args of ARGS) {
    const g = carregar(papel); let saiu = '', erro = ''; tentativas++;
    try { saiu = texto(g.f[nome](...JSON.parse(JSON.stringify(args)))); } catch (e) { erro = String(e && e.message); }
    // para qualquer um: chave nunca volta para a tela, nem dentro de erro; e texto do endereço nunca vira página
    for (const k in SEGREDOS) if ((saiu + erro).includes(SEGREDOS[k])) uma('devolveu ' + k);
    if (/<script>alert|<img onerror/.test(saiu)) uma('devolveu HTML de quem chamou');
    if (papel === 'estranho') { if (g.idas.length) uma('chamou ' + g.idas[0].slice(0, 90)); if (g.pub.length) uma('mudou a configuração ' + g.pub[0]); if (g.mail) uma('mandou e-mail'); if (/SIGILOSO|34900000000|24900/.test(saiu + erro)) uma('recebeu dado da loja'); }
    // quem só vê pode anotar um erro (é quem mais precisa: "sua conta não pode editar"), e mais nada
    if (papel === 'leitor') { const manda = g.idas.filter(x => /^(post|put|patch|delete)/i.test(x) && !/auth\/v1|oauth|anthropic/.test(x) && (!/graphql/.test(x) || /mutation/.test(x))); if (manda.length) uma('mandou ' + manda[0].slice(0, 110)); const p = g.pub.filter(k => !/VISTO|HORA|DUVIDA|^CONTA_|CACHE|AVISOS_DITOS|FOTOS_APAGAR/.test(k) && !(nome === 'salvarErros' && k === 'REGISTRO_ERROS')); if (p.length) uma('mudou a configuração ' + p.join()); }
  }
}
console.log(falhas ? '\n' + falhas + ' falha(s)' : tentativas + ' tentativas de invasão em ' + PUBLICAS.length + ' funções: nenhuma passou'); process.exit(falhas ? 1 : 0);
