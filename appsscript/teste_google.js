// Um Google de mentira, exigente como o de verdade, para testar o servidor inteiro junto (teste_servidor.js).
// A planilha tem fim, as propriedades têm tamanho máximo, a célula transforma o que recebe, quem só vê não grava,
// e dá para mandar a gravação número N falhar. As lojas e as redes também são de mentira: nada sai para a internet.
const fs = require('fs'), path = require('path'), { PLANILHA, PROJETO, formatDate, parseDate, dia } = require('./teste_fuso.js');
const ARQUIVOS = ['Codigo.gs', 'Formulario.gs', 'Agente.gs', 'Instagram.gs', 'Canais.gs', 'Curiosidades.gs', 'Contas.gs', 'Fichas.gs'];
const INICIO = Date.UTC(2026, 11, 28, 15, 0), FOTO = '/9j/' + 'A'.repeat(200);
const CHAVES = {
  SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', AGENTE_EMAIL: 'e@x.com', AGENTE_SENHA: 'senha1', ANTHROPIC_API_KEY: 'sk-ant-x', INSTAGRAM_TOKEN: 'IGxx', FACEBOOK_PAGINA: '555', FACEBOOK_TOKEN: 'FBxx',
  SHOPIFY_LOJA: 'cairo', SHOPIFY_CLIENT_ID: 'i', SHOPIFY_CLIENT_SECRET: 's', ML_APP_ID: '77', ML_SECRET: 'z', ML_RETORNO: 'https://script.google.com/macros/s/x/exec', ML_REFRESH: 'R0'
};

/** O que o Google Planilhas, em português, faz com um texto digitado numa célula comum. */
function celula(v, formato) {
  if (typeof v !== 'string') return v;
  if (v.length > 50000) throw new Error('Your input contains more than the maximum of 50000 characters in a single cell.');
  if (v[0] === "'") return v.slice(1);
  if (formato === '@') return v;
  if (/^[=+]/.test(v) || /^-\s*\D/.test(v) || /^@/.test(v)) return '#ERROR!';
  if (/^-?\d+$/.test(v)) return Number(v);
  let m;
  if (/^-?\d{1,3}(\.\d{3})*,\d+$|^-?\d+,\d+$/.test(v)) return Number(v.replace(/\./g, '').replace(',', '.'));
  if (/^-?\d{1,3}(\.\d{3})+$/.test(v)) return Number(v.replace(/\./g, ''));
  if ((m = v.match(/^([\d.,]+)\s*%$/))) return Number(m[1].replace(/\./g, '').replace(',', '.')) / 100;
  if ((m = v.match(/^R\$\s*([\d.,]+)$/))) return Number(m[1].replace(/\./g, '').replace(',', '.'));
  if ((m = v.match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?$/)) && Number(m[2]) <= 12 && Number(m[1]) <= 31) return dia(m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : 2026, m[2] - 1, Number(m[1]));
  if ((m = v.match(/^(\d{1,2})\/(\d{4})$/)) && Number(m[1]) <= 12) return dia(Number(m[2]), m[1] - 1, 1);
  if ((m = v.match(/^(\d{4})-(\d\d)-(\d\d)$/))) return dia(Number(m[1]), m[2] - 1, Number(m[3]));
  if ((m = v.match(/^(\d{1,2}):(\d\d)$/))) return (Number(m[1]) * 60 + Number(m[2])) / 1440;
  return v;
}

