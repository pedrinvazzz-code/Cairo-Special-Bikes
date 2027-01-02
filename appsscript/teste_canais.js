// Testes do Canais.gs: a conta do preço, o texto, a Shopify, o Mercado Livre e o registro do que está no ar.
// Nada sai para a internet: as duas lojas são de mentira e erram de propósito. Rodar: node appsscript/teste_canais.js
const fs = require('fs'), path = require('path'), { PLANILHA, PROJETO, formatDate, parseDate } = require('./teste_fuso.js');
const codigo = ['Formulario.gs', 'Agente.gs', 'Instagram.gs', 'Canais.gs'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const FOTO = '/9j/' + 'A'.repeat(200), INICIO = Date.UTC(2026, 11, 24, 21, 0);
const CHAVES = { SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_ANON_KEY: 'a', AGENTE_EMAIL: 'e', AGENTE_SENHA: 's', SHOPIFY_LOJA: 'cairo', SHOPIFY_CLIENT_ID: 'i', SHOPIFY_CLIENT_SECRET: 's',
  ML_APP_ID: '77', ML_SECRET: 'z', ML_RETORNO: 'https://script.google.com/macros/s/x/exec', ML_REFRESH: 'R0' };
const DESCRICAO = 'Bicicleta Cannondale Systemsix Hi-Mod 🚴\n\nTamanho: 58 cm\nQuadro em carbono\nGrupo Shimano Dura-Ace Di2 2x12v\nAno 2021-2022\n\nDe: R$ 59.900\nPor: R$ 53.900\n12x de R$ 5.120 no cartão\n\nLink do site: https://cairospecialbikes.com.br/products/x\nWhatsApp: (11) 98765-4321\n@cairospecialbikes';
const PUBLICAS = 'escolherFotosDoLugar salvarKit abrirKit jaTroquei trocarNoSite listarAnuncios kitDoCanal marcarAnuncio listarTaxas salvarTaxa criarNoSite adotarDoSite conferirNoSite linkMercadoLivre cotarMercadoLivre publicarNoMercadoLivre acertarPreco tirarDoAr porNoAr publicarPosts testarCanais registrarSaida doGet agendarPost corrigirPost'.split(' ');
const INTERNAS = 'conta_ fechar_ precoMinimo_ cobra_ arredondar_ centavos_ taxaBp_ fixoC_ reais_ decimal_ porcento_ textoLimpo_ conferirPrecoNoTexto_ titulo_ tarifaMl_ contaMl_ lerTaxas_ situacaoPreco_ lidoC_ tokenMl_ tokenShopify_ codigo_ CANAIS'.split(' ');

function carregar({ props = {}, acesso = true, taxas = { mercadolivre: '15', semexe: '15' }, valor = 53900 } = {}) {
  const g = { relogio: INICIO, props: { ...CHAVES, ...props }, cache: {}, guardadas: {}, registro: [], pedidos: [], abas: {
    'Consignações': [['ID_Consignação', 'ID_Bike', 'Tipo', 'Item / Produto', 'Proprietário', 'Valor (R$)', 'Status', 'Data Entrada', 'Data Saída', 'Loja', 'Observações'],
      [101, 11, 'Bicicleta', 'Cannondale SystemSix', 'Beatriz Almeida', valor, 'Em estoque', '2026-10-01', '', '', ''], [102, 12, 'Bicicleta', 'Trek Madone', 'Caio Barbosa', 31500, 'Vendido', '2026-01-01', '2026-02-01', 'Física', ''],
      [103, 13, 'Bicicleta', 'Bike barata', 'Caio Barbosa', 890, 'Em estoque', '2026-10-01', '', '', '']],
    'Bicicletas': [['ID_Bike', 'Marca', 'Modelo', 'Categoria', 'Tamanho', 'Material', 'Ano', 'Status'], [11, 'Cannondale', 'SystemSix', 'Speed', 58, 'Carbono', 2021, 'Em estoque'], [12, 'Trek', '', 'Speed', 56, 'Carbono', 2021, 'Vendido'], [13, 'Caloi', '', 'MTB', 17, '', 2015, 'Em estoque']],
    'Componentes': [['ID_Componente', 'Marca', 'Categoria', 'Status']], 'Proprietários': [['ID_Cliente', 'Nome']],
  } };
  class Relogio extends Date { constructor(...a) { a.length ? super(...a) : super(g.relogio); } static now() { return g.relogio; } static [Symbol.hasInstance](x) { return Object.prototype.toString.call(x) === '[object Date]'; } }
  const aba = n => { const m = g.abas[n]; return {
    getLastRow: () => m.length, getMaxRows: () => 1000, getMaxColumns: () => 26, getLastColumn: () => Math.max(...m.map(r => r.length)), appendRow: r => m.push([...r]), setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) { const o = {
      getValue: () => (m[r - 1] || [])[c - 1] ?? '', getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (m[r - 1 + i] || [])[c - 1 + j] ?? '')),
      setValue(v) { while (m.length < r) m.push([]); m[r - 1][c - 1] = typeof v === 'string' ? v.replace(/^'/, '') : v; return o; }, setNumberFormat: () => o,
      setValues(ls) { ls.forEach((l, i) => { while (m.length < r + i) m.push([]); l.forEach((v, j) => { m[r - 1 + i][c - 1 + j] = typeof v === 'string' ? v.replace(/^'/, '') : v; }); }); return o; } }; return o; } }; };
  const ss = { getName() { if (!acesso) throw new Error('sem permissão'); return 'x'; }, getSpreadsheetTimeZone: () => PLANILHA, setSpreadsheetTimeZone() {}, getSheetByName: n => g.abas[n] ? aba(n) : null, insertSheet: n => { g.abas[n] = []; return aba(n); } };

  // ---- Shopify de mentira: produtos por endereço, como a de verdade
  const sh = g.sh = { m: 0, produtos: {}, tokens: 0, canais: [{ id: 'P1', name: 'Online Store' }], publicados: [], n: 0 };
  const shopify = (url, op) => {
    if (/oauth/.test(url)) { sh.tokens++; sh.pedidoToken = op.payload; return sh.negaToken ? [400, sh.negaToken] : { access_token: 'S' + sh.tokens, expires_in: 86399 }; }
    const { query: q, variables: v } = JSON.parse(op.payload); sh.ultimo = v; sh.versao = url; sh.usou = op.headers['X-Shopify-Access-Token'];
    if (sh.forcar) { const f = sh.forcar(q, v); if (f) return f; }
    if (/accessScopes/.test(q)) return { data: { currentAppInstallation: { accessScopes: (sh.pode || ['read_products', 'write_products', 'write_files', 'write_inventory', 'read_locations', 'write_publications']).map(handle => ({ handle })) } } };
    if (/locations\(/.test(q)) return { data: { locations: { nodes: sh.semLocal ? [] : [{ id: 'L1' }] } } };
    if (/productSet\(/.test(q)) {
      const i = v.input, a = Object.values(sh.produtos).find(p => p.handle === v.identifier.handle), p = a || { id: 'gid://P/' + (++sh.n) };
      Object.assign(p, { handle: i.handle, status: i.status, price: sh.outroPreco || i.variants[0].price, input: i, texto: i.descriptionHtml, fotos: i.files.map(f => ({ id: 'M' + (++sh.m), url: f.originalSource, alt: f.alt })), totalInventory: 1 }); sh.produtos[p.id] = p;
      if (sh.perder) { sh.perder = false; throw new Error('Address unavailable'); }
      return { data: { productSet: { product: { id: p.id, handle: p.handle, status: p.status, variants: { nodes: [{ id: 'V' + p.id, price: p.price }] } }, userErrors: [] } } };
    }
    if (/productUpdate\(/.test(q)) { const p = sh.produtos[v.product.id]; if (v.product.status) p.status = v.product.status; if (v.product.descriptionHtml) p.texto = v.product.descriptionHtml; (v.media || []).forEach(m => p.fotos.push({ id: 'M' + (++sh.m), url: m.originalSource, alt: m.alt })); return { data: { productUpdate: { product: { id: p.id, status: p.status }, userErrors: [] } } }; }
    if (/productByIdentifier\(/.test(q)) { const p = Object.values(sh.produtos).find(x => x.handle === v.identifier.handle); return { data: { productByIdentifier: p ? { id: p.id, handle: p.handle } : null } }; }
    if (/publications\(/.test(q)) return { data: { publications: { nodes: sh.canais } } };
    if (/publishablePublish/.test(q)) { sh.publicados.push(v.id); return { data: { publishablePublish: { userErrors: [] } } }; }
    if (/productVariantsBulkUpdate/.test(q)) { const p = sh.produtos[v.productId]; p.price = v.variants[0].price; return { data: { productVariantsBulkUpdate: { productVariants: [{ id: 'V', price: p.price }], userErrors: [] } } }; }
    if (/fileUpdate\(/.test(q)) { v.files.forEach(f => f.referencesToRemove.forEach(id => { const p = sh.produtos[id]; p.fotos = p.fotos.filter(x => x.id !== f.id); })); return { data: { fileUpdate: { files: v.files.map(f => ({ id: f.id })), userErrors: [] } } }; }
    if (/query fotos/.test(q)) { const p = sh.produtos[v.id]; return { data: { product: p ? { media: { nodes: p.fotos.map(f => ({ id: f.id, status: f.status || 'READY' })) } } : null } }; }
    if (/product\(id/.test(q)) { const p = sh.produtos[v.id]; return { data: { product: p ? { status: p.status, onlineStoreUrl: p.status === 'ACTIVE' && !sh.semCanal ? 'https://cairospecialbikes.com.br/products/' + p.handle : null, totalInventory: p.totalInventory, tracksInventory: p.tracksInventory, variants: { nodes: [{ id: 'V' + p.id, price: p.price }] } } : null } }; }
    throw new Error('consulta desconhecida: ' + q);
  };
  // ---- Mercado Livre de mentira
  const ml = g.ml = { itens: {}, n: 0, refresh: 'R0', trocas: 0, acesso: '', tarifa: (p, t) => ({ pct: t === 'gold_pro' ? 19 : 14, fixo: 0 }), chamadas: [], atributos: [{ id: 'BRAND', name: 'Marca', tags: { required: true } }, { id: 'MODEL', name: 'Modelo', tags: { required: true } }], tags: [] };
  const mercado = (url, op) => {
    const m = (op.method || 'get'), c = url.replace('https://api.mercadolibre.com', ''), d = op.contentType ? JSON.parse(op.payload) : op.payload;
    if (/^\/oauth/.test(c)) {
      ml.corpo = d; if (ml.oauthFora) return [503, {}];
      if (d.grant_type === 'authorization_code') { if (d.code !== 'BOM') return [400, { error: 'invalid_grant' }]; }
      else if (d.refresh_token !== ml.refresh) return [400, { error: 'invalid_grant' }];
      ml.trocas++; ml.refresh = 'R' + ml.trocas; ml.acesso = 'A' + ml.trocas; return { access_token: ml.acesso, refresh_token: ml.refresh, expires_in: 21600 };
    }
    ml.chamadas.push(m + ' ' + c);
    if (op.headers.Authorization !== 'Bearer ' + ml.acesso) return [401, { message: 'invalid token' }];
    if (ml.forcar) { const f = ml.forcar(m, c, d); if (f) return f; }
    if (/listing_prices/.test(c)) {
      const q = new URL(url).searchParams, p = Number(q.get('price')), t = q.get('listing_type_id'), x = ml.tarifa(p, t);
      if (ml.semTarifa) return {};
      const total = x.total !== undefined ? x.total : Math.round(p * x.pct + x.fixo * 100) / 100;
      return { currency_id: x.moeda || 'BRL', listing_type_id: t, sale_fee_amount: total, sale_fee_details: x.semDetalhe ? undefined : { percentage_fee: x.pct, fixed_fee: x.fixo, gross_amount: total } };
    }
    if (/domain_discovery/.test(c)) return ml.semCategoria ? [] : [{ category_id: 'MLB1292', category_name: 'Bicicletas' }];
    if (/\/attributes$/.test(c)) return ml.atributos;
    if (/\/users\/me/.test(c)) return { id: 9, tags: ml.tags };
    if (/items\/search/.test(c)) { const sku = decodeURIComponent(c.split('=')[1]); return { results: Object.values(ml.itens).filter(i => i.sku === sku).map(i => i.id) }; }
    if (/^\/items\/validate/.test(c)) { ml.validado = d; return ml.recusa ? [400, ml.recusa] : [204, '']; }
    if (/\/description$/.test(c)) { if (ml.semDescricao) return [500, {}]; ml.itens[c.split('/')[2]].descricao = d.plain_text; return {}; }
    if (m === 'post' && c === '/items') {
      const i = { id: 'MLB' + (100 + ++ml.n), price: ml.outroPreco || d.price, currency_id: 'BRL', status: 'active', permalink: 'https://produto.mercadolivre.com.br/MLB-' + ml.n, category_id: d.category_id, listing_type_id: d.listing_type_id, shipping: { free_shipping: !!ml.freteGratis }, sold_quantity: 0, sku: d.seller_custom_field, enviado: d };
      ml.itens[i.id] = i; if (ml.perder) { ml.perder = false; throw new Error('Address unavailable'); } return i;
    }
    const i = ml.itens[c.split('/')[2]]; if (!i) return [404, { message: 'not found' }];
    if (m === 'put') { if (ml.travaPreco) delete d.price; Object.assign(i, d); }
    return i;
  };
  const resposta = (cod, corpo) => ({ getResponseCode: () => cod, getContentText: () => typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
  // a página como o cliente a abre: demora g.demora consultas para aparecer
  const pagina = h => {
    if (g.pagina) return g.pagina(h);
    const p = Object.values(sh.produtos).find(x => x.handle === h && x.status === 'ACTIVE'), s = (g.noSite || []).find(x => x.handle === h);
    if (p && g.demora) { g.demora--; return [404, 'x']; }
    return p ? { price: Math.round(Number(p.price) * 100), available: p.totalInventory > 0 } : s ? { price: Math.round(Number(s.price) * 100), available: s.available } : [404, '<html>'];
  };
  const rede = (url, op = {}) => {
    g.pedidos.push((op.method || 'get') + ' ' + url); let r;
    if (g.semRede && g.semRede.test(url)) throw new Error('Address unavailable');
    if (/auth\/v1/.test(url)) r = { access_token: 't' };
    else if (/storage\/v1/.test(url)) { if (op.method === 'post') g.guardadas[url.split('/posts/')[1]] = 1; else JSON.parse(op.payload).prefixes.forEach(n => delete g.guardadas[n]); r = {}; }
    else if (/suggest\.json/.test(url)) r = { resources: { results: { products: g.noSite || [] } } };
    else if (/cairospecialbikes\.com\.br\/products\/[^/]+\.js/.test(url)) r = pagina(url.match(/products\/([^/]+)\.js/)[1]);
    else if (/myshopify/.test(url)) r = shopify(url, op);
    else if (/mercadolibre/.test(url)) r = mercado(url, op);
    else throw new Error('endereço inesperado: ' + url);
    return Array.isArray(r) && typeof r[0] === 'number' ? resposta(r[0], r[1]) : resposta(200, r);
  };
  const p2 = x => String(x).padStart(2, '0'), trava = nome => ({ tryLock: () => { if (g[nome]) throw new Error('trava dentro de trava'); g[nome] = true; g.travas = (g.travas || 0) + 1; return !g.ocupada; }, releaseLock() { g[nome] = false; } });
  const doc = trava('t1'), scr = trava('t2');
  const ctx = {
    Date: Relogio, console: { warn: t => g.registro.push(String(t)), log: t => g.registro.push(String(t)) }, Logger: { log: t => g.registro.push(String(t)) },
    HtmlService: { createHtmlOutput: h => ({ h, setTitle() { return this; }, addMetaTag() { return this; } }), createHtmlOutputFromFile: n => ({ h: 'app', addMetaTag() {}, setTitle() {}, setFaviconUrl() {} }) },
    SpreadsheetApp: { getActive: () => ss, flush() {} }, LockService: { getDocumentLock: () => doc, getScriptLock: () => scr },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => g.props[k] || null, setProperty: (k, v) => { g.props[k] = v; }, deleteProperty: k => { delete g.props[k]; } }), getUserProperties: () => ({ getProperty: () => null }) },
    CacheService: { getScriptCache: () => ({ get: k => g.cache[k] || null, put: (k, v) => { g.cache[k] = v; }, remove: k => { delete g.cache[k]; }, removeAll: ks => ks.forEach(k => delete g.cache[k]) }) },
    Session: { getScriptTimeZone: () => PROJETO, getActiveUser: () => ({ getEmail: () => 'cairo@loja.com' }) },
    Utilities: { sleep: n => { g.relogio += n; }, getUuid: () => 'u-' + (g.uuid = (g.uuid || 0) + 1), base64Decode: x => x, formatDate, parseDate },
    UrlFetchApp: { fetch: rede, fetchAll: rs => rs.map(r => rede(r.url, r)) },
  };
  Object.assign(g, new Function(...Object.keys(ctx), codigo + '\nreturn { ' + PUBLICAS.concat(INTERNAS).join(', ') + ' };')(...Object.values(ctx)));
  if (taxas && acesso) for (const c in taxas) g.salvarTaxa({ canal: c, taxa: taxas[c] });
  g.linha = (nome, i) => { const [c, ...l] = g.abas[nome] || [[]]; return l[i || 0] && Object.fromEntries(c.map((k, j) => [k, String(l[i || 0][j] ?? '')])); };
  g.anuncio = canal => { const [c, ...l] = g.abas['Anúncios'] || [[]]; const x = l.filter(r => r[1] === g.CANAIS.find(k => k.id === canal).nome); if (x.length > 1) throw new Error('linha repetida na aba Anúncios'); return x[0] && Object.fromEntries(c.map((k, j) => [k, String(x[0][j] ?? '')])); };
  g.mudar = (col, v, l = 1) => { const m = g.abas['Consignações']; m[l][m[0].indexOf(col)] = v; };
  g.tela = (canal, id = '101') => g.listarAnuncios().kits.find(k => k.id === id).canais.find(c => c.canal === canal);
  g.passar = min => { g.relogio += min * 60000; g.publicarPosts(); };
  return g;
}
const KIT = { chave: 'kit-abc-123', id: '101', nome: 'Bicicleta Cannondale Systemsix Hi-Mod', tamanho: '58 cm', ano: '2021', descricao: DESCRICAO, preco: 53900, fotos: [FOTO, FOTO, FOTO], arte: FOTO };
const comKit = o => { const g = carregar(o); g.salvarKit({ ...KIT, preco: (o && o.valor) || 53900, ...((o && o.valor) ? { descricao: 'Bike' } : {}), ...((o || {}).kit) }); return g; };
const noSite = o => { const g = comKit(o); g.criarNoSite({ id: '101', preco: 53900 }); return g; };
const ML = (g, tipo = 'gold_pro', o = {}) => g.publicarNoMercadoLivre({ id: '101', tipo, preco: g.cotarMercadoLivre('101').tipos.find(t => t.tipo === tipo).preco, atributos: {}, ...o });
const noMl = o => { const g = comKit(o); ML(g); return g; };

let falhas = 0, total = 0, letra = '', n = 0;
function parte(l, nome) { letra = l; n = 0; console.log(l + '. ' + nome); }
function caso(nome, fn) { total++; n++; try { fn(); if (process.argv[2] === '-v') console.log('  ✓ ' + letra + n + ' ' + nome); } catch (e) { falhas++; console.log('  ✗ ' + letra + n + ' ' + nome + ': ' + e.message); } }
function igual(a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('esperado ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); }
function falha(fn, trecho) { try { fn(); } catch (e) { if (!e.message.includes(trecho)) throw new Error('erro errado: ' + e.message); return; } throw new Error('deveria ter recusado'); }
const X = carregar();

// ==================================================================== K. a conta
// O oráculo não usa a fórmula do app: procura, por busca, o menor preço em que a loja recebe o valor cheio.
const desconto = (p, bp, fixo) => (p * BigInt(bp) + 9999n) / 10000n + BigInt(fixo);
function oraculo(valorC, bp, fixo) { let a = BigInt(valorC), b = BigInt(valorC) * 3n + BigInt(fixo) * 3n + 10n; const v = BigInt(valorC); while (a < b) { const m = (a + b) / 2n; if (m - desconto(m, bp, fixo) >= v) b = m; else a = m + 1n; } return Number(a); }
let semente = 20261224; const sorte = max => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente % max; };
function varrer(bp, fixo, valores) {
  for (const v of valores) {
    const min = oraculo(v, bp, fixo), c = X.conta_(v, bp, fixo), passo = min >= 500000 ? 10000 : min >= 50000 ? 1000 : 100;
    if (X.precoMinimo_(v, bp, fixo) !== min) throw new Error('mínimo de ' + v + ' a ' + bp + ': ' + X.precoMinimo_(v, bp, fixo) + ', certo ' + min);
    if (c.preco - Number(desconto(BigInt(c.preco), bp, fixo)) < v) throw new Error('a loja recebe menos em ' + v);
    if (c.preco < min || c.preco >= min + passo || c.preco % passo) throw new Error('arredondou errado em ' + v + ': ' + c.preco);
    if (c.recebe + c.cobra !== c.preco || !Number.isSafeInteger(c.preco)) throw new Error('soma não bate em ' + v);
  }
}
const PRECOS = []; for (let r = 10; r <= 1000000; r += r < 1000 ? 7 : r < 20000 ? 97 : 1709) PRECOS.push(r * 100); PRECOS.push(100000000);
const QUEBRADOS = Array.from({ length: 1500 }, () => 1000 + sorte(99999000));

parte('K', 'Erro no cálculo do preço para');
for (let t = 10; t <= 20; t++) caso('taxa de ' + t + '%: ' + PRECOS.length + ' preços de R$ 10 a R$ 1 milhão batem com o segundo cálculo', () => varrer(t * 100, 0, PRECOS));
for (const t of [1, 5, 11.5, 12.5, 13.99, 14.5, 16.49, 17.5, 18.25, 25, 33.33, 40]) caso('taxa de ' + t + '%: 1.500 preços quebrados em centavos', () => varrer(Math.round(t * 100), 0, QUEBRADOS));
for (const [t, f] of [[15, 675], [19, 600], [14, 5], [12, 100000], [0, 675], [16.5, 1999]]) caso('taxa de ' + t + '% mais R$ ' + f / 100 + ' fixos', () => varrer(Math.round(t * 100), f, QUEBRADOS.slice(0, 700)));
caso('todas as 4.001 taxas possíveis, de 0% a 40%, em R$ 53.900', () => { for (let bp = 0; bp <= 4000; bp++) if (bp) varrer(bp, 0, [5390000]); });
caso('todas as 4.001 taxas possíveis em R$ 17.900', () => { for (let bp = 1; bp <= 4000; bp++) varrer(bp, 0, [1790000]); });
caso('20 mil combinações sorteadas de preço, taxa e valor fixo', () => { for (let i = 0; i < 20000; i++) varrer(1 + sorte(4000), sorte(100001), [1000 + sorte(99999001)]); });
caso('preço maior nunca deixa a loja com menos', () => { let a = 0; for (const v of PRECOS) { const c = X.conta_(v, 1500, 0); if (c.preco < a) throw new Error('desceu em ' + v); a = c.preco; } });
caso('taxa maior nunca baixa o preço', () => { let a = 0; for (let bp = 1; bp <= 4000; bp++) { const p = X.conta_(5390000, bp, 0).preco; if (p < a) throw new Error('desceu em ' + bp); a = p; } });
caso('R$ 53.900 com 15%: anuncia 63.500 e a loja recebe 53.975', () => { const c = X.conta_(5390000, 1500, 0); igual([c.preco, c.cobra, c.recebe], [6350000, 952500, 5397500]); });
caso('R$ 53.900 com 19%: anuncia 66.600 e a loja recebe 53.946', () => { const c = X.conta_(5390000, 1900, 0); igual([c.preco, c.recebe], [6660000, 5394600]); });
caso('R$ 17.900 com 15%: anuncia 21.100 e a loja recebe 17.935', () => { const c = X.conta_(1790000, 1500, 0); igual([c.preco, c.recebe], [2110000, 1793500]); });
caso('somar 10% com taxa de 15% daria prejuízo, e a conferência recusa', () => falha(() => X.fechar_(5390000, 5929000, 1500, 0), 'Erro no cálculo do preço'));
caso('somar 15% com taxa de 15% também é recusado', () => falha(() => X.fechar_(5390000, 6198500, 1500, 0), 'Erro no cálculo do preço'));
caso('um centavo a menos que o mínimo é recusado', () => { const m = X.precoMinimo_(5390000, 1500, 0); X.fechar_(5390000, m, 1500, 0); falha(() => X.fechar_(5390000, m - 1, 1500, 0), 'Erro no cálculo do preço'); });
caso('sem taxa, o preço é exatamente o da planilha', () => { for (const v of [1000, 89050, 1790000, 5390000, 5391234]) { const c = X.conta_(v, 0, 0); igual([c.preco, c.recebe, c.cobra], [v, v, 0]); } });
caso('conta com número impossível não passa', () => { for (const v of [NaN, Infinity, undefined]) falha(() => X.conta_(v, 1500, 0), 'Erro no cálculo do preço'); });
caso('o acréscimo do arredondamento fica abaixo de 2% em bikes acima de R$ 500', () => { for (const v of PRECOS) if (v >= 50000) { const m = X.precoMinimo_(v, 1500, 0), c = X.conta_(v, 1500, 0).preco; if ((c - m) / m > 0.0201) throw new Error(v + ': ' + (c - m) / m); } });
caso('arredonda para cima de 100 em 100, de 10 em 10 e de 1 em 1', () => igual([500001, 500000, 50001, 50000, 49901, 49900, 6341177].map(X.arredondar_), [510000, 500000, 51000, 50000, 50000, 49900, 6350000]));
caso('o desconto do canal arredonda contra a loja', () => igual([X.cobra_(1, 1500, 0), X.cobra_(100, 1500, 0), X.cobra_(101, 1500, 0), X.cobra_(0, 1500, 5)], [1, 15, 16, 5]));

// ==================================================================== L. leitura de números
parte('L', 'Leitura de taxas e valores');
for (const [t, bp] of [['15', 1500], ['15%', 1500], [' 15 % ', 1500], ['12,5', 1250], ['12.5', 1250], [15, 1500], [12.5, 1250], ['16,49', 1649], ['0', 0], ['1', 100], ['40', 4000], ['', null], [null, null], [undefined, null]]) caso('taxa ' + JSON.stringify(t) + ' vira ' + bp, () => igual(X.taxaBp_(t), bp));
for (const [t, m] of [['0,15', '%? Para 15%, digite 15'], [0.15, '%? Para 15%, digite 15'], ['0.99', 'digite 15'], ['41', 'acima'], ['99', 'acima'], ['150', 'inválida'], ['-15', 'inválida'], ['quinze', 'inválida'], ['15,555', 'inválida'], ['1e1', 'inválida'], ['15/10', 'inválida'], ['15 a 19', 'inválida'], ['=15', 'inválida'], [NaN, 'inválida']]) caso('taxa ' + JSON.stringify(t) + ' é recusada', () => falha(() => X.taxaBp_(t), m));
for (const [t, c] of [['', 0], ['6,75', 675], ['6.75', 675], ['R$ 6,75', 675], ['1.000', 100000], [6, 600], ['0', 0]]) caso('valor fixo ' + JSON.stringify(t) + ' vira ' + c + ' centavos', () => igual(X.fixoC_(t), c));
for (const t of ['-5', 'seis', '1.001', '6,755', '5%']) caso('valor fixo ' + JSON.stringify(t) + ' é recusado', () => falha(() => X.fixoC_(t), 'Valor fixo inválido'));
for (const [t, c] of [[53900, 5390000], ['53.900', 5390000], ['R$ 53.900,00', 5390000], ['53,900', 5390000], ['53900,5', 5390050], ['R$ 1.234,56', 123456], ['17900', 1790000], [10, 1000], [1000000, 100000000], [0.1 + 0.2 + 99.7, 10000]]) caso('valor ' + JSON.stringify(t) + ' vira ' + c + ' centavos', () => igual(X.centavos_(t), c));
for (const t of ['', 0, 9.99, 1000001, 'a combinar', -500, 53.905, null]) caso('valor ' + JSON.stringify(t) + ' é recusado', () => { try { X.centavos_(t); } catch (e) { return; } throw new Error('aceitou'); });
caso('centavos viram texto sem perder nada, em 100 mil valores', () => { for (let c = 1; c < 100000001; c += 997) if (Math.round(Number(X.decimal_(c)) * 100) !== c || X.lidoC_(X.decimal_(c)) !== c) throw new Error('errou em ' + c); });
caso('valores aparecem como a loja escreve', () => igual([100, 99900, 5390000, 5390050, 5390005, 123456789].map(X.reais_), ['R$ 1', 'R$ 999', 'R$ 53.900', 'R$ 53.900,50', 'R$ 53.900,05', 'R$ 1.234.567,89']));

// ==================================================================== M. taxas cadastradas
parte('M', 'Taxas cadastradas');
caso('sem taxa não há preço, e a tela diz o que falta', () => { const g = comKit({ taxas: null }), t = g.tela('semexe'); igual([t.preco, /Cadastre a taxa de Semexe/.test(t.falta)], [undefined, true]); });
caso('sem taxa ninguém copia nem marca anúncio', () => { const g = comKit({ taxas: null }); falha(() => g.kitDoCanal('101', 'semexe'), 'Cadastre a taxa'); falha(() => g.marcarAnuncio({ id: '101', canal: 'semexe', noAr: true, preco: 63500 }), 'Cadastre a taxa'); });
caso('falta de taxa em um lugar não atrapalha os outros', () => { const g = comKit({ taxas: null }); igual([g.tela('olx').preco, g.tela('site').preco], [53900, 53900]); });
caso('taxa salva aparece com um exemplo que fecha', () => { const s = X.listarTaxas().find(t => t.canal === 'semexe'); igual([s.taxa, s.exemplo.preco, s.exemplo.recebe], [15, 11800, 10030]); });
caso('mudar a taxa troca a linha, sem criar outra', () => { const g = carregar(); g.salvarTaxa({ canal: 'semexe', taxa: '13' }); igual([g.abas.Taxas.length, g.linha('Taxas', 1)['Taxa (%)']], [3, '13']); });
caso('taxa com vírgula volta igual', () => { const g = carregar(); g.salvarTaxa({ canal: 'semexe', taxa: '13,75' }); igual(g.listarTaxas().find(t => t.canal === 'semexe').taxa, 13.75); });
caso('taxa vazia não é gravada', () => falha(() => carregar().salvarTaxa({ canal: 'semexe', taxa: '' }), 'Informe a taxa'));
caso('zero escrito de propósito vale', () => { const g = comKit({ taxas: { semexe: '0' } }); igual(g.tela('semexe').preco, 53900); });
caso('alguém escreve 0,15 direto na planilha: erro, não preço', () => { const g = comKit(); g.abas.Taxas[2][1] = 0.15; igual([g.tela('semexe').preco, /%\? Para 15%, digite 15/.test(g.tela('semexe').falta)], [undefined, true]); });
caso('alguém escreve texto na taxa: erro, não preço', () => { const g = comKit(); g.abas.Taxas[2][1] = 'ver com o Cairo'; igual(g.tela('semexe').preco, undefined); });
caso('taxa apagada na planilha volta a pedir cadastro', () => { const g = comKit(); g.abas.Taxas[2][1] = ''; igual(/Cadastre a taxa/.test(g.tela('semexe').falta), true); });
caso('linha repetida na aba Taxas para o preço em vez de escolher uma', () => { const g = comKit(); g.abas.Taxas.push(['Semexe', '10', '', '', '']); igual([g.tela('semexe').preco, /duas vezes/.test(g.tela('semexe').falta)], [undefined, true]); });
caso('coluna renomeada na aba Taxas é avisada', () => { const g = comKit(); g.abas.Taxas[0][1] = 'Percentual'; falha(() => g.listarAnuncios(), 'Taxa (%)'); });
caso('lugar desconhecido é recusado', () => falha(() => X.salvarTaxa({ canal: 'ebay', taxa: '10' }), 'desconhecido'));
caso('valor fixo entra na conta', () => { const g = comKit(); g.salvarTaxa({ canal: 'semexe', taxa: '15', fixo: '100' }); const t = g.tela('semexe'); igual([t.preco, t.recebe >= 53900], [63600, true]); });
caso('taxa em lugar gratuito também funciona', () => { const g = comKit(); g.salvarTaxa({ canal: 'olx', taxa: '5' }); igual(g.tela('olx').preco, 56800); });

// ==================================================================== N. texto e título
parte('N', 'Texto de cada lugar');
const limpo = (t, v = 5390000, s = false) => X.textoLimpo_(t, v, s);
for (const l of ['Por: R$ 53.900', 'R$53.900,00 à vista', 'De: R$ 59.900', 'Valor: 53900', 'Preço: a combinar', 'Só 53.900', 'Leve por 53900', '53.900,00', '54 mil reais', '12x de R$ 5.120', '10x sem juros', '18 x no cartão', 'https://cairospecialbikes.com.br', 'www.loja.com', 'cairospecialbikes.com.br', 'Siga @cairospecialbikes', 'Chama no WhatsApp', 'chama no whats app', 'Veja no Instagram', '(11) 98765-4321', '(11) 9 8765-4321', '11 98765-4321', '98765 4321', '3456-7890', 'PROMOÇÃO imperdível', 'Link do site na bio', 'Oferta imperdível!!!🔥🔥🔥', '🔥 Promoção de Natal! 🎄', 'BLACK FRIDAY!', '#swift #swiftbikes', '#mavic', 'Vendo sem as rodas por R$ 59900']) caso('sai: ' + l, () => igual(limpo('Quadro\n' + l + '\nRodas'), 'Quadro\nRodas'));
for (const l of ['Tamanho: 58 cm', 'Ano 2021-2022', 'Modelo 2021', 'Grupo Shimano Ultegra 8170 Di2 2x12v', 'Cassete 11-34, coroas 52-36', 'Rodas Zipp 404', 'Peso: 7,2 kg', 'Pneus 700x28c', 'Freio a disco 160 mm', 'Sram Red eTap AXS', 'Potenciômetro 4iiii', 'Medida de 53 a 56 cm', 'Garfo com 120 mm de curso', 'Rodou 1.500 km', 'Quadro: S-Works Tarmac SL8 FACT 12r Carbon, Part No. 94924-0058.', 'Oferece trocas precisas em qualquer terreno']) caso('fica: ' + l, () => igual(limpo(l), l));
caso('a descrição de verdade perde preço, link e contato, e guarda as peças', () => igual(limpo(DESCRICAO), 'Bicicleta Cannondale Systemsix Hi-Mod 🚴\n\nTamanho: 58 cm\nQuadro em carbono\nGrupo Shimano Dura-Ace Di2 2x12v\nAno 2021-2022'));
caso('no Mercado Livre sai sem emoji e com acento', () => igual(limpo('Câmbio eletrônico 🚴✅ • ótimo', 5390000, true), 'Câmbio eletrônico  • ótimo'));
caso('nenhum canal com taxa mostra o preço da loja', () => { const g = comKit(); for (const c of ['mercadolivre', 'semexe']) { const t = g.kitDoCanal('101', c).texto; if (/53\.?900|R\$|http|98765/.test(t)) throw new Error(c + ': ' + t); } });
caso('no WhatsApp vai a descrição inteira', () => igual(comKit().kitDoCanal('101', 'whatsapp').texto, DESCRICAO));
caso('preço mudou na planilha: o WhatsApp não entrega o texto velho', () => { const g = comKit(); g.mudar('Valor (R$)', 49900); falha(() => g.kitDoCanal('101', 'whatsapp'), 'informa R$ 53.900 e a planilha, R$ 49.900'); });
caso('preço mudou na planilha: OLX e Semexe já saem com o novo', () => { const g = comKit(); g.mudar('Valor (R$)', 49900); igual([g.kitDoCanal('101', 'olx').preco, g.kitDoCanal('101', 'semexe').preco], [49900, 58800]); });
for (const [t, v, ok] of [['Por: R$ 53.900', 5390000, 1], ['Por: R$ 52.900', 5390000, 0], ['De: R$ 59.900\nPor: R$ 53.900', 5390000, 1], ['De: R$ 53.900\nPor: R$ 49.900', 5390000, 0], ['Sem preço nenhum', 5390000, 1], ['Por: R$ 49.900\nValor de tabela R$ 53.900', 5390000, 0], ['R$ 53.900 ou 12x de R$ 5.120', 5390000, 1], ['R$ 53.900,00.', 5390000, 1], ['Hoje R$ 1.000', 5390000, 0], ['Rodas de R$ 9.000 inclusas, por R$ 53.900', 5390000, 1],
  // como a loja já escreveu: opção de rodas, à vista e no cartão, quanto o dono pagou, tudo na mesma linha
  ['Por: R$ 53900 c/ rodas de carbono\nPor: R$ 49900 c/ rodas de alumínio', 5390000, 1], ['Por: R$ 57.900,00 em 12x no cartão ou R$53.900,00 à vista', 5390000, 1], ['Valor de aquisição da bicicleta: R$ 70.000,00.', 5390000, 1], ['Preço: R$ 53900 c/ rodas X\nVendo sem as rodas por R$ 49900', 5390000, 1],
  ['Promoção!!🔥🔥De: R$ 59.900,00Por:R$ 53.900,00', 5390000, 1], ['De: R$ 59.900,00 Por: R$ 52.900,00', 5390000, 0], ['Por: R$ 49900 c/ rodas de alumínio', 5390000, 0], ['Custou R$ 70.000, vendo por R$ 53.900', 5390000, 1], ['R$ 53,900,00', 5390000, 1], ['A partir de R$ 49.900', 5390000, 0]]) caso((ok ? 'aceita' : 'recusa') + ' "' + t.replace('\n', ' / ') + '" com R$ 53.900 na planilha', () => ok ? X.conferirPrecoNoTexto_(t, v) : falha(() => X.conferirPrecoNoTexto_(t, v), 'Corrija antes de anunciar'));
caso('a tela e o servidor ignoram os mesmos valores', () => { const r = f => /\nvar OUTRO_VALOR = (.*);\n/.exec(fs.readFileSync(path.join(__dirname, f), 'utf8'))[1]; igual(r('Canais.gs'), r('Formulario.html')); });
const kt = (Nome, Tamanho = '', Ano = '') => ({ Nome, Tamanho, Ano });
caso('título leva tamanho e ano quando cabem', () => igual(X.titulo_(kt('Bicicleta Cannondale Systemsix Hi-Mod', '58 cm', '2021'), 60), 'Bicicleta Cannondale Systemsix Hi-Mod Tam 58 2021'));
caso('título não passa do limite nem corta palavra', () => { for (let m = 20; m < 100; m++) { const t = X.titulo_(kt('Bicicleta Specialized S-Works Tarmac SL7 Dura-Ace Di2 Roval Rapide CLX', '56', '2022'), m); if (t.length > m || /\s$|(Rov|Rap|Spec|Dur)$/.test(t)) throw new Error(m + ': ' + t); } });
caso('título sem tamanho nem ano não inventa', () => igual([X.titulo_(kt('Bike X', 'N/A', 'N/A'), 60), X.titulo_(kt('Bike X'), 60)], ['Bike X', 'Bike X']));

// ==================================================================== O. fotos e descrição guardadas
parte('O', 'Fotos e descrição guardadas');
caso('guarda as fotos e a arte numa pasta só dessa bike', () => igual(Object.keys(comKit().guardadas), [1, 2, 3, 4].map(i => 'kit-101-kit-abc-123/' + i + '.jpg')));
caso('os anúncios usam as fotos limpas, sem a arte', () => { const k = comKit().kitDoCanal('101', 'olx'); igual([k.fotos.length, /\/4\.jpg$/.test(k.arte), k.fotos.some(f => /\/4\.jpg/.test(f)), k.modo], [3, true, false, 'cruas']); });
caso('sem arte também funciona', () => { const k = comKit({ kit: { arte: '' } }).kitDoCanal('101', 'olx'); igual([k.fotos.length, k.arte], [3, '']); });
caso('salvar duas vezes não repete nada', () => { const g = comKit(), n = g.pedidos.length; g.salvarKit(KIT); igual([g.abas.Kits.length, g.pedidos.length], [2, n]); });
caso('refazer troca a linha e guarda as fotos novas', () => { const g = comKit(); g.salvarKit({ ...KIT, chave: 'kit-nova-456' }); igual([g.abas.Kits.length, g.linha('Kits').Pasta, Object.keys(g.guardadas).length], [2, 'kit-101-kit-nova-456', 8]); });
caso('fotos antigas são apagadas um dia depois de trocadas, mesmo trocando duas vezes no mesmo dia', () => { const g = comKit(), pastas = () => [...new Set(Object.keys(g.guardadas).map(f => f.replace(/^.*(kit-[a-z]+-\d+)\/.*$/, '$1')))].sort(); g.salvarKit({ ...KIT, chave: 'kit-nova-456' }); g.passar(120); g.salvarKit({ ...KIT, chave: 'kit-nova-789' }); g.passar(61); igual(pastas().length, 3); g.passar(1322); igual(pastas(), ['kit-nova-456', 'kit-nova-789']); g.passar(1440); g.passar(61); igual([pastas(), g.props.FOTOS_APAGAR], [['kit-nova-789'], '[]']); });
for (const [o, m] of [[{ chave: '../x' }, 'Recarregue'], [{ id: '999' }, 'Selecione a bike'], [{ id: '102' }, 'não está mais em estoque'], [{ preco: 52900 }, 'o da planilha é R$ 53.900'], [{ preco: 'x' }, 'planilha'], [{ descricao: '' }, 'Informe a descrição'], [{ descricao: 'Por: R$ 50.000' }, 'informa R$ 50.000'], [{ fotos: [] }, 'Adicione as fotos'], [{ fotos: ['iVBOR'] }, 'Falha no envio'], [{ fotos: Array(11).fill(FOTO) }, 'até 10'], [{ arte: '<svg>' }, 'Falha no envio']]) caso('recusa ' + JSON.stringify(o).slice(0, 40), () => { const g = carregar(); falha(() => g.salvarKit({ ...KIT, ...o }), m); igual(g.abas.Kits, undefined); });
caso('fotos de bike vendida há mais de um mês são apagadas', () => { const g = comKit(); g.mudar('Status', 'Vendido'); g.mudar('Data Saída', '2026-12-24'); g.passar(61); igual(Object.keys(g.guardadas).length, 4); g.passar(33 * 1440); igual([Object.keys(g.guardadas).length, g.linha('Kits').Fotos], [0, '0']); });

parte('O1', 'Anúncio guardado de novo, com outra foto ou outro texto');
const DE_NOVO = { ...KIT, chave: 'kit-nova-456', fotos: [FOTO, FOTO] }, MUDARAM = /As fotos ou o texto foram alterados\. Atualize este canal|FOTOS: As fotos ou o texto foram alterados\. Atualize este canal/;
const refeito = g => { g.salvarKit(DE_NOVO); return g; }, marcado = (g, c = 'olx') => { g.marcarAnuncio({ id: '101', canal: c, noAr: true, preco: 53900 }); return g; };
caso('onde já está no ar, avisa que falta trocar lá, e o aviso sai quando a pessoa troca', () => { const g = refeito(marcado(comKit())); igual([g.tela('olx').situacao, MUDARAM.test(g.tela('olx').aviso), g.tela('semexe').aviso], ['No ar', true, '']); g.jaTroquei('101', 'olx'); igual([g.tela('olx').situacao, g.tela('olx').aviso, g.tela('olx').anunciado], ['No ar', '', 53900]); });
caso('no primeiro salvamento não há o que avisar', () => { const g = comKit(); igual(g.abas['Anúncios'], undefined); });
caso('lugar de onde o anúncio já saiu não ganha aviso', () => { const g = marcado(comKit()); g.marcarAnuncio({ id: '101', canal: 'olx', noAr: false }); refeito(g); igual([g.tela('olx').situacao, g.tela('olx').aviso], ['Fora do ar', '']); });
const noArNoSite = () => { const g = noSite(); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); return g; }, produto = g => { const ps = Object.values(g.sh.produtos); igual(ps.length, 1); return ps[0]; };
const FOTOS_DE = p => [p.fotos.length, p.fotos.every(f => /kit-nova-456/.test(f.url))];
caso('produto no ar no site: avisa, e trocar deixa só as fotos novas, sem tirar do ar nem mexer em preço e estoque', () => { const g = refeito(noArNoSite()), p = produto(g); igual([g.tela('site').situacao, g.tela('site').cuidado, MUDARAM.test(g.tela('site').aviso)], ['No ar', true, true]); p.totalInventory = 0; g.trocarNoSite('101'); igual([p.status, p.price, p.totalInventory, ...FOTOS_DE(p), g.tela('site').situacao, g.tela('site').aviso], ['ACTIVE', '53900.00', 0, 2, true, 'No ar', '']); });
caso('o texto e o nome das fotos também vão', () => { const g = noArNoSite(); g.salvarKit({ ...DE_NOVO, descricao: 'Bicicleta <nova>\n\nR$ 53.900' }); g.trocarNoSite('101'); const p = produto(g); igual([/&lt;nova&gt;/.test(p.texto), p.fotos[1].alt], [true, 'Bicicleta Cannondale Systemsix Hi-Mod, foto 2']); });
caso('rascunho: trocar não põe no ar; pôr no ar troca sozinho', () => { let g = refeito(noSite()); g.trocarNoSite('101'); igual([produto(g).status, ...FOTOS_DE(produto(g)), g.tela('site').situacao, g.tela('site').aviso], ['DRAFT', 2, true, 'Rascunho', '']); g = refeito(noSite()); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); igual([produto(g).status, ...FOTOS_DE(produto(g)), g.tela('site').situacao, g.tela('site').aviso], ['ACTIVE', 2, true, 'No ar', '']); });
caso('tirado do ar antes ou depois de mudar as fotos: volta com as novas, no mesmo produto', () => { for (const antes of [true, false]) { const g = noArNoSite(); if (antes) g.tirarDoAr('101', 'site'); refeito(g); if (!antes) g.tirarDoAr('101', 'site'); igual([g.tela('site').situacao, produto(g).status], ['Fora do ar', 'DRAFT']); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); igual([produto(g).status, ...FOTOS_DE(produto(g)), g.tela('site').aviso], ['ACTIVE', 2, true, '']); } });
caso('foto que falhou na Shopify não trava a troca, e a que ainda está sendo processada segura antes de repetir', () => { const g = refeito(noArNoSite()), p = produto(g); p.fotos[0].status = 'FAILED'; g.trocarNoSite('101'); igual(p.fotos.filter(f => f.status !== 'FAILED').length, 2); p.fotos.forEach(f => { f.status = 'PROCESSING'; }); const n = p.fotos.length; falha(() => g.trocarNoSite('101'), 'processando'); igual(p.fotos.length, n); });
caso('caiu entre pôr as novas e tirar as velhas: diz o que houve, e tentar de novo limpa', () => { const g = refeito(noArNoSite()); g.sh.forcar = q => /fileUpdate/.test(q) && { data: { fileUpdate: { files: null, userErrors: [{ message: 'file not ready' }] } } }; falha(() => g.trocarNoSite('101'), 'As fotos novas foram adicionadas, mas as antigas não foram removidas. Tente novamente em um minuto'); igual([produto(g).fotos.length, MUDARAM.test(g.tela('site').aviso)], [5, true]); g.sh.forcar = null; g.trocarNoSite('101'); igual([...FOTOS_DE(produto(g)), g.tela('site').aviso], [2, true, '']); });
caso('sem a permissão de tirar foto, a troca nem começa: o site fica como estava, quantas vezes tentar, e diz o que marcar', () => {
  const g = refeito(noArNoSite()), antes = JSON.stringify(produto(g).fotos); g.sh.pode = ['write_products', 'write_inventory', 'read_locations', 'write_publications'];
  for (let i = 0; i < 3; i++) falha(() => g.trocarNoSite('101'), 'está sem write_files. Em dev.shopify.com, marque em Versions'); igual([JSON.stringify(produto(g).fotos) === antes, MUDARAM.test(g.tela('site').aviso), g.tela('site').situacao], [true, true, 'No ar']);
  // a permissão entra depois, e o acesso guardado ainda é o de antes: quem tira a foto é um acesso novo
  const velho = g.cache.token_shopify; g.sh.pode = null; g.sh.forcar = q => /fileUpdate/.test(q) && g.sh.usou === velho ? { errors: [{ message: 'Access denied for fileUpdate field.' }] } : null;
  g.trocarNoSite('101'); igual([...FOTOS_DE(produto(g)), g.tela('site').aviso], [2, true, '']);
});
caso('Shopify recusou as fotos novas: as antigas continuam e o aviso também', () => { const g = refeito(noArNoSite()); g.sh.forcar = q => /productUpdate/.test(q) && { data: { productUpdate: { product: null, userErrors: [{ message: 'Image URL is invalid' }] } } }; falha(() => g.trocarNoSite('101'), 'Image URL is invalid'); igual([produto(g).fotos.length, produto(g).fotos.some(f => /nova/.test(f.url)), MUDARAM.test(g.tela('site').aviso)], [3, false, true]); });
caso('trocar no site: produto apagado lá, anúncio que o app não criou, bike fechada e sem acesso', () => { let g = refeito(noArNoSite()); g.sh.produtos = {}; falha(() => g.trocarNoSite('101'), 'foi excluído na Shopify'); falha(() => comKit().trocarNoSite('101'), 'O anúncio desta bike não foi criado pelo app. Atualize pela Shopify'); g = noArNoSite(); g.mudar('Status', 'Vendido'); falha(() => g.trocarNoSite('101'), 'não está mais em estoque'); falha(() => carregar({ acesso: false }).trocarNoSite('101'), 'não tem acesso'); });
caso('com a arte escolhida para o site, a troca leva a arte na frente', () => { const g = noArNoSite(); g.escolherFotosDoLugar('site', 'arte'); g.salvarKit({ ...DE_NOVO, arte: FOTO }); g.trocarNoSite('101'); const f = produto(g).fotos; igual([f.length, /\/3\.jpg$/.test(f[0].url), /\/1\.jpg$/.test(f[1].url)], [3, true, true]); });
caso('Mercado Livre pausado: voltar ao ar não esconde que as fotos de lá são as antigas', () => { const g = noMl(); g.tirarDoAr('101', 'mercadolivre'); refeito(g); g.porNoAr({ id: '101', canal: 'mercadolivre', preco: 66600 }); igual([g.tela('mercadolivre').situacao, MUDARAM.test(g.tela('mercadolivre').aviso)], ['No ar', true]); g.jaTroquei('101', 'mercadolivre'); igual(g.tela('mercadolivre').aviso, ''); });
caso('tirar do ar no Mercado Livre não esquece que as fotos são as antigas', () => { const g = refeito(noMl()); g.tirarDoAr('101', 'mercadolivre'); igual([g.tela('mercadolivre').situacao, MUDARAM.test(g.tela('mercadolivre').aviso)], ['Fora do ar', true]); });
caso('acertar o preço não apaga o aviso das fotos', () => { const g = refeito(marcado(comKit())); g.mudar('Valor (R$)', 49900); g.acertarPreco({ id: '101', canal: 'olx', preco: 49900 }); igual([g.tela('olx').anunciado, MUDARAM.test(g.tela('olx').aviso)], [49900, true]); });
caso('aviso de venda e aviso das fotos convivem: "já troquei" só tira o das fotos', () => { const g = noArNoSite(); produto(g).totalInventory = 0; g.passar(61); refeito(g); igual([/^VENDEU/.test(g.tela('site').aviso), MUDARAM.test(g.tela('site').aviso)], [true, true]); g.jaTroquei('101', 'site'); igual(g.tela('site').aviso, 'VENDEU no site. Feche a bike no app e remova dos outros canais.'); });
caso('a ronda de hora em hora não apaga o aviso das fotos, nem quando o preço de lá muda e volta', () => { const g = refeito(noArNoSite()); g.passar(61); g.passar(61); igual(/^FOTOS/.test(g.tela('site').aviso), true); produto(g).price = '50000.00'; g.passar(61); igual([/^PREÇO: no site/.test(g.tela('site').aviso), MUDARAM.test(g.tela('site').aviso)], [true, true]); const n = g.registro.length; g.passar(61); produto(g).price = '53900.00'; g.passar(61); igual([/^FOTOS/.test(g.tela('site').aviso), g.registro.length], [true, n]); });
caso('guardar duas vezes não repete o aviso', () => { const g = refeito(marcado(comKit())), a = g.tela('olx').aviso; g.salvarKit({ ...DE_NOVO, chave: 'kit-nova-789' }); igual(g.tela('olx').aviso, a); });
caso('não deu para tirar do ar: o aviso das fotos continua ali', () => { const g = refeito(noArNoSite()); g.sh.forcar = q => /productUpdate/.test(q) && { data: { productUpdate: { product: null, userErrors: [{ message: 'fora' }] } } }; g.tirarDoAr('101', 'site'); igual([g.tela('site').situacao, /Não foi possível tirar do ar/.test(g.tela('site').aviso), MUDARAM.test(g.tela('site').aviso)], ['No ar', true, true]); });
caso('Mercado Livre: a tentativa sem resposta tinha entrado: o app acha sozinho e, se as fotos mudaram nesse meio-tempo, avisa', () => { for (const muda of [true, false]) { const g = comKit(); g.ml.perder = true; try { g.publicarNoMercadoLivre({ id: '101', tipo: 'gold_pro', preco: 66600, atributos: {} }); } catch (e) { /* a resposta se perdeu */ } if (muda) { g.passar(1); refeito(g); } g.passar(8); falha(() => g.publicarNoMercadoLivre({ id: '101', tipo: 'gold_pro', preco: 66600, atributos: {} }), 'já tem anúncio'); igual([Object.keys(g.ml.itens).length, g.tela('mercadolivre').situacao, MUDARAM.test(g.tela('mercadolivre').aviso)], [1, 'No ar', muda]); } });
caso('abre como foi guardado; bike fechada, sem anúncio ou sem acesso não abre', () => { const g = comKit(), k = g.abrirKit('101'); igual([k.fotos.length, k.nome, k.tamanho, k.ano, k.crua, k.texto === DESCRICAO], [3, 'Bicicleta Cannondale Systemsix Hi-Mod', '58 cm', '2021', false, true]); falha(() => g.abrirKit('103'), 'Esta bike não tem fotos e descrição salvas. Crie um novo anúncio'); g.mudar('Status', 'Vendido'); falha(() => g.abrirKit('101'), 'não está mais em estoque'); falha(() => carregar({ acesso: false }).abrirKit('101'), 'não tem acesso'); falha(() => carregar({ acesso: false }).jaTroquei('101', 'olx'), 'não tem acesso'); });

// ==================================================================== P. anúncios marcados à mão
parte('P1', 'Foto crua ou com a arte');
caso('no WhatsApp a arte vai na frente, nos outros lugares só as cruas', () => { const g = comKit(); igual(['site', 'mercadolivre', 'semexe', 'olx', 'marketplace', 'whatsapp'].map(c => g.kitDoCanal('101', c).modo), ['cruas', 'cruas', 'cruas', 'cruas', 'cruas', 'arte']); });
caso('a escolha vale para a loja inteira e fica guardada', () => { const g = comKit(); g.escolherFotosDoLugar('olx', 'arte'); igual([g.kitDoCanal('101', 'olx').modo, g.kitDoCanal('101', 'marketplace').modo, g.listarAnuncios().kits[0].canais.map(c => c.modo).join()], ['arte', 'cruas', 'cruas,cruas,cruas,arte,cruas,arte']); g.escolherFotosDoLugar('olx', 'cruas'); igual(g.kitDoCanal('101', 'olx').modo, 'cruas'); });
caso('Mercado Livre não aceita a arte nem forçando', () => { const g = comKit(); falha(() => g.escolherFotosDoLugar('mercadolivre', 'arte'), 'só aceita fotos sem texto, logo ou moldura'); g.props.FOTOS_LUGARES = '{"mercadolivre":"arte"}'; const k = g.kitDoCanal('101', 'mercadolivre'); igual([k.modo, k.soCruas, k.arte, k.fotos.some(f => /\/4\.jpg/.test(f))], ['cruas', true, '', false]); });
caso('site com a arte na frente manda a arte como primeira foto', () => { const g = comKit(); g.escolherFotosDoLugar('site', 'arte'); g.criarNoSite({ id: '101', preco: 53900 }); igual(Object.values(g.sh.produtos)[0].input.files.map(f => f.originalSource.split('/').pop()), ['4.jpg', '1.jpg', '2.jpg', '3.jpg']); });
caso('site com a arte escolhida, mas sem arte guardada, sai com as cruas', () => { const g = comKit({ kit: { arte: '' } }); g.escolherFotosDoLugar('site', 'arte'); g.criarNoSite({ id: '101', preco: 53900 }); igual(Object.values(g.sh.produtos)[0].input.files.length, 3); });
for (const [c, m, t] of [['olx', 'tudo', 'Selecione com arte ou sem arte'], ['orkut', 'cruas', ''], ['constructor', 'cruas', '']]) caso('recusa ' + c + '/' + m, () => falha(() => comKit().escolherFotosDoLugar(c, m), t));
caso('sem acesso não muda', () => falha(() => { const g = carregar({ acesso: false }); g.escolherFotosDoLugar('olx', 'arte'); }, 'não tem acesso'));
caso('anotação estragada volta ao padrão', () => { const g = comKit({ props: { FOTOS_LUGARES: '{oi' } }); igual(g.kitDoCanal('101', 'whatsapp').modo, 'arte'); });

parte('P', 'OLX, Semexe, Marketplace e WhatsApp');
caso('marcar grava preço, taxa, valor e quem foi', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'semexe', noAr: true, preco: 63500, link: 'https://www.semexe.com/x' }); const a = g.anuncio('semexe'); igual([a['Situação'], a['Preço'], a['Taxa (%)'], a['Valor base'], a.Quem, a.Link], ['No ar', '63500.00', '15.00', '53900.00', 'cairo@loja.com', 'https://www.semexe.com/x']); });
caso('marcar de novo não cria outra linha', () => { const g = comKit(); for (let i = 0; i < 3; i++) g.marcarAnuncio({ id: '101', canal: 'olx', noAr: true, preco: 53900 }); igual(g.abas['Anúncios'].length, 2); });
caso('preço da tela diferente do certo é recusado', () => { const g = comKit(); falha(() => g.marcarAnuncio({ id: '101', canal: 'semexe', noAr: true, preco: 59300 }), 'O preço atual é R$ 63.500'); });
caso('preço ausente é recusado', () => falha(() => comKit().marcarAnuncio({ id: '101', canal: 'olx', noAr: true }), 'O preço atual é'));
for (const l of ['javascript:alert(1)', 'http://olx.com.br/x', 'https://a b', 'https://x"onclick=']) caso('link ' + l + ' é recusado', () => falha(() => comKit().marcarAnuncio({ id: '101', canal: 'olx', noAr: true, preco: 53900, link: l }), 'link'));
caso('link estranho escrito na planilha não chega à tela', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'olx', noAr: true, preco: 53900 }); g.abas['Anúncios'][1][8] = 'javascript:alert(1)'; igual(g.tela('olx').link, ''); });
caso('tirar marca fora do ar e guarda o histórico', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'olx', noAr: true, preco: 53900 }); g.marcarAnuncio({ id: '101', canal: 'olx', noAr: false }); igual([g.anuncio('olx')['Situação'], g.anuncio('olx')['Preço']], ['Fora do ar', '53900.00']); });
caso('tirar o que nunca foi marcado é recusado', () => falha(() => comKit().marcarAnuncio({ id: '101', canal: 'olx', noAr: false }), 'Este anúncio não estava registrado'));
caso('planilha subiu o preço: a tela avisa que a loja receberia menos', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'semexe', noAr: true, preco: 63500 }); g.mudar('Valor (R$)', 59900); const t = g.tela('semexe'); igual([t.problema, t.anunciado, t.preco], ['baixo', 63500, 70500]); });
caso('planilha baixou o preço: a tela avisa que mudou', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'semexe', noAr: true, preco: 63500 }); g.mudar('Valor (R$)', 49900); igual(g.tela('semexe').problema, 'mudou'); });
caso('taxa subiu depois de anunciar: avisa', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'semexe', noAr: true, preco: 63500 }); g.salvarTaxa({ canal: 'semexe', taxa: '19' }); igual(g.tela('semexe').problema, 'baixo'); });
caso('preço certo não acusa problema', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'semexe', noAr: true, preco: 63500 }); igual(g.tela('semexe').problema, ''); });
caso('acertar o preço de um anúncio manual exige o preço certo', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'semexe', noAr: true, preco: 63500 }); g.mudar('Valor (R$)', 59900); falha(() => g.acertarPreco({ id: '101', canal: 'semexe', preco: 63500 }), 'R$ 70.500'); g.acertarPreco({ id: '101', canal: 'semexe', preco: 70500 }); igual([g.anuncio('semexe')['Preço'], g.tela('semexe').problema], ['70500.00', '']); });
caso('preço rabiscado na aba Anúncios vira aviso', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'olx', noAr: true, preco: 53900 }); g.abas['Anúncios'][1][3] = 'uns 50 mil'; igual(g.tela('olx').problema, 'ilegivel'); });
caso('bike vendida: os anúncios à mão pedem para ser tirados', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'olx', noAr: true, preco: 53900 }); g.mudar('Status', 'Vendido'); const t = g.tela('olx'); igual([t.tirar, t.preco], [true, undefined]); });
caso('bike vendida sem anúncio some da lista', () => { const g = comKit(); g.mudar('Status', 'Vendido'); igual(g.listarAnuncios().kits.length, 0); });
caso('bike vendida não pode ser anunciada de novo', () => { const g = comKit(); g.mudar('Status', 'Vendido'); for (const f of [() => g.marcarAnuncio({ id: '101', canal: 'olx', noAr: true, preco: 53900 }), () => g.kitDoCanal('101', 'olx'), () => g.criarNoSite({ id: '101', preco: 53900 }), () => g.cotarMercadoLivre('101')]) falha(f, 'não está mais em estoque'); });
caso('bike vendida ainda deixa marcar que saiu do ar', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'olx', noAr: true, preco: 53900 }); g.mudar('Status', 'Vendido'); g.marcarAnuncio({ id: '101', canal: 'olx', noAr: false }); igual(g.listarAnuncios().kits.length, 0); });
caso('sem fotos e descrição guardadas não há anúncio', () => falha(() => carregar().kitDoCanal('101', 'olx'), 'Esta bike não tem fotos e descrição salvas. Crie um novo anúncio'));
caso('bike de R$ 890 na Semexe sai por R$ 1.050', () => { const g = carregar(); g.salvarKit({ ...KIT, id: '103', preco: 890, descricao: 'Bike' }); igual(g.tela('semexe', '103').preco, 1050); });

