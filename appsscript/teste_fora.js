// Testes de "Vendeu, some de todo lugar" (Canais.gs) e dos dias fixos de post (Instagram.gs).
// Shopify, Mercado Livre e o site são de mentira. Bikes, nomes e códigos são inventados. Rodar: node appsscript/teste_fora.js
const fs = require('fs'), path = require('path'), { PLANILHA, PROJETO, formatDate, parseDate } = require('./teste_fuso.js');
const codigo = ['Formulario.gs', 'Agente.gs', 'Instagram.gs', 'Canais.gs', 'Curiosidades.gs', 'Contas.gs', 'Fichas.gs'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const SITE = 'https://cairospecialbikes.com.br', INICIO = Date.UTC(2026, 11, 24, 21, 0), GID = n => 'gid://shopify/Product/' + n;
const P = (id, title, price, o = {}) => ({ id, handle: o.handle || 'p-' + id, title, status: o.status || 'ACTIVE', estoque: o.estoque === undefined ? 1 : o.estoque, variants: [{ price: price + '.00', available: o.available !== false }], images: o.semFoto ? [] : [{ src: 'https://cdn.shopify.com/s/files/' + id + '.jpg' }] });
const I = (id, title, price, status = 'active') => ({ id: 'MLB' + id, title, price, status, permalink: 'https://produto.mercadolivre.com.br/MLB-' + id, secure_thumbnail: 'https://http2.mlstatic.com/' + id + '.jpg' });

function carregar({ shopify = true, meli = true, acesso = true, edita = true, site = [], itens = [] } = {}) {
  const g = { relogio: INICIO, props: { SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_ANON_KEY: 'a', AGENTE_EMAIL: 'e', AGENTE_SENHA: 's' }, cache: {}, log: [], idas: [], site, itens, abas: {
    'Consignações': [['ID_Consignação', 'ID_Bike', 'ID_Componente', 'ID_Cliente', 'Tipo', 'Item / Produto', 'Proprietário', 'Valor (R$)', 'Loja', 'Status', 'Data Entrada', 'Data Saída', 'Observações'],
      [101, 11, '', 1, 'Bicicleta', 'Cannondale SystemSix', 'Beatriz Almeida', 53000, 'Física', 'Vendido', '2026-10-01', '2026-12-24', ''],
      [102, 12, '', 1, 'Bicicleta', 'Trek Madone SL6', 'Beatriz Almeida', 31500, '', 'Em estoque', '2026-10-01', '', ''],
      [103, 13, '', 1, 'Bicicleta', 'Trek Madone', 'Beatriz Almeida', 28000, 'Física', 'Vendido', '2026-10-01', '2026-12-24', ''],
      [104, 14, '', 1, 'Bicicleta', 'Bike do João tam 56 azul', 'Beatriz Almeida', 9000, '', 'Retirado', '2026-10-01', '2026-12-24', ''],
      [105, '', 21, 1, 'Componente/Acessório', 'Rodas Shimano C60', 'Beatriz Almeida', 9800, 'Física', 'Vendido', '2026-10-01', '2026-12-24', '']],
    'Bicicletas': [['ID_Bike', 'Nome/Descrição', 'Marca', 'Modelo', 'Categoria', 'Tamanho', 'Material', 'Ano', 'Status'], [11, 'x', 'Cannondale', 'SystemSix', 'Speed', 58, 'Carbono', 2021, 'Vendido'], [12, 'x', 'Trek', 'Madone SL6', 'Speed', 56, 'Carbono', 2021, 'Em estoque'], [13, 'x', 'Trek', 'Madone', 'Speed', 54, '', 2018, 'Vendido'], [14, 'x', 'Specialized', 'Allez', 'Speed', 56, '', 2018, 'Retirado']],
    'Componentes': [['ID_Componente', 'Nome/Descrição', 'Marca', 'Categoria', 'Status'], [21, 'x', 'Shimano', 'Rodas', 'Vendido']], 'Proprietários': [['ID_Cliente', 'Nome', 'Contato', 'Cidade'], [1, 'Beatriz Almeida', '', '']],
  } };
  if (shopify) Object.assign(g.props, { SHOPIFY_LOJA: 'cairo', SHOPIFY_CLIENT_ID: 'i', SHOPIFY_CLIENT_SECRET: 's' });
  if (meli) Object.assign(g.props, { ML_APP_ID: '7', ML_SECRET: 'z', ML_RETORNO: 'https://script.google.com/x/exec', ML_REFRESH: 'R0' });
  class Relogio extends Date { constructor(...a) { a.length ? super(...a) : super(g.relogio); } static now() { return g.relogio; } }
  const aba = n => { const m = g.abas[n]; return { getLastRow: () => m.length, getMaxRows: () => 1000, getMaxColumns: () => 26, getLastColumn: () => Math.max(...m.map(r => r.length)), appendRow: r => m.push([...r]), setFrozenRows() {}, deleteRow: r => m.splice(r - 1, 1),
    getRange(r, c, nr = 1, nc = 1) { const o = {
      getValue: () => (m[r - 1] || [])[c - 1] ?? '', getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (m[r - 1 + i] || [])[c - 1 + j] ?? '')),
      setValue(v) { while (m.length < r) m.push([]); m[r - 1][c - 1] = v; return o; }, setValues(vs) { vs.forEach((l, i) => l.forEach((v, j) => { while (m.length < r + i) m.push([]); m[r - 1 + i][c - 1 + j] = v; })); return o; }, setNumberFormat: () => o }; return o; } }; };
  const ss = { getName() { if (!acesso) throw new Error('sem permissão'); return 'x'; }, getUrl: () => '', getSpreadsheetTimeZone: () => PLANILHA, setSpreadsheetTimeZone() { if (!edita) throw new Error('só leitura'); }, getSheetByName: n => g.abas[n] ? aba(n) : null, insertSheet: n => { g.abas[n] = []; return aba(n); } };
  const R = (c, d) => ({ getResponseCode: () => c, getContentText: () => typeof d === 'string' ? d : JSON.stringify(d) });
  const rede = (u, op = {}) => {
    const m = op.method || 'get'; g.idas.push(m + ' ' + u);
    if (g.cair && g.cair.test(u)) return R(503, 'fora');
    if (/products\.json/.test(u)) { const p = Number(/page=(\d+)/.exec(u)[1]); return R(200, { products: g.site.filter(x => x.status === 'ACTIVE' || x.cache).slice((p - 1) * 250, p * 250) }); }
    if (/myshopify.*oauth/.test(u)) return R(200, { access_token: 'S', expires_in: 86399 });
    if (/myshopify/.test(u)) {
      const { query: q, variables: v } = JSON.parse(op.payload), acha = id => g.site.find(x => GID(x.id) === id);
      if (/nodes\(ids/.test(q)) return R(200, { data: { nodes: v.ids.map(i => acha(i) ? { id: i, status: acha(i).status } : null) } });
      if (/productByIdentifier/.test(q)) { const p = g.site.find(x => x.handle === v.identifier.handle); return R(200, { data: { productByIdentifier: p ? { id: GID(p.id) } : null } }); }
      if (/productUpdate\(/.test(q)) { const p = acha(v.product.id); if (Object.keys(v.product).sort().join() !== 'id,status') throw new Error('mexeu em mais do que a situação'); p.status = v.product.status; return R(200, { data: { productUpdate: { product: { id: v.product.id, status: p.status }, userErrors: [] } } }); }
      if (/product\(id/.test(q)) { const p = acha(v.id); return R(200, { data: { product: p ? { id: v.id, title: p.title, status: p.status, totalInventory: p.estoque, tracksInventory: true } : null } }); }
      throw new Error('consulta desconhecida: ' + q);
    }
    if (/mercadolibre/.test(u)) {
      const c = u.replace('https://api.mercadolibre.com', '');
      if (/^\/oauth/.test(c)) return R(200, { access_token: 'A', refresh_token: 'R1', expires_in: 21600 });
      if (/\/users\/me/.test(c)) return R(200, { id: 9 });
      if (/items\/search\?status=active/.test(c)) { const s = new URL(u).searchParams, de = Number(s.get('offset')), n = Number(s.get('limit')); return R(200, { results: g.itens.filter(i => i.status === 'active').slice(de, de + n).map(i => i.id) }); }
      if (/^\/items\?ids=/.test(c)) {
        const ids = new URL(u).searchParams.get('ids').split(','); if (ids.length > 20) throw new Error('mais de 20 de uma vez');
        if (g.semLote) return R(404, { message: 'not found' });
        return R(200, ids.map(i => { const x = g.itens.find(y => y.id === i); return g.loteNovo ? { status_code: 200, id: x.id, title: x.title, price: x.price, permalink: x.permalink } : { code: 200, body: x }; }));
      }
      const x = g.itens.find(y => '/items/' + y.id === c);
      if (!x) return R(404, { message: 'not found' });
      if (m === 'put') { const d = JSON.parse(op.payload); if (Object.keys(d).join() !== 'status') throw new Error('mexeu em mais do que a situação'); x.status = d.status; }
      return R(200, x);
    }
    if (/auth\/v1/.test(u)) return R(200, { access_token: 'JWT' });
    throw new Error('ninguém devia chamar ' + u);
  };
  const trava = () => { let n = 0; return { tryLock() { if (n) throw new Error('trava pega duas vezes'); n++; return true; }, releaseLock() { n--; } }; }, doc = trava(), scr = trava();
  const props = { getProperty: k => g.props[k] || null, setProperty: (k, v) => { if (String(v).length > 9000) throw new Error('propriedade grande demais'); g.props[k] = v; }, deleteProperty: k => { delete g.props[k]; } };
  const ctx = {
    Date: Relogio, console: { warn: t => g.log.push(String(t)), log() {} }, Logger: { log() {} }, HtmlService: {}, ScriptApp: { getService: () => ({ getUrl: () => '' }), getProjectTriggers: () => [] },
    SpreadsheetApp: { getActive: () => ss, flush() {} }, LockService: { getDocumentLock: () => doc, getScriptLock: () => scr }, PropertiesService: { getScriptProperties: () => props, getUserProperties: () => props },
    CacheService: { getScriptCache: () => ({ get: k => g.cache[k] || null, put: (k, v) => { g.cache[k] = v; }, remove: k => { delete g.cache[k]; } }) },
    Session: { getScriptTimeZone: () => PROJETO, getActiveUser: () => ({ getEmail: () => 'a@b.com' }), getEffectiveUser: () => ({ getEmail: () => 'a@b.com' }) }, MailApp: { getRemainingDailyQuota: () => 100, sendEmail() {} },
    Utilities: { sleep() {}, base64Decode: x => x, formatDate, parseDate }, UrlFetchApp: { fetch: rede, fetchAll: rs => rs.map(r => rede(r.url, r)) }
  };
  Object.assign(g, new Function(...Object.keys(ctx), codigo + '\nreturn { procurarFora, tirarDeFora, devolverDeFora, tirarDoAr, porNoAr, fichaDaBike, desfazerSaida, falaDe_, abaCanais_, cuidarAnuncios_, salvarHorarios, listarPosts, buscarFotosNoSite };')(...Object.values(ctx)));
  g.status = (id, v) => { g.abas['Consignações'].find(l => l[0] === id)[9] = v; };
  g.anuncio = (id, canal, o) => { const a = g.abaCanais_('Anúncios', true), cab = g.abas['Anúncios'][0], l = cab.map(() => ''); Object.entries({ 'ID_Consignação': String(id), Canal: canal, 'Situação': 'No ar', ...o }).forEach(([k, v]) => { l[cab.indexOf(k)] = v; }); g.abas['Anúncios'].push(l); };
  g.linhaAn = n => { const [c, ...l] = g.abas['Anúncios']; return Object.fromEntries(c.map((k, j) => [k, l[n][j]])); };
  g.kit = id => { g.abaCanais_('Kits', true); g.abas.Kits.push([String(id), 'kit-1', 'x', '', '', '', 1, 'não', '', '2026-12-24 10:00']); };
  return g;
}
let falhas = 0, total = 0;
function caso(nome, fn) { total++; try { fn(); if (process.argv[2] === '-v') console.log('  ✓ ' + nome); } catch (e) { falhas++; console.log('  ✗ ' + nome + ': ' + e.message); } }
function igual(a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('esperado ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); }
function falha(fn, trecho) { try { fn(); } catch (e) { if (!e.message.includes(trecho)) throw new Error('erro errado: ' + e.message); return; } throw new Error('deveria ter recusado'); }
const titulos = r => r.achados.map(x => x.titulo), SEIS = 'Bicicleta Cannondale SystemSix Hi-Mod', SITE6 = [P(1, SEIS, 53900), P(2, 'Bicicleta Trek Madone SL6', 31500), P(3, 'Capacete Specialized', 900)], ML6 = [I(1, 'Bicicleta Cannondale Systemsix Hi-mod Tam 58 Carbono', 62900), I(2, 'Bicicleta Trek Madone Sl6 Tam 56', 36900), I(3, 'Pneu 25', 200)];
const cheio = o => carregar({ ...JSON.parse(JSON.stringify({ site: SITE6, itens: ML6 })), ...o });

console.log('Procurar');
caso('acha no site e no Mercado Livre, só os da bike', () => { const r = cheio().procurarFora('101', 53900); igual(r.achados.map(x => [x.canal, x.codigo, x.certo, x.pode]), [['site', GID(1), true, true], ['mercadolivre', 'MLB1', true, true]]); igual([r.viu, r.falhou], [['site', 'mercadolivre'], []]); });
caso('traz foto, preço e endereço para conferir', () => { const x = cheio().procurarFora('101', 53900).achados[0]; igual([x.preco, x.link, x.foto, x.nome], [53900, SITE + '/products/p-1', 'https://cdn.shopify.com/s/files/1.jpg', 'Site da loja']); });
caso('procurar não muda nada fora nem na planilha', () => { const g = cheio(), antes = JSON.stringify([g.abas, g.site, g.itens]); g.procurarFora('101', 53900); igual(JSON.stringify([g.abas, g.site, g.itens]), antes); if (g.idas.some(x => /^put/.test(x))) throw new Error('mexeu'); });
caso('sem conta nenhuma ligada, mostra o do site mas não deixa tirar', () => { const r = cheio({ shopify: false, meli: false }).procurarFora('101', 53900); igual(r.achados.map(x => [x.codigo, x.pode, x.certo]), [['', false, false]]); igual(r.viu, ['site']); });
caso('preço diferente no site não vem marcado', () => { const r = cheio().procurarFora('101', 49000); igual(r.achados[0].certo, false); });
caso('sem o preço de antes vale o da planilha', () => { const g = cheio(); g.site[0].variants[0].price = '53000.00'; igual(g.procurarFora('101').achados[0].certo, true); });
caso('no Mercado Livre o preço leva a taxa, mas não pode ser outro mundo', () => { const g = cheio(); g.itens[0].price = 5000; igual(g.procurarFora('101', 53900).achados[1].certo, false); });
caso('outra igual na loja: mostra qual é e não marca', () => { const r = cheio().procurarFora('103', 31500); igual(r.achados.map(x => [x.certo, x.outra]), [[false, 'Trek Madone SL6, #102'], [false, 'Trek Madone SL6, #102']]); });
caso('anúncio de peça da mesma bike não vem marcado', () => { const g = cheio(); g.site.push(P(9, 'Quadro Cannondale SystemSix', 53900)); igual(g.procurarFora('101', 53900).achados.filter(x => x.codigo === GID(9)).map(x => x.certo), [false]); });
caso('roda vendida: bike com a mesma roda não vem marcada', () => { const g = cheio(); g.site.push(P(8, 'Rodas Shimano Dura-Ace C60', 9800), P(9, 'Bicicleta com rodas Shimano C60', 9800)); igual(g.procurarFora('105', 9800).achados.map(x => [x.codigo, x.certo]), [[GID(8), true], [GID(9), false]]); });
caso('nome da planilha que não diz a bike: vale a marca e o modelo do cadastro', () => { const g = cheio(); g.site.push(P(9, 'Bicicleta Specialized Allez 2018', 9000)); igual(titulos(g.procurarFora('104', 9000)), ['Bicicleta Specialized Allez 2018']); });
caso('System Six e SystemSix são a mesma', () => { const g = cheio(); g.site[0].title = 'Cannondale System Six'; igual(g.procurarFora('101', 53900).achados.length, 2); });
caso('esgotado no site não conta como à venda', () => { const g = cheio(); g.site[0].variants[0].available = false; igual(g.procurarFora('101', 53900).achados.map(x => x.canal), ['mercadolivre']); });
caso('produto que a lista pública ainda mostra, mas já saiu, não aparece', () => { const g = cheio(); g.site[0].status = 'DRAFT'; g.site[0].cache = true; igual(g.procurarFora('101', 53900).achados.map(x => x.canal), ['mercadolivre']); });
caso('o que o app já cuida fica de fora', () => { const g = cheio(); g.anuncio(101, 'Mercado Livre', { 'ID no canal': 'MLB1' }); g.anuncio(101, 'Site da loja', { 'Link': SITE + '/products/p-1' }); igual(g.procurarFora('101', 53900).achados, []); });
caso('bike em estoque, que não existe, e sem acesso', () => { falha(() => cheio().procurarFora('102', 1), 'está em estoque'); falha(() => cheio().procurarFora('999', 1), 'não está mais'); falha(() => cheio({ acesso: false }).procurarFora('101', 1), 'acesso'); });
caso('um lugar fora do ar não esconde o outro', () => { const g = cheio(); g.cair = /mercadolibre.*items/; const r = g.procurarFora('101', 53900); igual([r.viu, r.falhou[0].nome, r.achados.length], [['site'], 'Mercado Livre', 1]); const h = cheio(); h.cair = /products\.json/; igual(h.procurarFora('101', 53900).viu, ['mercadolivre']); });
caso('230 anúncios no Mercado Livre: vê todos, de 20 em 20', () => { const g = cheio(); g.itens = Array.from({ length: 229 }, (_, i) => I(1000 + i, 'Pneu ' + i, 100)).concat(ML6[0]); igual(g.procurarFora('101', 53900).achados.length, 2); igual(g.idas.filter(x => /items\/search/.test(x)).length, 5); igual(g.idas.filter(x => /items\?ids/.test(x)).length, 12); });
caso('resposta em lote no formato novo, ou sem lote', () => { const g = cheio(); g.loteNovo = true; igual(g.procurarFora('101', 53900).achados.length, 2); const h = cheio(); h.semLote = true; igual(h.procurarFora('101', 53900).achados.length, 2); });
caso('muitos parecidos: no máximo seis por lugar, os certos primeiro', () => { const g = cheio(); g.site = Array.from({ length: 9 }, (_, i) => P(20 + i, SEIS + ' ' + i, i === 8 ? 53900 : 40000)); const r = g.procurarFora('101', 53900); igual([r.achados.filter(x => x.canal === 'site').length, r.achados[0].codigo], [6, GID(28)]); });
caso('endereço torto não chega à tela', () => { const g = cheio(); g.itens[0].permalink = 'javascript:alert(1)'; g.itens[0].secure_thumbnail = 'x"y'; const x = g.procurarFora('101', 53900).achados[1]; igual([x.link, x.foto], ['', '']); });
caso('produto sem foto não atrapalha a busca de fotos', () => { const g = cheio(); g.site = [P(1, 'Bicicleta Trek Madone SL6', 31500, { semFoto: true })]; igual(g.buscarFotosNoSite().achadas, 0); });

console.log('Tirar');
const DOIS = [{ canal: 'site', codigo: GID(1) }, { canal: 'mercadolivre', codigo: 'MLB1' }];
caso('rascunho no site e pausado no Mercado Livre, nada mais', () => { const g = cheio(), r = g.tirarDeFora('101', DOIS); igual([g.site.map(x => x.status), g.itens.map(x => x.status)], [['DRAFT', 'ACTIVE', 'ACTIVE'], ['paused', 'active', 'active']]); igual([r.tirados.length, r.falhou.length], [2, 0]); });
caso('anúncio que não é da bike é recusado, mesmo marcado', () => { const g = cheio(), r = g.tirarDeFora('101', [{ canal: 'site', codigo: GID(2) }, { canal: 'mercadolivre', codigo: 'MLB2' }]); igual([r.tirados.length, r.falhou.length, g.site[1].status, g.itens[1].status], [0, 2, 'ACTIVE', 'active']); });
caso('bike que voltou ao estoque não perde o anúncio', () => { const g = cheio(); g.status(101, 'Em estoque'); falha(() => g.tirarDeFora('101', DOIS), 'voltou ao estoque'); igual(g.site[0].status, 'ACTIVE'); });
caso('pedido torto', () => { const g = cheio(); [undefined, null, [], 'x', {}, [null], [{}], [{ canal: 'olx', codigo: 'MLB1' }], [{ canal: 'site', codigo: 'MLB1' }], [{ canal: 'mercadolivre', codigo: 'MLB1/x' }], [{ canal: 'mercadolivre', codigo: { a: 1 } }], Array(13).fill(DOIS[0])].forEach(l => { let e = ''; try { g.tirarDeFora('101', l); } catch (x) { e = x.message; } if (!/Selecione os anúncios desta bike|Um dos anúncios não foi reconhecido\. Busque novamente/.test(e)) throw new Error(JSON.stringify(l) + ': ' + e); }); igual(g.site[0].status, 'ACTIVE'); });
caso('quem só vê a planilha não tira nada', () => { const g = cheio({ edita: false }); falha(() => g.tirarDeFora('101', DOIS), 'editar a planilha'); igual(g.site[0].status, 'ACTIVE'); });
caso('um que falha não impede o outro', () => { const g = cheio(); g.cair = /items\/MLB1/; const r = g.tirarDeFora('101', DOIS); igual([g.site[0].status, r.tirados.length, r.falhou[0].nome], ['DRAFT', 1, 'Mercado Livre']); });
caso('já apagado por lá não é erro', () => { const g = cheio(); g.site.shift(); const r = g.tirarDeFora('101', [DOIS[0]]); igual([r.tirados, r.falhou], [[], []]); });

console.log('Publicar novamente');
const tirado = o => { const g = cheio(o); g.tirarDeFora('101', DOIS); g.status(101, 'Em estoque'); return g; };
caso('a ficha oferece só depois que a bike volta', () => { const g = cheio(); g.tirarDeFora('101', DOIS); igual(g.fichaDaBike('101').fora, []); g.status(101, 'Em estoque'); igual(g.fichaDaBike('101').fora.map(x => x.nome), ['Site da loja', 'Mercado Livre']); igual(g.fichaDaBike('102').fora, []); });
caso('os dois voltam, e a ficha para de oferecer', () => { const g = tirado(), r = g.devolverDeFora('101'); igual([g.site[0].status, g.itens[0].status, r.voltaram.length, g.fichaDaBike('101').fora], ['ACTIVE', 'active', 2, []]); });
caso('com a bike fechada não volta', () => { const g = cheio(); g.tirarDeFora('101', DOIS); falha(() => g.devolverDeFora('101'), 'em estoque'); igual(g.site[0].status, 'DRAFT'); });
caso('vendida no site: estoque zero não volta, e continua lembrado', () => { const g = tirado(); g.site[0].estoque = 0; const r = g.devolverDeFora('101'); igual([g.site[0].status, r.voltaram.length, /sem estoque na Shopify\. Altere para 1 e tente novamente/.test(r.falhou[0].motivo), g.fichaDaBike('101').fora.length], ['DRAFT', 1, true, 1]); });
caso('encerrado por lá: avisa e esquece', () => { const g = tirado(); g.itens[0].status = 'closed'; const r = g.devolverDeFora('101'); igual([r.falhou.length, g.fichaDaBike('101').fora.length], [1, 0]); });
caso('a lembrança não cresce para sempre nem estoura o espaço', () => { const g = cheio(); for (let i = 0; i < 70; i++) { g.itens = [I(5000 + i, SEIS + ' ' + 'x'.repeat(90), 60000)]; g.tirarDeFora('101', [{ canal: 'mercadolivre', codigo: 'MLB' + (5000 + i) }]); } igual(JSON.parse(g.props.TIRADOS_FORA).length, 40); });
caso('lembrança estragada não derruba a ficha', () => { const g = tirado(); g.props.TIRADOS_FORA = '{oi'; igual(g.fichaDaBike('101').fora, []); g.props.TIRADOS_FORA = '{"a":1}'; igual(g.fichaDaBike('101').fora, []); });

console.log('Produto do site que a pessoa disse que é da bike');
const adotado = o => { const g = cheio(o); g.kit(101); g.anuncio(101, 'Site da loja', { 'Link': SITE + '/products/p-1' }); return g; };
caso('vendeu: sai do site e o código fica anotado', () => { const g = adotado(); g.tirarDoAr('101'); igual([g.site[0].status, g.linhaAn(0)['Situação'], g.linhaAn(0)['ID no canal']], ['DRAFT', 'Fora do ar', GID(1)]); });
caso('vendida direto na planilha: o publicador tira', () => { const g = adotado(); g.cuidarAnuncios_(); igual([g.site[0].status, g.linhaAn(0)['Situação']], ['DRAFT', 'Fora do ar']); });
caso('com a bike em estoque o publicador não mexe', () => { const g = adotado(); g.status(101, 'Em estoque'); g.cuidarAnuncios_(); igual([g.site[0].status, g.linhaAn(0)['Situação'], g.linhaAn(0)['ID no canal']], ['ACTIVE', 'No ar', '']); });
caso('sem a Shopify ligada, continua pedindo para tirar à mão', () => { const g = adotado({ shopify: false }); g.tirarDoAr('101'); igual([g.site[0].status, g.linhaAn(0)['Situação'], g.linhaAn(0)['Aviso']], ['ACTIVE', 'No ar', '']); });
caso('endereço que não existe mais na Shopify: avisa e não marca como tirado', () => { const g = adotado(); g.site.shift(); g.tirarDoAr('101'); igual([g.linhaAn(0)['Situação'], /produto não encontrado na Shopify/.test(g.linhaAn(0)['Aviso'])], ['No ar', true]); });

console.log('Dias fixos');
caso('guarda em ordem e a agenda devolve', () => { const g = cheio(); igual(g.salvarHorarios([{ dia: 4, hora: '18:00' }, { dia: 2, hora: '09:30' }]), [{ dia: 2, hora: '09:30' }, { dia: 4, hora: '18:00' }]); igual(g.listarPosts().horarios.length, 2); });
caso('vazio desliga', () => { const g = cheio(); g.salvarHorarios([{ dia: 0, hora: '18:00' }]); g.salvarHorarios([]); igual(g.listarPosts().horarios, []); });
caso('recusa pedido torto sem apagar o que valia', () => { const g = cheio(); g.salvarHorarios([{ dia: 2, hora: '18:00' }]); [undefined, null, 'x', {}, [null], [{}], [{ dia: 7, hora: '18:00' }], [{ dia: -1, hora: '18:00' }], [{ dia: 1.5, hora: '18:00' }], [{ dia: '2', hora: '18:00' }], [{ dia: 2, hora: '24:00' }], [{ dia: 2, hora: '' }], [{ dia: 2, hora: ['18:00'] }], Array(8).fill({ dia: 1, hora: '10:00' })].forEach(l => falha(() => g.salvarHorarios(l), 'horário válido')); falha(() => g.salvarHorarios([{ dia: 1, hora: '10:00' }, { dia: 1, hora: '11:00' }]), 'Apenas um horário'); igual(g.listarPosts().horarios, [{ dia: 2, hora: '18:00' }]); });
caso('só quem edita muda', () => { const g = cheio({ edita: false }); falha(() => g.salvarHorarios([]), 'editar a planilha'); });
caso('valor estragado na propriedade não derruba a agenda', () => { const g = cheio(); ['{oi', '{"a":1}', '[1,null,{"dia":9}]'].forEach(v => { g.props.HORARIOS_POSTS = v; igual(g.listarPosts().horarios, []); }); });

console.log('\n' + (falhas ? falhas + ' de ' + total + ' falharam' : total + ' testes passaram')); process.exit(falhas ? 1 : 0);