function carregar(o = {}) {
  const g = { relogio: INICIO, props: { ...CHAVES, ...o.props }, cache: {}, registro: [], pedidos: [], emails: [], acionadores: [], arquivos: {}, gravacoes: 0, sobra: 500, quem: 'cairo@loja.com', abas: {
    'Consignações': [['ID_Consignação', 'ID_Bike', 'ID_Componente', 'ID_Cliente', 'Tipo', 'Item / Produto', 'Proprietário', 'Valor (R$)', 'Loja', 'Status', 'Data Entrada', 'Data Saída', 'Observações'],
      [101, 11, '', 1, 'Bicicleta', 'Tarmac SL7', 'Beatriz Almeida', 24900, 'Física', 'Vendido', dia(2026, 6, 1), dia(2026, 8, 10), ''],
      [102, 12, '', 2, 'Bicicleta', 'Trek Madone', 'Caio Barbosa', 31500, '', 'Em estoque', dia(2026, 7, 5), '', 'risco no quadro'],
      [103, '', 21, 2, 'Componente/Acessório', 'Rodas Roval', 'Caio Barbosa', 5000, '', 'Em estoque', dia(2026, 10, 5), '', '']],
    'Bicicletas': [['ID_Bike', 'Nome/Descrição', 'Status', 'Marca', 'Modelo', 'Categoria', 'Tamanho', 'Material', 'Ano'], [11, 'Tarmac SL7', 'Vendido', 'Specialized', 'Tarmac', 'Speed', 54, 'Carbono', 2022], [12, 'Trek Madone', 'Em estoque', 'Trek', 'Madone', 'Speed', 56, 'Carbono', 2021]],
    'Componentes': [['ID_Componente', 'Nome/Descrição', 'Status', 'Marca', 'Categoria'], [21, 'Rodas Roval', 'Em estoque', 'Roval', 'Rodas']],
    'Proprietários': [['ID_Cliente', 'Nome', 'Contato', 'Cidade'], [1, 'Beatriz Almeida', '34999990001', 'Uberlândia'], [2, 'Caio Barbosa', '', '']]
  }, tamanho: {}, formatos: {} };
  class Relogio extends Date { constructor(...a) { a.length ? super(...a) : super(g.relogio); } static now() { return g.relogio; } static [Symbol.hasInstance](x) { return Object.prototype.toString.call(x) === '[object Date]'; } }
  /** Cada chamada a um serviço do Google ou da internet. `g.morte` derruba a execução na chamada escolhida, antes ou depois de ela valer. */
  const vivo = (vale) => {
    g.passos = (g.passos || 0) + 1;
    const m = g.morte, k = g.passos;
    if (!m || k < m.em || (/^so-uma/.test(m.modo) && k > m.em)) return vale();
    if (/depois$/.test(m.modo) && k === m.em) vale();
    throw new Error('Exceeded maximum execution time');
  };
  const podeGravar = () => {
    if (g.soVe) throw new Error('You do not have permission to access the requested document.');
    g.gravacoes++;
    if (g.falharNa && g.gravacoes === g.falharNa) throw new Error('Service Spreadsheets failed while accessing document');
  };
  /** Lista suspensa ou célula protegida: o Google engole a gravação e só reclama no flush ou na próxima leitura. */
  const recusada = (n, c, vs) => { if (!g.recusa) return false; const cab = g.abas[n][0] || []; for (const l of vs) for (let j = 0; j < l.length; j++) { const m = g.recusa(n, cab[c - 1 + j], l[j]); if (m) { g.pendente = m === true ? 'The data you entered in cell ' + n + ' violates the data validation rules set on this cell.' : m; return true; } } return false; };
  const cobrar = () => { if (g.pendente) { const m = g.pendente; g.pendente = ''; throw new Error(m); } };
  const cheia = m => { let n = m.length; while (n > 0 && !(m[n - 1] || []).some(v => v !== '' && v !== undefined && v !== null)) n--; return n; };
  const tam = n => g.tamanho[n] || (g.tamanho[n] = { linhas: Math.max(g.abas[n].length + g.sobra, 1), colunas: 26 });
  const aba = n => { const m = g.abas[n], fm = g.formatos[n] = g.formatos[n] || {}; return {
    getName: () => n, getMaxRows: () => tam(n).linhas, getMaxColumns: () => tam(n).colunas, getLastRow: () => { cobrar(); return cheia(m); },
    getLastColumn: () => Math.max(0, ...m.map(r => { let k = r.length; while (k > 0 && (r[k - 1] === '' || r[k - 1] === undefined)) k--; return k; })),
    insertRowsAfter(depois, quantas) { podeGravar(); if (depois > tam(n).linhas) throw new Error('Those rows are out of bounds.'); tam(n).linhas += quantas; }, insertColumnsAfter(depois, quantas) { podeGravar(); tam(n).colunas += quantas; },
    appendRow(r) { podeGravar(); while (m.length > cheia(m)) m.pop(); m.push(r.map(v => celula(v))); if (m.length > tam(n).linhas) tam(n).linhas = m.length; },
    copyTo(d) { return d.receber(n, m, (g.formulas || {})[n] || {}); }, getDataRange() { const nl = this.getLastRow(), nc = this.getLastColumn(), f = (g.formulas || {})[n] || {}, x = this.getRange(1, 1, nl, nc); x.getFormulas = () => Array.from({ length: nl }, (_, i) => Array.from({ length: nc }, (_, j) => typeof f[i + ',' + j] === 'string' ? f[i + ',' + j] : '')); return x; },
    deleteRow(r) { podeGravar(); if (r < 1 || r > tam(n).linhas) throw new Error('Those rows are out of bounds.'); vivo(() => { m.splice(r - 1, 1); tam(n).linhas--; }); }, setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) {
      if (![r, c, nr, nc].every(x => Number.isInteger(x) && x >= 1)) throw new Error('The parameters (' + [r, c, nr, nc].map(x => x === undefined || Number.isNaN(x) ? '(class)' : typeof x) + ') don\'t match the method signature for SpreadsheetApp.Sheet.getRange.');
      if (r + nr - 1 > tam(n).linhas || c + nc - 1 > tam(n).colunas) throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
      const por = (i, j, v) => { while (m.length < r + i) m.push([]); m[r - 1 + i][c - 1 + j] = celula(v, fm[(r + i) + ',' + (c + j)]); };
      const x = {
        getSheet: () => aba(n), getRow: () => r, getColumn: () => c, getNumRows: () => nr, getNumColumns: () => nc, getLastRow: () => r + nr - 1, getLastColumn: () => c + nc - 1,
        getValue: () => { cobrar(); return (m[r - 1] || [])[c - 1] ?? ''; }, getValues: () => cobrar() || Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (m[r - 1 + i] || [])[c - 1 + j] ?? '')),
        setValue(v) { podeGravar(); vivo(() => recusada(n, c, [[v]]) || por(0, 0, v)); return x; }, setNote(t) { (g.notas = g.notas || []).push(t); return x; },
        setValues(vs) { podeGravar(); if (vs.length !== nr || vs.some(l => l.length !== nc)) throw new Error('The number of rows in the data does not match the number of rows in the range.'); vivo(() => recusada(n, c, vs) || vs.forEach((l, i) => l.forEach((v, j) => por(i, j, v)))); return x; },
        setNumberFormat(f) { if (g.soVe) podeGravar(); for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) fm[(r + i) + ',' + (c + j)] = f; return x; }
      };
      return x;
    } }; };
  const acesso = () => { if (g.semAcesso) throw new Error('You do not have permission to access the requested document.'); };
  /** As cópias de segurança: outros arquivos do Drive. Fórmula que aponta para fora do arquivo quebra ao ser copiada. */
  g.drive = {}; g.lixo = [];
  const arquivo = id => { const a = g.drive[id]; const folha = f => ({ getName: () => f.nome, setName(x) { vivo(() => { if (a.abas.some(y => y !== f && y.nome === x)) throw new Error('A sheet with the name "' + x + '" already exists.'); f.nome = x; }); },
    getRange: (r, c, nr = 1, nc = 1) => ({ getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (f.m[r - 1 + i] || [])[c - 1 + j] ?? '')), setValues(vs) { if (vs.length !== nr || vs.some(l => l.length !== nc)) throw new Error('The number of rows in the data does not match the number of rows in the range.'); vivo(() => vs.forEach((l, i) => l.forEach((v, j) => { f.m[r - 1 + i][c - 1 + j] = v; }))); } }), dado: f });
    return { getId: () => id, getSheets: () => a.abas.map(folha), rename(x) { a.nome = x; }, setSpreadsheetLocale(x) { a.lingua = x; }, setSpreadsheetTimeZone(x) { a.fuso = x; },
      deleteSheet(s) { vivo(() => { if (a.abas.length === 1) throw new Error("You can't remove all the sheets in a document."); a.abas = a.abas.filter(y => y !== s.dado); }); },
      receber(n, m, f) { const nova = { nome: 'Cópia de ' + n, m: m.map((l, i) => l.map((v, j) => f[i + ',' + j] ? (typeof f[i + ',' + j] === 'string' ? '#REF!' : '') : v)) }; while (a.abas.some(y => y.nome === nova.nome)) nova.nome += ' 1'; vivo(() => a.abas.push(nova)); return folha(nova); } }; };
  const drive = {
    create(nome) { if (g.semDrive) throw new Error('Limite de armazenamento atingido'); const id = 'copia' + (g.nDrive = (g.nDrive || 0) + 1); vivo(() => { g.drive[id] = { nome, abas: [{ nome: 'Página1', m: [] }] }; }); return arquivo(id); },
    openById(id) { if (!g.drive[id]) throw new Error('Unexpected error while getting the method or property openById on object SpreadsheetApp.'); return arquivo(id); }
  };
  const ss = { getSheets: () => Object.keys(g.abas).map(aba), getSpreadsheetLocale: () => 'pt_BR', getName() { acesso(); return 'Cairo'; }, getUrl: () => 'https://docs.google.com/x', getSpreadsheetTimeZone: () => PLANILHA, setSpreadsheetTimeZone() { podeGravar(); }, getSheetByName: n => { acesso(); return g.abas[n] ? aba(n) : null; },
    insertSheet: n => { podeGravar(); if (g.abas[n]) throw new Error('A sheet with the name "' + n + '" already exists.'); g.abas[n] = []; g.tamanho[n] = { linhas: 1000, colunas: 26 }; return aba(n); } };

  // ---------------------------------------------------------------- as lojas e as redes
  const sh = g.sh = { produtos: {}, n: 0, m: 0, publicados: [] }, ml = g.ml = { itens: {}, n: 0, refresh: 'R0', trocas: 0, acesso: '' }, ig = g.ig = { conteineres: {}, posts: [], n: 0 }, fb = g.fb = { fotos: {}, posts: [], n: 0 };
  const sumiu = () => ({ data: { productUpdate: { product: null, userErrors: [{ field: ['id'], message: 'Product does not exist' }] } } });
  const shopify = (url, op) => {
    if (/oauth/.test(url)) return { access_token: 'S', expires_in: 86399 };
    const { query: q, variables: v } = JSON.parse(op.payload);
    if (/accessScopes/.test(q)) return { data: { currentAppInstallation: { accessScopes: ['write_products', 'write_files', 'write_inventory', 'read_locations', 'write_publications'].map(handle => ({ handle })) } } };
    if (/locations\(/.test(q)) return { data: { locations: { nodes: [{ id: 'L1' }] } } };
    if (/productSet\(/.test(q)) {
      const i = v.input, a = Object.values(sh.produtos).find(p => p.handle === v.identifier.handle), p = a || { id: 'gid://P/' + (++sh.n) };
      Object.assign(p, { handle: i.handle, status: i.status, price: i.variants[0].price, fotos: i.files.map(f => ({ id: 'M' + (++sh.m), url: f.originalSource })), totalInventory: 1 }); sh.produtos[p.id] = p;
      return { data: { productSet: { product: { id: p.id, handle: p.handle, status: p.status, variants: { nodes: [{ id: 'V', price: p.price }] } }, userErrors: [] } } };
    }
    if (/productUpdate\(/.test(q)) { const p = sh.produtos[v.product.id]; if (!p) return sumiu(); if (v.product.status) p.status = v.product.status; (v.media || []).forEach(m => p.fotos.push({ id: 'M' + (++sh.m), url: m.originalSource })); return { data: { productUpdate: { product: { id: p.id, status: p.status }, userErrors: [] } } }; }
    if (/publications\(/.test(q)) return { data: { publications: { nodes: [{ id: 'P1', name: 'Online Store' }] } } };
    if (/publishablePublish/.test(q)) { sh.publicados.push(v.id); return { data: { publishablePublish: { userErrors: [] } } }; }
    if (/productVariantsBulkUpdate/.test(q)) { const p = sh.produtos[v.productId]; p.price = v.variants[0].price; return { data: { productVariantsBulkUpdate: { productVariants: [{ id: 'V', price: p.price }], userErrors: [] } } }; }
    if (/fileUpdate\(/.test(q)) { v.files.forEach(f => f.referencesToRemove.forEach(id => { const p = sh.produtos[id]; p.fotos = p.fotos.filter(x => x.id !== f.id); })); return { data: { fileUpdate: { files: [], userErrors: [] } } }; }
    if (/query fotos/.test(q)) { const p = sh.produtos[v.id]; return { data: { product: p ? { media: { nodes: p.fotos.map(f => ({ id: f.id, status: f.status || 'READY' })) } } : null } }; }
    if (/product\(id/.test(q)) { const p = sh.produtos[v.id]; return { data: { product: p ? { status: p.status, totalInventory: p.totalInventory, tracksInventory: p.tracksInventory, variants: { nodes: [{ id: 'V', price: p.price }] } } : null } }; }
    throw new Error('consulta desconhecida: ' + q);
  };
  const mercado = (url, op) => {
    const m = op.method || 'get', c = url.replace('https://api.mercadolibre.com', ''), d = op.contentType ? JSON.parse(op.payload) : op.payload;
    if (/^\/oauth/.test(c)) { if (d.grant_type === 'refresh_token' && d.refresh_token !== ml.refresh) return [400, { error: 'invalid_grant' }]; ml.trocas++; ml.refresh = 'R' + ml.trocas; ml.acesso = 'A' + ml.trocas; return { access_token: ml.acesso, refresh_token: ml.refresh, expires_in: 21600 }; }
    if (op.headers.Authorization !== 'Bearer ' + ml.acesso) return [401, { message: 'invalid token' }];
    if (/listing_prices/.test(c)) { const q = new URL(url).searchParams, p = Number(q.get('price')), t = q.get('listing_type_id'), pct = t === 'gold_pro' ? 19 : 14; return { currency_id: 'BRL', listing_type_id: t, sale_fee_amount: Math.round(p * pct) / 100, sale_fee_details: { percentage_fee: pct, fixed_fee: 0 } }; }
    if (/domain_discovery/.test(c)) return [{ category_id: 'MLB1292', category_name: 'Bicicletas' }];
    if (/\/attributes$/.test(c)) return [{ id: 'BRAND', name: 'Marca', tags: { required: true } }];
    if (/\/users\/me/.test(c)) return { id: 9, tags: [], nickname: 'CAIRO' };
    if (/items\/search/.test(c)) { const sku = decodeURIComponent(c.split('=')[1]); return { results: Object.values(ml.itens).filter(i => i.sku === sku).map(i => i.id) }; }
    if (/^\/items\/validate/.test(c)) return [204, ''];
    if (/\/description$/.test(c)) return {};
    if (m === 'post' && c === '/items') { const i = { id: 'MLB' + (100 + ++ml.n), price: d.price, currency_id: 'BRL', status: 'active', permalink: 'https://produto.mercadolivre.com.br/MLB-' + ml.n, category_id: d.category_id, listing_type_id: d.listing_type_id, shipping: { free_shipping: false }, sold_quantity: 0, sku: d.seller_custom_field }; ml.itens[i.id] = i; return i; }
    const i = ml.itens[c.split('/')[2]]; if (!i) return [404, { message: 'item not found', error: 'not_found' }];
    if (m === 'put') { if (i.status === 'closed') return [400, { message: 'Item in status closed is not possible to change', cause: [] }]; Object.assign(i, d); }
    return i;
  };
  const meta = (url, op) => {
    const m = op.method || 'get', u = new URL(url), c = u.pathname.replace(/^\/v24\.0\//, ''), d = op.payload ? JSON.parse(op.payload) : {}, face = u.host === 'graph.facebook.com';
    if (/refresh_access_token/.test(url)) return { access_token: 'IGyy' };
    if (!face) {
      if (c === 'me') return { user_id: '900', username: 'cairospecialbikes' };
      if (/content_publishing_limit/.test(c)) return { data: [{ quota_usage: 1 }] };
      if (/\/media$/.test(c) && m === 'post') { const id = 'C' + (++ig.n); ig.conteineres[id] = { ...d, estado: 'FINISHED' }; return { id }; }
      if (/\/media$/.test(c)) return { data: ig.posts.slice(-10).reverse() };
      if (/media_publish$/.test(c)) { const k = ig.conteineres[d.creation_id]; k.estado = 'PUBLISHED'; const p = { id: '18' + ig.posts.length, caption: k.caption, permalink: 'https://www.instagram.com/p/' + ig.posts.length }; ig.posts.push(p); if (g.perderResposta) { g.perderResposta = false; throw new Error('Address unavailable'); } return { id: p.id }; }
      if (ig.conteineres[c]) return { status_code: ig.conteineres[c].estado };
      const p = ig.posts.find(x => x.id === c); if (p) return { permalink: p.permalink };
      return [400, { error: { code: 100, message: 'Unsupported get request' } }];
    }
    if (/\/photos$/.test(c)) { const id = 'F' + (++fb.n); fb.fotos[id] = d.url; return { id }; }
    if (/\/feed$/.test(c)) { const p = { id: '555_' + fb.posts.length, message: d.message, permalink_url: 'https://www.facebook.com/' + fb.posts.length }; fb.posts.push(p); return { id: p.id }; }
    if (/published_posts/.test(c)) return { data: fb.posts.slice(-10).reverse() };
    const p = fb.posts.find(x => x.id === c); if (p) return p;
    return { name: 'Cairo Special Bikes' };
  };
  const resposta = (cod, corpo) => ({ getResponseCode: () => cod, getContentText: () => typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
  const rede = (url, op = {}) => {
    g.pedidos.push((op.method || 'get') + ' ' + url); let r;
    if (g.semRede && g.semRede.test(url)) throw new Error('Address unavailable: ' + url);
    if (g.responder && (r = g.responder(url, op))) { /* resposta escolhida pelo teste */ }
    else if (/auth\/v1/.test(url)) r = { access_token: 't' };
    else if (/storage\/v1/.test(url)) { if (op.method === 'post') g.arquivos[url.split('/posts/')[1]] = 1; else if (op.method === 'delete') JSON.parse(op.payload).prefixes.forEach(n => delete g.arquivos[n]); r = {}; }
    else if (/rest\/v1/.test(url)) { const u = new URL(url), todos = (g.banco || {})[u.pathname.split('/').pop()] || [], de = Number(u.searchParams.get('offset')) || 0; r = todos.slice(de, de + Math.min(1000, Number(u.searchParams.get('limit')) || 1000)); }   // o Supabase corta em mil linhas
    else if (/suggest\.json/.test(url)) r = { resources: { results: { products: [] } } };
    else if (/products\.json/.test(url)) r = { products: g.noSite || [] };
    else if (/myshopify/.test(url)) r = shopify(url, op);
    else if (/mercadolibre/.test(url)) r = mercado(url, op);
    else if (/graph\.(instagram|facebook)\.com/.test(url)) r = meta(url, op);
    else if (/api\.anthropic\.com\/v1\/models/.test(url)) r = { id: 'x' };
    else throw new Error('endereço inesperado: ' + url);
    if (g.perder && g.perder(url, op)) { g.perder = null; throw new Error('Timeout: ' + url); }        // valeu lá, e a resposta não chegou
    return Array.isArray(r) && typeof r[0] === 'number' ? resposta(r[0], r[1]) : resposta(200, r);
  };
  const guardar = (onde, limite) => ({
    getProperty: k => onde[k] === undefined ? null : onde[k], deleteProperty: k => { delete onde[k]; },
    setProperty: (k, v) => { if (typeof v !== 'string') v = String(v); if (Buffer.byteLength(v) > limite) throw new Error('Argument too large: value'); vivo(() => { onde[k] = v; }); }
  });
  const minhas = {}, trava = { tryLock: () => { g.travas = (g.travas || 0) + 1; return !g.ocupada; }, releaseLock() { g.travas--; } };
  const ctx = {
    Date: Relogio, console: { warn: t => g.registro.push(String(t)), log: t => g.registro.push(String(t)) }, Logger: { log: (t, ...a) => g.registro.push(a.reduce((s, x) => s.replace('%s', x), String(t))) },
    HtmlService: { createHtmlOutput: h => ({ h, setTitle() { return this; } }), createHtmlOutputFromFile: n => { if (n !== 'Formulário_visual') throw new Error('No HTML file named ' + n); return { h: 'app', getContent: () => fs.readFileSync(path.join(__dirname, 'Formulario.html'), 'utf8'), addMetaTag() {}, setTitle() {}, setFaviconUrl() {} }; } },
    SpreadsheetApp: { getActive: () => ss, flush: cobrar, create: drive.create, openById: drive.openById }, LockService: { getDocumentLock: () => trava, getScriptLock: () => trava },
    PropertiesService: { getScriptProperties: () => guardar(g.props, 9216), getUserProperties: () => guardar(minhas, 9216) },
    CacheService: { getScriptCache: () => ({ get: k => { if (k.length > 250) throw new Error('Argument too large: key'); return g.cache[k] || null; }, put: (k, v, s) => { if (k.length > 250) throw new Error('Argument too large: key'); if (v.length > 100000) throw new Error('Argument too large: value'); if (s > 21600) throw new Error('Argument too large: expiration'); vivo(() => { g.cache[k] = v; }); }, remove: k => { delete g.cache[k]; }, removeAll: ks => ks.forEach(k => delete g.cache[k]) }) },
    Session: { getScriptTimeZone: () => PROJETO, getActiveUser: () => ({ getEmail: () => g.quem }), getEffectiveUser: () => ({ getEmail: () => g.quem }) },
    Utilities: { sleep: n => { g.relogio += n; }, getUuid: () => 'u-' + (g.uuid = (g.uuid || 0) + 1), base64Decode: x => x, formatDate, parseDate },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/x/exec' }), getProjectTriggers: () => g.acionadores, deleteTrigger: t => { g.acionadores = g.acionadores.filter(x => x !== t); }, newTrigger: f => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => { g.acionadores.push({ getHandlerFunction: () => f }); } }), everyHours: () => ({ create: () => { g.acionadores.push({ getHandlerFunction: () => f }); } }) }) }) },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: m => { if (g.semEmail) throw new Error('Service invoked too many times for one day: email.'); g.emails.push(m); } },
    UrlFetchApp: { fetch: (u, op) => vivo(() => rede(u, op)), fetchAll: rs => vivo(() => rs.map(r => rede(r.url, r))) }
  };
  const codigo = ARQUIVOS.map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n'), nomes = [...new Set([...codigo.matchAll(/^function (\w+)/gm)].map(m => m[1]))];
  Object.assign(g, new Function(...Object.keys(ctx), codigo + '\nreturn { ' + nomes.join(', ') + ', CANAIS, FERRAMENTAS };')(...Object.values(ctx)));
  g.funcoes = nomes; g.folha = aba; g.tamanhoDe = tam;
  g.linhas = nome => { const [c, ...l] = g.abas[nome] || [[]]; return l.filter(r => r.some(v => v !== '' && v !== undefined)).map(r => Object.fromEntries(c.map((k, i) => [k, r[i] ?? '']))); };
  g.reg = id => g.carregarOpcoes().registros.find(r => r.id === String(id));
  /** Alguém digitando direto na planilha, com a automação do Codigo.gs ligada. */
  g.digitar = (nome, linha, coluna, valores) => { const f = aba(nome), r = f.getRange(linha, coluna, valores.length, valores[0].length); r.setValues(valores); g.onEdit({ range: r }); };
  g.rodada = min => { g.relogio += (min || 5) * 60000; g.publicarPosts(); };
  return g;
}
const ENTRADA = { tipo: 'Bicicleta', descricao: 'Specialized Epic', marca: 'Specialized', donoId: '2', valor: '18900', dataEntrada: '2026-12-27' };
const VENDA = { idCons: '102', status: 'Vendido', canal: 'Física', dataSaida: '2026-12-28', valor: '31000' };
const KIT = { chave: 'kit-abc-123', id: '102', nome: 'Bicicleta Trek Madone', tamanho: '56 cm', ano: '2021', descricao: 'Bicicleta Trek Madone\nQuadro em carbono\nPor: R$ 31.500', preco: 31500, fotos: [FOTO, FOTO], arte: FOTO };
const POST = { chave: 'post-abc-123', id: '102', nome: 'Trek Madone', legenda: 'Trek Madone por R$ 31.500', quando: '2026-12-28T12:30', fotos: [FOTO, FOTO], onde: ['instagram', 'facebook'], preco: 31500 };
module.exports = { carregar, celula, ENTRADA, VENDA, KIT, POST, FOTO, INICIO, CHAVES, dia };