// ==================================================================== Q. o site
parte('Q', 'Site da loja, na Shopify');
caso('cria como rascunho, com preço da planilha e estoque de uma', () => { const g = noSite(), p = Object.values(g.sh.produtos)[0], v = p.input.variants[0]; igual([p.status, v.price, v.inventoryPolicy, v.inventoryQuantities[0].quantity, v.inventoryItem.tracked, v.sku], ['DRAFT', '53900.00', 'DENY', 1, true, 'CAIRO-101']); });
caso('nada aparece para o cliente antes de alguém pôr no ar', () => { const g = noSite(); igual([g.anuncio('site')['Situação'], g.sh.publicados.length], ['Rascunho', 0]); });
caso('vai com marca, fotos, título e endereço certos', () => { const i = Object.values(noSite().sh.produtos)[0].input; igual([i.vendor, i.files.length, i.title, i.handle], ['Cannondale', 3, 'Bicicleta Cannondale Systemsix Hi-Mod Tam 58 2021', 'bicicleta-cannondale-systemsix-hi-mod-cairo-101']); });
caso('a descrição vira HTML seguro', () => { const g = comKit({ kit: { descricao: 'Quadro <b>novo</b> & leve\n\n<script>x</script>' } }); g.criarNoSite({ id: '101', preco: 53900 }); igual(Object.values(g.sh.produtos)[0].input.descriptionHtml, '<p>Quadro &lt;b&gt;novo&lt;/b&gt; &amp; leve</p>\n<p>&lt;script&gt;x&lt;/script&gt;</p>'); });
caso('o token é pedido uma vez e guardado', () => { const g = noSite(); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); igual([g.sh.tokens, g.sh.pedidoToken.grant_type, /2026-10/.test(g.sh.versao)], [1, 'client_credentials', true]); });
caso('token vencido é renovado sozinho', () => { const g = comKit(); g.cache.token_shopify = 'velho'; g.sh.forcar = () => g.sh.usou === 'velho' ? [401, {}] : null; g.criarNoSite({ id: '101', preco: 53900 }); igual([g.sh.tokens, g.anuncio('site')['Situação']], [1, 'Rascunho']); });
caso('Shopify ocupada: espera e tenta uma vez', () => { const g = comKit(); let v = 0; g.sh.forcar = () => v++ ? null : { errors: [{ message: 'Throttled', extensions: { code: 'THROTTLED' } }] }; g.criarNoSite({ id: '101', preco: 53900 }); igual(Object.keys(g.sh.produtos).length, 1); });
caso('resposta perdida: a segunda tentativa não cria outro produto', () => { const g = comKit(); g.sh.perder = true; falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'Address'); igual(g.anuncio('site')['Situação'], 'Criando'); g.relogio += 8 * 60000; g.criarNoSite({ id: '101', preco: 53900 }); igual([Object.keys(g.sh.produtos).length, g.anuncio('site')['Situação']], [1, 'Rascunho']); });
caso('resposta perdida e ninguém tentou de novo: o rascunho é achado; se não nasceu, diz que não', () => {
  let g = comKit(); g.sh.perder = true; falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'Address'); g.passar(10); const a = g.anuncio('site');
  igual([a['Situação'], a['ID no canal'], /products\/bicicleta-cannondale/.test(a.Link)], ['Rascunho', 'gid://P/1', true]); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); igual([Object.keys(g.sh.produtos).length, g.sh.produtos['gid://P/1'].status], [1, 'ACTIVE']);
  g = comKit(); g.sh.forcar = q => { if (/productSet/.test(q)) throw new Error('Timeout'); return null; }; falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'Timeout'); g.sh.forcar = null; g.passar(10); igual([g.anuncio('site')['Situação'], /não foi criado/.test(g.anuncio('site').Aviso)], ['Falhou', true]);
});
caso('dois toques seguidos: o segundo espera', () => { const g = comKit(); g.sh.perder = true; try { g.criarNoSite({ id: '101', preco: 53900 }); } catch (e) {} falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'está sendo criado'); });
caso('já criado não cria de novo', () => falha(() => noSite().criarNoSite({ id: '101', preco: 53900 }), 'já tem anúncio'));
caso('recusa da Shopify aparece com o motivo e libera nova tentativa', () => { const g = comKit(); g.sh.forcar = q => /productSet/.test(q) && { data: { productSet: { product: null, userErrors: [{ message: 'Price inválido' }] } } }; falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'Price inválido'); igual(g.anuncio('site')['Situação'], 'Falhou'); g.sh.forcar = null; g.criarNoSite({ id: '101', preco: 53900 }); igual(g.anuncio('site')['Situação'], 'Rascunho'); });
caso('permissão que falta é dita com todas as letras', () => { const g = comKit(); g.sh.forcar = () => ({ errors: [{ message: 'Access denied for locations field' }] }); falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'Falta uma permissão'); });
caso('chave errada é explicada', () => { const g = comKit(); g.sh.negaToken = '{"error":"invalid_client"}'; falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'Confira o endereço da loja, o Client ID'); });
caso('app em outra organização é explicado', () => { const g = comKit(); g.sh.negaToken = '{"error":"shop_not_permitted"}'; falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'mesma organização'); });
caso('Shopify gravou outro preço: não segue adiante', () => { const g = comKit(); g.sh.outroPreco = '5390.00'; falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'gravou outro preço'); igual(g.anuncio('site')['Situação'], 'Falhou'); });
caso('preço da tela velho é recusado antes de falar com a Shopify', () => { const g = comKit(), n = g.pedidos.length; g.mudar('Valor (R$)', 49900); falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'R$ 49.900'); igual(g.pedidos.length, n); });
caso('bike que já está no site é reconhecida, e não duplicada', () => { const g = comKit(); g.noSite = [{ title: 'Cannondale Systemsix Hi-Mod', price: '53900.00', available: true, handle: 'systemsix' }]; igual([g.criarNoSite({ id: '101', preco: 53900 }).jaTem, Object.keys(g.sh.produtos).length], ['https://cairospecialbikes.com.br/products/systemsix', 0]); });
// ---- site primeiro: a página abre, e só então o endereço entra na descrição
const TXT = 'Bicicleta Cannondale Systemsix Hi-Mod\n\nR$ 53900\n\nLink para parcelamento direto no site da loja:\n[[LINK]]\n\nA Cairo Special Bikes é uma empresa', LOJA = 'https://cairospecialbikes.com.br/products/';
const noAr = o => { const g = noSite(o); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); return g; }, HANDLE = 'bicicleta-cannondale-systemsix-hi-mod-cairo-101';
caso('site primeiro: devolve o link público e guarda a descrição com ele', () => { const g = noAr(), r = g.conferirNoSite('101', TXT); igual([r.link, r.legenda, g.linha('Kits', 0)['Descrição'], g.anuncio('site').Aviso], [LOJA + HANDLE, TXT.replace('[[LINK]]', LOJA + HANDLE), r.legenda, '']); });
caso('o resto do kit fica como estava, e chamar de novo dá o mesmo', () => { const g = noAr(), k = g.linha('Kits', 0); g.conferirNoSite('101', TXT); const d = g.conferirNoSite('101', TXT), n = g.linha('Kits', 0); for (const c of ['Pasta', 'Nome', 'Tamanho', 'Ano', 'Fotos', 'Arte']) igual(n[c], k[c]); igual([d.link, g.abas.Kits.length], [LOJA + HANDLE, 2]); });
caso('descrição sem lugar para o link fica como a pessoa escreveu', () => igual(noAr().conferirNoSite('101', 'Bike\nR$ 53.900').legenda, 'Bike\nR$ 53.900'));
caso('o endereço não aparece na descrição do próprio site', () => { const g = noAr(); g.conferirNoSite('101', TXT); g.trocarNoSite('101'); igual(/products|parcelamento/.test(Object.values(g.sh.produtos)[0].texto), false); });
caso('página que demora uns segundos: espera abrir', () => { const g = noAr(); g.demora = 3; igual(g.conferirNoSite('101', TXT).link, LOJA + HANDLE); });
caso('página que não abre: erro, e a descrição não muda', () => { const g = noAr(); g.demora = 9; falha(() => g.conferirNoSite('101', TXT), 'ainda não abriu'); igual(g.linha('Kits', 0)['Descrição'].includes('parcelamento'), false); });
caso('loja fechada com senha não conta como página aberta', () => { const g = noAr(); g.pagina = () => [200, '<html>senha</html>']; falha(() => g.conferirNoSite('101', TXT), 'ainda não abriu'); });
caso('site que recusa a consulta: vale o que a Shopify diz', () => { for (const n of [429, 403, 430, 503]) { const g = noAr(); g.pagina = () => [n, 'x']; igual(g.conferirNoSite('101', TXT).link, LOJA + HANDLE); } });
caso('site que recusa a consulta, em anúncio feito à mão: não dá para saber', () => { const g = comKit(); g.noSite = [{ title: 'Cannondale Systemsix Hi-Mod', price: '53900.00', available: true, handle: 'systemsix' }]; g.adotarDoSite('101', LOJA + 'systemsix'); igual(g.conferirNoSite('101', TXT).link, LOJA + 'systemsix'); g.pagina = () => [429, 'x']; falha(() => g.conferirNoSite('101', TXT), 'não respondeu'); });
caso('fora da Loja virtual o link não existe: diz onde marcar', () => { const g = noAr(); g.sh.semCanal = true; falha(() => g.conferirNoSite('101', TXT), 'marque Loja virtual'); });
caso('rascunho não serve', () => falha(() => noSite().conferirNoSite('101', TXT), 'não está publicada'));
caso('sem anúncio no site não serve', () => falha(() => comKit().conferirNoSite('101', TXT), 'não está publicada'));
caso('produto apagado na Shopify é explicado', () => { const g = noAr(); g.sh.produtos = {}; falha(() => g.conferirNoSite('101', TXT), 'excluído na Shopify'); });
caso('preço diferente na página: não vai para a descrição', () => { const g = noAr(); Object.values(g.sh.produtos)[0].price = '5390.00'; falha(() => g.conferirNoSite('101', TXT), 'R$ 5.390, e o preço certo é R$ 53.900'); });
caso('sem estoque na página: avisa', () => { const g = noAr(); Object.values(g.sh.produtos)[0].totalInventory = 0; falha(() => g.conferirNoSite('101', TXT), 'sem estoque'); });
caso('preço da descrição diferente da planilha: recusa', () => falha(() => noAr().conferirNoSite('101', TXT.replace('53900', '49900')), 'A descrição informa'));
caso('descrição que passa do limite com o link: recusa', () => falha(() => noAr().conferirNoSite('101', TXT + 'a'.repeat(2060)), 'longa demais'));
caso('anúncio marcado à mão sem link: diz como informar', () => { const g = comKit(); g.marcarAnuncio({ id: '101', canal: 'site', noAr: true, preco: 53900, link: '' }); falha(() => g.conferirNoSite('101', TXT), 'sem o link'); });
caso('bike vendida não passa', () => { const g = noAr(); g.mudar('Status', 'Vendido'); falha(() => g.conferirNoSite('101', TXT), 'não está mais em estoque'); });
caso('o link que está na descrição é reconhecido, mesmo com outro nome no site', () => { const g = comKit({ kit: { descricao: 'Bike\nR$ 53.900\nhttps://www.cairospecialbikes.com.br/collections/road/products/outro-nome?variant=1' } }); g.noSite = [{ title: 'Outro nome', price: '53900.00', available: true, handle: 'outro-nome' }]; igual(g.criarNoSite({ id: '101', preco: 53900 }).jaTem, LOJA + 'outro-nome'); g.adotarDoSite('101', LOJA + 'outro-nome'); igual(g.conferirNoSite('101', TXT).link, LOJA + 'outro-nome'); });
caso('link antigo na descrição, de página com outro preço, não vale', () => { const g = comKit({ kit: { descricao: 'Bike\nR$ 53.900\nhttps://cairospecialbikes.com.br/products/velha' } }); g.noSite = [{ title: 'Velha', price: '100.00', available: true, handle: 'velha' }]; igual(g.criarNoSite({ id: '101', preco: 53900 }).jaTem, undefined); });
caso('página que já é de outra bike igual não serve para esta', () => { const g = comKit(); g.noSite = [{ title: 'Cannondale Systemsix Hi-Mod', price: '53900.00', available: true, handle: 'systemsix' }]; g.adotarDoSite('101', LOJA + 'systemsix'); g.abas['Anúncios'][1][0] = '103'; igual(g.criarNoSite({ id: '101', preco: 53900 }).jaTem, undefined); });
caso('dá para adotar o produto que já existe', () => { const g = comKit(), l = 'https://cairospecialbikes.com.br/products/systemsix'; g.noSite = [{ title: 'Cannondale Systemsix Hi-Mod', price: '53900.00', available: true, handle: 'systemsix' }]; g.adotarDoSite('101', l); igual([g.anuncio('site')['Situação'], g.tela('site').cuidado, g.tela('site').link], ['No ar', false, l]); falha(() => g.adotarDoSite('101', l + '2'), 'Este link é de outra bike'); falha(() => g.adotarDoSite('101', 'https://outro.com/products/x'), 'Este link é de outra bike'); });
caso('pôr no ar ativa, publica na loja virtual e confere o preço', () => { const g = noSite(); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); const p = Object.values(g.sh.produtos)[0]; igual([p.status, p.price, g.sh.publicados.length, g.anuncio('site')['Situação'], g.anuncio('site').Aviso], ['ACTIVE', '53900.00', 1, 'No ar', '']); });
caso('sem permissão para o canal de venda, ativa e avisa', () => { const g = noSite(); g.sh.forcar = q => /publications/.test(q) && { errors: [{ message: 'Access denied' }] }; g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); igual([g.anuncio('site')['Situação'], /Loja virtual/.test(g.anuncio('site').Aviso)], ['No ar', true]); });
caso('preço mudou entre o rascunho e o ar: sobe com o novo', () => { const g = noSite(); g.mudar('Valor (R$)', 49900); falha(() => g.porNoAr({ id: '101', canal: 'site', preco: 53900 }), 'R$ 49.900'); g.porNoAr({ id: '101', canal: 'site', preco: 49900 }); igual(Object.values(g.sh.produtos)[0].price, '49900.00'); });
caso('acertar o preço muda no site e na aba', () => { const g = noSite(); g.mudar('Valor (R$)', 49900); g.acertarPreco({ id: '101', canal: 'site', preco: 49900 }); igual([Object.values(g.sh.produtos)[0].price, g.anuncio('site')['Preço']], ['49900.00', '49900.00']); });
caso('fechou a bike: o produto volta a rascunho', () => { const g = noSite(); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); g.mudar('Status', 'Vendido'); g.passar(5); igual([Object.values(g.sh.produtos)[0].status, g.anuncio('site')['Situação']], ['DRAFT', 'Fora do ar']); });
caso('vendeu no site: o app avisa', () => { const g = noSite(); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); Object.values(g.sh.produtos)[0].totalInventory = 0; g.passar(61); igual(/^VENDEU no site/.test(g.tela('site').aviso), true); });
caso('alguém mudou o preço direto na Shopify: o app avisa', () => { const g = noSite(); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); Object.values(g.sh.produtos)[0].price = '5390.00'; g.passar(61); igual(/no site está R\$ 5\.390/.test(g.tela('site').aviso), true); });
caso('aviso some quando o problema some', () => { const g = noSite(); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); const p = Object.values(g.sh.produtos)[0]; p.price = '1.00'; g.passar(61); p.price = '53900.00'; g.passar(61); igual(g.tela('site').aviso, ''); });
caso('ativado à mão na Shopify: a situação acompanha', () => { const g = noSite(); Object.values(g.sh.produtos)[0].status = 'ACTIVE'; g.passar(61); igual(g.anuncio('site')['Situação'], 'No ar'); });
caso('loja sem local de estoque é avisada antes de criar', () => { const g = comKit(); g.sh.semLocal = true; falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'local de estoque'); igual(g.anuncio('site'), undefined); });
for (const [l, ok] of [['cairo', 1], ['https://cairo.myshopify.com/', 1], ['Cairo.myshopify.com', 1], ['cairo.com.br', 0], ['cairo/../x', 0]]) caso('endereço da loja ' + l + (ok ? ' serve' : ' é recusado'), () => { const g = comKit({ props: { SHOPIFY_LOJA: l } }); if (ok) { g.criarNoSite({ id: '101', preco: 53900 }); igual(g.pedidos.some(p => p.includes('https://cairo.myshopify.com/admin/api/')), true); } else falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'O endereço da loja precisa ser'); });

// ==================================================================== R. Mercado Livre
parte('R', 'Mercado Livre');
caso('a cotação usa a tarifa de verdade de cada tipo', () => igual(comKit().cotarMercadoLivre('101').tipos.map(t => [t.nome, t.taxa, t.preco, t.recebe >= 53900]), [['Premium', 19, 66600, true], ['Clássico', 14, 62700, true]]));
caso('publica com o preço combinado, uma unidade, usada', () => { const i = Object.values(noMl().ml.itens)[0].enviado; igual([i.price, i.available_quantity, i.condition, i.currency_id, i.listing_type_id, i.buying_mode, i.site_id], [66600, 1, 'used', 'BRL', 'gold_pro', 'buy_it_now', 'MLB']); });
caso('grava a taxa que o Mercado Livre informou, e não a da aba', () => { const a = noMl().anuncio('mercadolivre'); igual([a['Preço'], a['Taxa (%)'], a['Situação'], a['ID no canal']], ['66600.00', '19.00', 'No ar', 'MLB101']); });
caso('valida antes de publicar', () => { const c = noMl().ml.chamadas; if (c.indexOf('post /items/validate') < 0 || c.indexOf('post /items/validate') > c.indexOf('post /items')) throw new Error('fora de ordem'); });
caso('recusa na validação: nada é publicado e o motivo aparece', () => { const g = comKit(); g.ml.recusa = { message: 'Validation error', cause: [{ type: 'warning', message: 'só aviso' }, { type: 'error', message: 'Falta o GTIN' }] }; falha(() => ML(g), 'Falta o GTIN'); igual([Object.keys(g.ml.itens).length, g.anuncio('mercadolivre')['Situação']], [0, 'Falhou']); });
caso('o texto vai sem preço, contato nem emoji', () => { const t = Object.values(noMl().ml.itens)[0].descricao; if (/R\$|53\.900|http|98765|@|🚴/.test(t) || !/Dura-Ace/.test(t)) throw new Error(t); });
caso('fotos sem a arte e título em até 60 letras', () => { const i = Object.values(noMl().ml.itens)[0].enviado; igual([i.pictures.length, i.title.length <= 60, i.pictures.some(p => /4\.jpg/.test(p.source))], [3, true, false]); });
caso('conta no modelo novo manda family_name no lugar de title', () => { const g = comKit(); g.ml.tags = ['user_product_seller']; ML(g); const i = Object.values(g.ml.itens)[0].enviado; igual([!!i.family_name, i.title], [true, undefined]); });
caso('marca, modelo e código da bike vão preenchidos', () => { const a = Object.fromEntries(Object.values(noMl().ml.itens)[0].enviado.attributes.map(x => [x.id, x.value_name])); igual(a, { BRAND: 'Cannondale', MODEL: 'Systemsix Hi-Mod', SELLER_SKU: 'CAIRO-101' }); });
caso('o que a categoria exige e o app não sabe, a pessoa responde', () => { const g = comKit(); g.ml.atributos.push({ id: 'RIM', name: 'Aro', tags: { required: true }, values: [{ name: '700C' }, { name: '29"' }] }); igual(g.cotarMercadoLivre('101').pedidos, [{ id: 'RIM', nome: 'Aro', valores: ['700C', '29"'] }]); falha(() => ML(g), 'pede: Aro'); falha(() => ML(g, 'gold_pro', { atributos: { RIM: '26' } }), 'pede: Aro'); ML(g, 'gold_pro', { atributos: { RIM: '700C' } }); igual(Object.keys(g.ml.itens).length, 1); });
caso('preço da tela diferente do certo: nada é publicado', () => { const g = comKit(); falha(() => ML(g, 'gold_pro', { preco: 62700 }), 'R$ 66.600'); igual(Object.keys(g.ml.itens).length, 0); });
caso('tarifa mudou entre ver e confirmar: nada é publicado', () => { const g = comKit(), p = g.cotarMercadoLivre('101').tipos[0].preco; g.ml.tarifa = () => ({ pct: 21, fixo: 0 }); falha(() => g.publicarNoMercadoLivre({ id: '101', tipo: 'gold_pro', preco: p }), 'O preço atual é'); igual(Object.keys(g.ml.itens).length, 0); });
caso('tipo de anúncio inventado é recusado', () => falha(() => comKit().publicarNoMercadoLivre({ id: '101', tipo: 'free', preco: 53900 }), 'Clássico ou Premium'));
for (const [nome, t] of [['só o total, sem detalhe', p => ({ total: Math.round(p * 17) / 100, semDetalhe: true })], ['detalhe que não explica o total', p => ({ pct: 12, fixo: 0, total: Math.round(p * 18) / 100 })], ['valor fixo somado', () => ({ pct: 16, fixo: 6.75 })], ['taxa por faixa de preço', p => ({ pct: p > 60000 ? 19 : 14, fixo: 0 })], ['taxa menor acima de 60 mil', p => ({ pct: p > 60000 ? 11 : 17, fixo: 0 })], ['taxa quebrada', () => ({ pct: 16.37, fixo: 0 })]]) caso('tarifa com ' + nome + ': a loja recebe o valor cheio', () => { const g = comKit(); g.ml.tarifa = t; ML(g); const i = Object.values(g.ml.itens)[0], x = t(i.price), cobra = x.total !== undefined ? x.total : i.price * x.pct / 100 + x.fixo; if (i.price - cobra < 53900 - 0.001) throw new Error('recebe ' + (i.price - cobra)); });
for (const [nome, f] of [['não informada', g => { g.ml.semTarifa = true; }], ['zerada', g => { g.ml.tarifa = () => ({ pct: 0, fixo: 0 }); }], ['maior que o preço', g => { g.ml.tarifa = p => ({ pct: 0, fixo: 0, total: p * 2 }); }], ['em outra moeda', g => { g.ml.tarifa = () => ({ pct: 15, fixo: 0, moeda: 'ARS' }); }], ['acima de 40%', g => { g.ml.tarifa = () => ({ pct: 45, fixo: 0 }); }]]) caso('tarifa ' + nome + ': não anuncia', () => { const g = comKit(); f(g); try { g.cotarMercadoLivre('101'); } catch (e) { igual(Object.keys(g.ml.itens).length, 0); return; } throw new Error('aceitou'); });
caso('200 preços sorteados com a tarifa do Mercado Livre: a loja nunca recebe menos', () => { const g = carregar(); g.tokenMl_(); for (let i = 0; i < 200; i++) { const v = 100000 + sorte(9900000), pct = 10 + sorte(1000) / 100; g.ml.tarifa = () => ({ pct, fixo: 0 }); const c = g.contaMl_(v, 'MLB1', 'gold_pro'); if (c.preco - Math.round(c.preco * pct / 100) < v) throw new Error(v + ' a ' + pct); } });
caso('resposta perdida: a segunda tentativa acha o anúncio e não cria outro', () => { const g = comKit(); g.ml.perder = true; falha(() => ML(g), 'Address'); igual([g.anuncio('mercadolivre')['Situação'], Object.keys(g.ml.itens).length], ['Criando', 1]); falha(() => ML(g), 'está sendo criado'); g.relogio += 8 * 60000; ML(g); igual([Object.keys(g.ml.itens).length, g.anuncio('mercadolivre')['Situação']], [1, 'No ar']); });
caso('anúncio achado com preço velho é acertado', () => { const g = comKit(); g.ml.perder = true; try { ML(g); } catch (e) {} g.mudar('Valor (R$)', 49900); g.relogio += 8 * 60000; ML(g); igual([Object.values(g.ml.itens)[0].price, Object.keys(g.ml.itens).length], [61700, 1]); });
caso('dois anúncios da mesma bike por lá: para e avisa', () => { const g = comKit(); for (const i of ['MLB1', 'MLB2']) g.ml.itens[i] = { id: i, sku: 'CAIRO-101', status: 'active', price: 1 }; falha(() => ML(g), 'Já existem 2 anúncios'); });
caso('já publicado não publica de novo', () => falha(() => ML(noMl()), 'já tem anúncio'));
caso('publicou com frete grátis: pausa na hora', () => { const g = comKit(); g.ml.freteGratis = true; falha(() => ML(g), 'frete grátis'); igual([Object.values(g.ml.itens)[0].status, g.anuncio('mercadolivre')['Situação']], ['paused', 'Falhou']); });
caso('publicou com outro preço: pausa na hora', () => { const g = comKit(); g.ml.outroPreco = 6660; falha(() => ML(g), 'outro preço'); igual(Object.values(g.ml.itens)[0].status, 'paused'); });
caso('não conseguiu pausar: manda pausar por lá agora', () => { const g = comKit(); g.ml.freteGratis = true; g.ml.forcar = m => m === 'put' && [500, {}]; falha(() => ML(g), 'Falha ao pausar. Pause manualmente agora'); });
caso('saiu sem a descrição: fica no ar com aviso', () => { const g = comKit(); g.ml.semDescricao = true; ML(g); igual([g.anuncio('mercadolivre')['Situação'], /Publicado sem descrição\. Adicione pelo Mercado Livre/.test(g.anuncio('mercadolivre').Aviso)], ['No ar', true]); });
caso('categoria não reconhecida é avisada', () => { const g = comKit(); g.ml.semCategoria = true; falha(() => g.cotarMercadoLivre('101'), 'categoria'); });
caso('fechou a bike: o anúncio é pausado sozinho', () => { const g = noMl(); g.mudar('Status', 'Vendido'); g.passar(5); igual([Object.values(g.ml.itens)[0].status, g.anuncio('mercadolivre')['Situação']], ['paused', 'Fora do ar']); });
caso('Mercado Livre fora do ar ao fechar: tenta de novo até conseguir', () => { const g = noMl(); g.mudar('Status', 'Vendido'); g.semRede = /mercadolibre/; g.passar(5); igual([g.anuncio('mercadolivre')['Situação'], /Não foi possível tirar do ar/.test(g.anuncio('mercadolivre').Aviso)], ['No ar', true]); g.semRede = null; g.passar(5); igual(Object.values(g.ml.itens)[0].status, 'paused'); });
caso('vendeu por lá e ninguém fechou aqui: avisa', () => { const g = noMl(); Object.values(g.ml.itens)[0].sold_quantity = 1; g.passar(61); igual(/^VENDEU no Mercado Livre/.test(g.tela('mercadolivre').aviso), true); });
caso('tarifa subiu depois de publicado: avisa quanto a loja receberia', () => { const g = noMl(); g.ml.tarifa = () => ({ pct: 22, fixo: 0 }); g.passar(61); const t = g.tela('mercadolivre'); igual([/tarifa do Mercado Livre subiu.*R\$ 51\.948/.test(t.aviso), t.problema, t.preco], [true, 'baixo', 69200]); });
caso('preço mexido por lá: avisa', () => { const g = noMl(); Object.values(g.ml.itens)[0].price = 6660; g.passar(61); igual(/está R\$ 6\.660/.test(g.tela('mercadolivre').aviso), true); });
caso('a vigia não consulta mais de uma vez por hora', () => { const g = noMl(); g.passar(61); const n = g.ml.chamadas.length; for (let i = 0; i < 10; i++) g.passar(5); igual(g.ml.chamadas.length, n); });
caso('planilha mudou: acertar leva o preço novo com a tarifa de agora', () => { const g = noMl(); g.mudar('Valor (R$)', 49900); igual(g.tela('mercadolivre').problema, 'mudou'); g.acertarPreco({ id: '101', canal: 'mercadolivre', preco: 61700 }); igual([Object.values(g.ml.itens)[0].price, g.anuncio('mercadolivre')['Preço'], g.tela('mercadolivre').problema], [61700, '61700.00', '']); });
caso('tarifa mudou na hora de acertar: a tela passa a mostrar o preço certo', () => { const g = noMl(); g.mudar('Valor (R$)', 49900); g.ml.tarifa = () => ({ pct: 22, fixo: 0 }); const p = g.tela('mercadolivre').preco; falha(() => g.acertarPreco({ id: '101', canal: 'mercadolivre', preco: p }), 'O preço atual é R$ 64.000'); igual(g.tela('mercadolivre').preco, 64000); g.acertarPreco({ id: '101', canal: 'mercadolivre', preco: 64000 }); igual(Object.values(g.ml.itens)[0].price, 64000); });
caso('Mercado Livre não aceitou o preço novo: a aba não mente', () => { const g = noMl(); g.mudar('Valor (R$)', 49900); g.ml.travaPreco = true; falha(() => g.acertarPreco({ id: '101', canal: 'mercadolivre', preco: 61700 }), 'O Mercado Livre recusou o novo preço. Confira no Mercado Livre'); igual(g.anuncio('mercadolivre')['Preço'], '66600.00'); });
caso('a venda caiu: volta ao ar com o preço certo', () => { const g = noMl(); g.tirarDoAr('101', 'mercadolivre'); igual(Object.values(g.ml.itens)[0].status, 'paused'); g.porNoAr({ id: '101', canal: 'mercadolivre', preco: 66600 }); igual([Object.values(g.ml.itens)[0].status, g.anuncio('mercadolivre')['Situação']], ['active', 'No ar']); });
caso('anúncio encerrado por lá conta como fora do ar', () => { const g = noMl(); Object.values(g.ml.itens)[0].status = 'closed'; g.tirarDoAr('101', 'mercadolivre'); igual([Object.values(g.ml.itens)[0].status, g.anuncio('mercadolivre')['Situação']], ['closed', 'Fora do ar']); });
caso('anúncio cuidado pelo app não pode ser marcado à mão', () => falha(() => noMl().marcarAnuncio({ id: '101', canal: 'mercadolivre', noAr: false }), 'Este anúncio é gerenciado pelo app. Use os botões do canal'));

// ==================================================================== T. o post do Instagram
parte('T', 'O post do Instagram passa pela mesma conferência de preço');
const POSTE = { id: '101', nome: 'Cannondale Systemsix', legenda: DESCRICAO, preco: 53900, quando: '2026-12-24T19:30', onde: ['instagram'], fotos: [FOTO], chave: 'post-abc-123', antes: [] };
const comIg = o => carregar({ ...o, props: { INSTAGRAM_TOKEN: 'IGt', ...((o || {}).props) } }), naAgenda = g => ((g.abas.Posts || [[]]).length || 1) - 1, subiram = g => Object.keys(g.guardadas).length;
caso('preço certo entra na agenda', () => { const g = comIg(); g.agendarPost(POSTE); igual([naAgenda(g), subiram(g)], [1, 1]); });
caso('preço do post diferente do da planilha: nada sobe e nada entra na agenda', () => { const g = comIg(); falha(() => g.agendarPost({ ...POSTE, preco: 17900 }), 'R$ 17.900 e o da planilha é R$ 53.900'); igual([naAgenda(g), subiram(g)], [0, 0]); });
caso('texto de outra bike, com outro preço: nada sobe e nada entra na agenda', () => { const g = comIg(); falha(() => g.agendarPost({ ...POSTE, legenda: 'Bicicleta Specialized Diverge\n\nR$ 17900' }), 'informa R$ 17.900'); igual([naAgenda(g), subiram(g)], [0, 0]); });
caso('o preço mudou na planilha com o formulário aberto: o servidor recusa', () => { const g = comIg(); g.mudar('Valor (R$)', 49900); falha(() => g.agendarPost(POSTE), 'o da planilha é R$ 49.900'); igual([naAgenda(g), subiram(g)], [0, 0]); });
caso('preço que não é número não passa', () => { for (const p of [null, '', 'abc', NaN, 0, -53900]) { const g = comIg(); falha(() => g.agendarPost({ ...POSTE, preco: p }), 'O preço do post é'); igual(naAgenda(g), 0); } });
caso('trocar o texto de um post da agenda passa pela mesma conferência', () => { const g = comIg(); g.agendarPost(POSTE); falha(() => g.corrigirPost('post-abc-123', { quando: '2026-12-25T10:00', legenda: 'Cannondale por R$ 39.900' }), 'informa R$ 39.900'); const c = g.abas.Posts[0], l = g.abas.Posts[1]; igual([l[c.indexOf('Legenda')] === DESCRICAO, l[c.indexOf('Quando')]], [true, '2026-12-24T19:30']);
  g.corrigirPost('post-abc-123', { quando: '2026-12-25T10:00', legenda: 'Cannondale por R$ 53.900' }); igual(l[c.indexOf('Quando')], '2026-12-25T10:00'); });
caso('curiosidade não passa por preço nenhum', () => { const g = comIg(); g.agendarPost({ ...POSTE, id: '', curiosidade: true, legenda: 'Corrente estica?', preco: undefined, chave: 'curio-abc-123' }); igual(naAgenda(g), 1); });

// ==================================================================== S. chaves e acesso
parte('S', 'Chaves, acesso e ligação das contas');
caso('ligar leva ao Mercado Livre com um código de uso único', () => { const g = carregar(), u = new URL(g.linkMercadoLivre()); igual([u.host, u.searchParams.get('client_id'), u.searchParams.get('redirect_uri'), u.searchParams.get('state')], ['auth.mercadolivre.com.br', '77', CHAVES.ML_RETORNO, 'u-1']); });
caso('voltar com o código certo liga a conta', () => { const g = carregar({ props: { ML_REFRESH: '' } }); g.linkMercadoLivre(); const r = g.doGet({ parameter: { code: 'BOM', state: 'u-1' } }); igual([/Mercado Livre conectado\. Feche esta página e volte ao app/.test(r.h), g.props.ML_REFRESH, g.ml.corpo.redirect_uri], [true, 'R1', CHAVES.ML_RETORNO]); });
caso('link forjado por outra pessoa é recusado', () => { const g = carregar(); g.linkMercadoLivre(); igual([/expirou ou foi revogado\. Gere um novo token no painel da Meta|Este link expirou ou já foi usado\. Volte ao app e conecte novamente/.test(g.doGet({ parameter: { code: 'BOM', state: 'outro' } }).h), g.ml.trocas], [true, 0]); });
caso('o mesmo link não vale duas vezes', () => { const g = carregar(); g.linkMercadoLivre(); g.doGet({ parameter: { code: 'BOM', state: 'u-1' } }); igual(/expirou ou foi revogado\. Gere um novo token no painel da Meta|Este link expirou ou já foi usado\. Volte ao app e conecte novamente/.test(g.doGet({ parameter: { code: 'BOM', state: 'u-1' } }).h), true); });
caso('sem código, o app abre normal', () => { const g = carregar(); igual([g.doGet().h, g.doGet({}).h, g.doGet({ parameter: {} }).h], ['app', 'app', 'app']); });
caso('o token de renovação novo é guardado a cada troca', () => { const g = carregar(); g.tokenMl_(); igual([g.props.ML_REFRESH, g.ml.trocas], ['R1', 1]); g.tokenMl_(); igual(g.ml.trocas, 1); g.relogio += 6 * 3600000; g.tokenMl_(); igual([g.props.ML_REFRESH, g.ml.trocas], ['R2', 2]); });
caso('trinta dias renovando sem perder a conta', () => { const g = carregar(); for (let i = 0; i < 120; i++) { g.relogio += 6 * 3600000; g.tokenMl_(); } igual([g.ml.trocas, g.props.ML_REFRESH === g.ml.refresh], [120, true]); });
caso('token recusado no meio é renovado uma vez só', () => { const g = comKit(); g.tokenMl_(); g.ml.acesso = 'outro'; g.cotarMercadoLivre('101'); igual(g.ml.trocas, 2); });
caso('conta desligada pelo dono: pede para ligar de novo', () => { const g = comKit(); g.ml.refresh = 'mudou'; falha(() => g.cotarMercadoLivre('101'), 'O Mercado Livre foi desconectado. Conecte novamente em Configurações'); igual(g.listarAnuncios().ligados.mercadolivre, false); });
caso('Mercado Livre fora do ar não apaga a ligação', () => { const g = comKit(); g.ml.oauthFora = true; falha(() => g.cotarMercadoLivre('101'), 'O Mercado Livre não respondeu'); igual(g.props.ML_REFRESH, 'R0'); });
caso('sem ligar, a mensagem diz onde ligar', () => falha(() => comKit({ props: { ML_REFRESH: '' } }).cotarMercadoLivre('101'), 'Conecte em Configurações'));
for (const k of ['SHOPIFY_LOJA', 'SHOPIFY_CLIENT_ID', 'SHOPIFY_CLIENT_SECRET']) caso('sem ' + k + ' o erro diz qual falta', () => falha(() => comKit({ props: { [k]: '' } }).criarNoSite({ id: '101', preco: 53900 }), k));
for (const k of ['ML_APP_ID', 'ML_SECRET', 'ML_RETORNO']) caso('sem ' + k + ' o erro diz qual falta', () => falha(() => carregar({ props: { [k]: '' } }).linkMercadoLivre(), k));
for (const f of PUBLICAS.filter(x => !/publicarPosts|testarCanais|registrarSaida|doGet/.test(x))) caso(f + ' é negada a quem não tem acesso à planilha, sem gravar nada', () => { const g = carregar({ acesso: false }), antes = JSON.stringify([g.abas, g.props]); falha(() => g[f]({ id: '101', canal: 'olx', taxa: '10' }, 'olx'), 'não tem acesso'); igual([JSON.stringify([g.abas, g.props]) === antes, g.pedidos.length], [true, 0]); });
caso('nenhuma chave aparece na tela nem no registro de erros', () => { const g = carregar({ props: { SHOPIFY_CLIENT_SECRET: 'SEGREDO1', ML_SECRET: 'SEGREDO2', ML_REFRESH: 'SEGREDO3' } }); g.salvarKit(KIT); try { ML(g); } catch (e) { g.registro.push(e.message); } const t = JSON.stringify([g.listarAnuncios(), g.listarTaxas(), g.registro]); if (/SEGREDO/.test(t)) throw new Error('vazou'); });
caso('a trava nunca é pega duas vezes nem esquecida', () => { const g = noMl(); g.criarNoSite({ id: '101', preco: 53900 }); g.mudar('Status', 'Vendido'); g.passar(5); igual([g.t1, g.t2], [false, false]); });
caso('erro nos anúncios não derruba os posts do Instagram', () => { const g = comKit(); g.abas.Kits[0][0] = 'x'; g.passar(5); igual(g.registro.some(r => /^Anúncios:/.test(r)), true); });
caso('a conferência do editor passa com tudo ligado', () => { const g = carregar(); igual([g.testarCanais(), g.registro.filter(r => /^ERRO/.test(r)).length], [true, 0]); });
caso('a conferência diz o que falta', () => { const g = carregar({ taxas: null, props: { ML_REFRESH: '', SHOPIFY_LOJA: '' } }); igual([g.testarCanais(), g.registro.filter(r => /^ERRO/.test(r)).length], [false, 4]); });
caso('a conferência não publica nem muda nada', () => { const g = comKit(); g.testarCanais(); igual([Object.keys(g.ml.itens).length, Object.keys(g.sh.produtos).length, g.pedidos.some(p => /^put/.test(p))], [0, 0, false]); });

// ==================================================================== U. o que a loja responde quando nada vai bem
// Trechos que nenhum teste percorria: a medição de cobertura mostrou, e cada um virou um caso.
parte('U', 'Resposta ruim da Shopify ou do Mercado Livre');
const prod = g => Object.values(g.sh.produtos)[0], item = g => Object.values(g.ml.itens)[0], refazer = (g, o) => g.salvarKit({ ...KIT, chave: 'kit-novo-456', ...o });
const naoNoAr = g => { if (/No ar/.test(g.anuncio('site')['Situação'])) throw new Error('ficou marcado no ar'); };
caso('Shopify responde outro status: não marca no ar', () => { const g = noSite(); g.sh.forcar = q => /productUpdate\(/.test(q) ? { data: { productUpdate: { product: { id: 'x', status: 'DRAFT' }, userErrors: [] } } } : null; falha(() => g.porNoAr({ id: '101', canal: 'site', preco: 53900 }), 'não atualizou o status'); igual(prod(g).status, 'DRAFT'); });
caso('Shopify grava outro preço ao publicar: não vai ao ar', () => { const g = noSite(); g.sh.forcar = q => /productVariantsBulkUpdate/.test(q) ? { data: { productVariantsBulkUpdate: { productVariants: [{ id: 'V', price: '5390.00' }], userErrors: [] } } } : null; falha(() => g.porNoAr({ id: '101', canal: 'site', preco: 53900 }), 'gravou outro preço'); igual(prod(g).status, 'DRAFT'); naoNoAr(g); });
caso('produto com mais de uma opção na Shopify: o preço não é adivinhado', () => { const g = noSite(); g.sh.forcar = q => /query um/.test(q) ? { data: { product: { variants: { nodes: [{ id: 'a' }, { id: 'b' }] } } } } : null; falha(() => g.porNoAr({ id: '101', canal: 'site', preco: 53900 }), 'Corrija o preço na Shopify'); igual(prod(g).status, 'DRAFT'); naoNoAr(g); });
caso('produto apagado na Shopify: publicar explica e dá para criar de novo', () => { const g = noSite(); g.sh.produtos = {}; falha(() => g.porNoAr({ id: '101', canal: 'site', preco: 53900 }), 'xclu'); naoNoAr(g); g.criarNoSite({ id: '101', preco: 53900 }); igual(Object.keys(g.sh.produtos).length, 1); });
caso('produto apagado na Shopify com o anúncio no ar: a conferência avisa, e acertar o preço não finge que deu certo', () => { const g = noSite(); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); g.sh.produtos = {}; g.passar(61); if (!/excluído na Shopify/.test(g.anuncio('site')['Aviso'])) throw new Error(g.anuncio('site')['Aviso']); g.mudar('Valor (R$)', 49900); falha(() => g.acertarPreco({ id: '101', canal: 'site', preco: 49900 }), 'xclu'); });
caso('rascunho apagado na Shopify: o app esquece o código e deixa criar de novo', () => { const g = noSite(); g.sh.produtos = {}; g.passar(61); igual(g.anuncio('site')['ID no canal'], ''); g.criarNoSite({ id: '101', preco: 53900 }); igual(Object.keys(g.sh.produtos).length, 1); });
caso('vendeu pelo site: a conferência avisa', () => { const g = noSite(); g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); prod(g).totalInventory = 0; g.passar(61); if (!/VENDEU no site/.test(g.anuncio('site')['Aviso'])) throw new Error(g.anuncio('site')['Aviso']); });
caso('Shopify fora do ar: criar falha, e tentar de novo cria um só', () => { const g = comKit(); g.sh.forcar = () => [503, 'x']; falha(() => g.criarNoSite({ id: '101', preco: 53900 }), 'não respondeu'); g.sh.forcar = null; g.criarNoSite({ id: '101', preco: 53900 }); igual(Object.keys(g.sh.produtos).length, 1); });
caso('sem o canal Loja virtual, publica e diz o que marcar', () => { const g = noSite(); g.sh.canais = []; g.porNoAr({ id: '101', canal: 'site', preco: 53900 }); igual([prod(g).status, /Marque Loja virtual/.test(g.anuncio('site')['Aviso'])], ['ACTIVE', true]); });
caso('nada publicado, nada para acertar nem para publicar', () => { const g = comKit(); ['site', 'mercadolivre'].forEach(canal => { falha(() => g.acertarPreco({ id: '101', canal, preco: 53900 }), 'não está no ar'); falha(() => g.porNoAr({ id: '101', canal, preco: 53900 }), 'ainda não foi criado'); }); });
caso('Mercado Livre não aceita o preço ao voltar: fica pausado', () => { const g = noMl(); g.tirarDoAr('101', 'mercadolivre'); item(g).price = 1; g.ml.travaPreco = true; falha(() => g.porNoAr({ id: '101', canal: 'mercadolivre', preco: 66600 }), 'continua pausado'); igual([item(g).status, g.anuncio('mercadolivre')['Situação']], ['paused', 'Fora do ar']); });
caso('Mercado Livre não pausa: o app não diz que saiu do ar', () => { const g = noMl(); g.ml.forcar = (m, c) => m === 'put' ? { ...item(g), status: 'active' } : null; try { g.tirarDoAr('101', 'mercadolivre'); } catch (e) { if (!/pausou/.test(e.message)) throw e; } if (g.anuncio('mercadolivre')['Situação'] === 'Fora do ar') throw new Error('disse que saiu'); });
caso('vendida a bike e o Mercado Livre não pausa: tenta de novo até conseguir', () => { const g = noMl(); g.ml.forcar = (m, c) => m === 'put' ? [503, {}] : null; g.mudar('Status', 'Vendido'); g.passar(5); igual(item(g).status, 'active'); if (g.anuncio('mercadolivre')['Situação'] === 'Fora do ar') throw new Error('desistiu'); g.ml.forcar = null; g.passar(5); igual([item(g).status, g.anuncio('mercadolivre')['Situação']], ['paused', 'Fora do ar']); });
caso('anúncio encerrado lá: publicar de novo explica', () => { const g = noMl(); g.tirarDoAr('101', 'mercadolivre'); item(g).status = 'closed'; falha(() => g.porNoAr({ id: '101', canal: 'mercadolivre', preco: 66600 }), 'ncerrado'); });
caso('anúncio apagado lá: a conferência avisa em vez de falhar calada', () => { const g = noMl(); g.ml.itens = {}; g.passar(61); if (!/encerrado no Mercado Livre/.test(g.anuncio('mercadolivre')['Aviso'])) throw new Error(g.anuncio('mercadolivre')['Aviso']); });
caso('Mercado Livre não devolve o código: não fica marcado no ar, e tentar de novo não duplica', () => { const g = comKit(); g.ml.forcar = (m, c) => m === 'post' && c === '/items' ? {} : null; falha(() => ML(g), 'código do anúncio'); if (g.anuncio('mercadolivre')['Situação'] === 'No ar') throw new Error('marcou no ar'); g.ml.forcar = null; falha(() => ML(g), 'está sendo criado'); g.passar(10); ML(g); igual(Object.keys(g.ml.itens).length, 1); });
caso('login do Mercado Livre fora do ar: explica e não perde a ligação', () => { const g = noMl(); g.relogio += 7 * 3600000; g.cache = {}; g.ml.oauthFora = true; falha(() => g.cotarMercadoLivre('101'), 'não respondeu (503)'); g.ml.oauthFora = false; igual(g.cotarMercadoLivre('101').tipos.length, 2); });
caso('tarifa que nunca fecha com o preço: recusa em vez de publicar no prejuízo', () => { const g = carregar(); g.tokenMl_(); let n = 0; g.ml.tarifa = () => ({ pct: 10 + 2 * ++n, fixo: 0 }); falha(() => g.contaMl_(5390000, 'MLB1292', 'gold_pro'), 'tarifa'); });

console.log(falhas ? '\n' + falhas + ' de ' + total + ' falharam' : '\n' + total + ' testes passaram');
process.exit(falhas ? 1 : 0);
