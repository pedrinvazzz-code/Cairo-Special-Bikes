// Testes do Instagram.gs e do Curiosidades.gs com planilha, Instagram, Facebook, Supabase e IA de mentira. Rodar: node appsscript/teste_instagram.js
// Tudo roda duas vezes: com o token do login do Instagram e com o do login do Facebook, que falam com endereços diferentes.
const fs = require('fs'), path = require('path'), { PLANILHA, PROJETO, formatDate, parseDate } = require('./teste_fuso.js');
// os arquivos juntos, como no projeto de verdade: nomes repetidos entre eles aparecem aqui
const codigo = ['Formulario.gs', 'Agente.gs', 'Instagram.gs', 'Curiosidades.gs'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const FOTO = '/9j/' + 'A'.repeat(200), INICIO = Date.UTC(2026, 11, 24, 21, 0);      // 18:00 em Brasília
const FACE = process.argv[2] === 'facebook', TOKEN = FACE ? 'EAAsegredo' : 'IGsegredo', CONTA = '17841405822304914';
const PROPS = { INSTAGRAM_TOKEN: TOKEN, ANTHROPIC_API_KEY: 'k', SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_ANON_KEY: 'a', AGENTE_EMAIL: 'e', AGENTE_SENHA: 's' };
const resposta = (cod, corpo) => ({ getResponseCode: () => cod, getContentText: () => typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
const erro = (code, message, cod = 400) => [cod, { error: { code, message } }];

function carregar({ props = PROPS, ia = () => ({}), acesso = true, ig = () => null, fb = () => null, demora = 0, site = [], face = FACE, entregues = [{ id: CONTA, username: 'loja' }], paginas = [] } = {}) {
  const g = { relogio: INICIO, props: { ...props }, cache: {}, guardadas: {}, conteineres: {}, saidos: [], face: [], soltas: 0, chamadas: [], pedidos: [], registro: [], abas: {
    'Consignações': [['ID_Consignação', 'ID_Bike', 'Tipo', 'Item / Produto', 'Proprietário', 'Valor (R$)', 'Status'],
      [101, 11, 'Bicicleta', 'Tarmac SL7', 'Beatriz Almeida', 24900, 'Em estoque'], [102, 12, 'Bicicleta', 'Trek Madone', 'Caio Barbosa', 31500, 'Vendido'], [103, '', 'Componente', 'Roda Zipp', 'Caio Barbosa', 5000, 'Em estoque']],
    'Bicicletas': [['ID_Bike', 'Marca', 'Modelo', 'Categoria', 'Tamanho', 'Material', 'Ano'], [11, 'Specialized', 'S-Works', 'Speed', 54, 'Carbono', 2022], [12, 'Trek', '', 'Speed', 56, 'Carbono', 2021]],
  } };
  class Relogio extends Date { constructor(...a) { a.length ? super(...a) : super(g.relogio); } static now() { return g.relogio; } static [Symbol.hasInstance](x) { return Object.prototype.toString.call(x) === '[object Date]'; } }
  const aba = n => { const m = g.abas[n]; return {
    getLastRow: () => m.length, getMaxRows: () => 1000, getMaxColumns: () => 26, getLastColumn: () => Math.max(...m.map(r => r.length)), appendRow: r => m.push(r), setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) { const o = {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (m[r - 1 + i] || [])[c - 1 + j] ?? '')),
      setValue(v) { m[r - 1][c - 1] = v; return o; }, setValues(vs) { vs.forEach((l, i) => l.forEach((v, j) => { while (m.length < r + i) m.push([]); m[r - 1 + i][c - 1 + j] = v; })); return o; }, setNumberFormat: () => o }; return o; } }; };
  const ss = { getName() { if (!acesso) throw new Error('sem permissão'); return 'x'; }, getSpreadsheetTimeZone: () => PLANILHA, setSpreadsheetTimeZone() {}, getSheetByName: n => g.abas[n] ? aba(n) : null, insertSheet: n => { g.abas[n] = []; return aba(n); } };
  const instagram = (url, op) => {
    const c = url.replace(/^https:\/\/graph\.(instagram|facebook)\.com\/(v[\d.]+\/)?/, ''), d = op.payload ? JSON.parse(op.payload) : null, k = g.conteineres;
    g.chamadas.push(op.method + ' ' + c);
    if (/^https:\/\/graph\.facebook/.test(url) !== face) return erro(190, 'Invalid OAuth access token - Cannot parse access token', 401);
    const forcado = ig(op.method || 'get', c, d, g); if (forcado) return forcado;
    if (/^refresh/.test(c)) return { access_token: 'novo' };
    if (/^me\/assigned/.test(c) && face) return entregues ? { data: entregues } : erro(100, '(#100) Tried accessing nonexisting field (assigned_instagram_accounts)');
    if (/^me\/accounts/.test(c) && face) return { data: paginas };
    if (/^me\b/.test(c) && face) return erro(100, '(#100) Tried accessing nonexisting field (user_id) on node type (SystemUser)');
    if (/^me\?/.test(c)) return '{"user_id":' + CONTA + ',"username":"loja"}';
    if (/^\d+\?fields=username/.test(c)) return { username: 'loja', id: CONTA };
    if (/^(me|\d+)\/media\?/.test(c)) return { data: g.saidos.map(s => ({ caption: s.legenda, permalink: s.link, ...(/timestamp/.test(c) && s.em && { timestamp: new Date(s.em).toISOString().replace('.000Z', '+0000') }) })) };
    if (/\/media$/.test(c)) { const id = 'c' + (Object.keys(k).length + 1); k[id] = { ...d, faltam: demora, status: '' }; return { id }; }
    if (/\/media_publish$/.test(c)) {
      const x = k[d.creation_id]; if (x.faltam > 0) return erro(9007, 'Media ID is not available');
      if (x.status === 'PUBLISHED') throw new Error('PUBLICOU DUAS VEZES');
      x.status = 'PUBLISHED'; g.saidos.unshift({ legenda: x.caption, link: 'https://www.instagram.com/p/' + d.creation_id, x, em: g.relogio });
      if (g.perderResposta) { g.perderResposta = false; throw new Error('Address unavailable'); }
      return { id: 'm1' };
    }
    if (/permalink/.test(c)) return { permalink: g.saidos[0].link };
    const x = k[c.split('?')[0]]; if (!x) return erro(100, 'Unsupported get request');
    return { status_code: x.status || (x.faltam-- > 0 ? 'IN_PROGRESS' : 'FINISHED') };
  };
  const facebook = (url, op) => {
    const c = url.replace(/^https:\/\/graph\.facebook\.com\/v[\d.]+\//, ''), d = op.payload ? JSON.parse(op.payload) : null;
    g.chamadas.push('fb ' + op.method + ' ' + c); if (op.headers.Authorization !== 'Bearer ' + g.props.FACEBOOK_TOKEN || /token/.test(url)) throw new Error('token fora do cabeçalho');
    const forcado = fb(op.method, c, d, g); if (forcado) return forcado;
    if (/\/published_posts/.test(c)) return { data: g.face.map(f => ({ message: f.message, permalink_url: f.link, ...(/created_time/.test(c) && f.em && { created_time: new Date(f.em).toISOString().replace('.000Z', '+0000') }) })) };
    if (/\/photos$/.test(c)) { if (d.published !== false) throw new Error('FOTO SOLTA NA PÁGINA'); return { id: 'f' + (++g.soltas) }; }
    if (/\/feed$/.test(c)) {
      if (g.face.some(f => f.message === d.message && f.attached_media[0].media_fbid === d.attached_media[0].media_fbid)) throw new Error('PUBLICOU DUAS VEZES');
      g.face.unshift({ ...d, em: g.relogio, link: 'https://www.facebook.com/77/posts/' + (g.face.length + 1) }); if (g.perderFace) { g.perderFace = false; throw new Error('Address unavailable'); } return { id: '77_1' };
    }
    if (/fields=name/.test(c)) return { name: 'Cairo Special Bikes', id: '77' };
    return { permalink_url: g.face[0].link };
  };
  const rede = (url, op = {}) => {
    let r; if (/[{}|\\^<>"\s]/.test(url)) throw new Error('Invalid argument: ' + url);      // o Google recusa endereço com estas letras soltas
    if (/auth\/v1/.test(url)) r = { access_token: 't' };
    else if (/storage\/v1/.test(url)) {
      const nome = url.split('/posts/')[1];
      if (op.method === 'post') { if (g.semPasta) r = [400, { error: 'Bucket not found' }]; else if (g.guardadas[nome]) r = [400, { error: 'Duplicate' }]; else { g.guardadas[nome] = 1; r = {}; } }
      else { JSON.parse(op.payload).prefixes.forEach(n => delete g.guardadas[n]); r = []; r = [200, []]; }
    } else if (/suggest\.json/.test(url)) { g.busca = decodeURIComponent(url); if (!site) throw new Error('fora do ar'); r = { resources: { results: { products: site } } }; }
    else if (/refresh_access/.test(url) || (/graph\.(facebook|instagram)/.test(url) && op.headers.Authorization === 'Bearer ' + g.props.INSTAGRAM_TOKEN)) r = instagram(url, op);
    else if (/graph\.facebook/.test(url)) r = facebook(url, op);
    else { const p = JSON.parse(op.payload); g.pedidos.push(p); r = ia(p, g.pedidos.length); if (!r.stop_reason) r = { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(r) }] }; }
    return Array.isArray(r) && typeof r[0] === 'number' ? resposta(r[0], r[1]) : resposta(200, r);
  };
  const p2 = x => String(x).padStart(2, '0');
  const ctx = {
    Date: Relogio, console: { warn: t => g.registro.push(String(t)), log() {} }, Logger: { log: (...a) => g.registro.push(a.join(' ')) }, HtmlService: {},
    SpreadsheetApp: { getActive: () => ss, flush() {} }, LockService: { getDocumentLock: () => ({ tryLock: () => { if (g.presa) throw new Error('trava dentro de trava'); g.presa = true; return true; }, releaseLock() { g.presa = false; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => g.props[k] || null, setProperty: (k, v) => { g.props[k] = v; }, deleteProperty: k => { delete g.props[k]; } }), getUserProperties: () => ({ getProperty: () => null }) },
    CacheService: { getScriptCache: () => ({ get: k => g.cache[k] || null, put: (k, v) => { g.cache[k] = v; }, remove: k => { delete g.cache[k]; }, removeAll: ks => ks.forEach(k => delete g.cache[k]) }) },
    Session: { getScriptTimeZone: () => PROJETO, getActiveUser: () => ({ getEmail: () => 'cairo@loja.com' }) },
    Utilities: { sleep: n => { g.relogio += n; }, base64Decode: x => x, formatDate, parseDate },
    UrlFetchApp: { fetch: rede, fetchAll: rs => rs.map(r => rede(r.url, r)) },
  };
  Object.assign(g, new Function(...Object.keys(ctx), codigo + '\nreturn { agendarPost, corrigirPost, remarcarPost, cancelarPost, listarPosts, publicarPosts, lerFotos, testarInstagram, listarCuriosidades, escreverCuriosidade, sugerirAssuntos, mesmoAssunto_, CURIOSIDADES, DESENHOS };')(...Object.values(ctx)));
  g.passar = min => { g.relogio += min * 60000; g.publicarPosts(); };
  g.post = i => { const [c, ...l] = g.abas.Posts; return Object.fromEntries(c.map((k, j) => [k, l[i || 0][j]])); };
  g.mudar = (col, v) => { const m = g.abas['Consignações']; m[1][m[0].indexOf(col)] = v; };
  return g;
}
const PEDIDO = { chave: 'post-abc-123', id: '101', nome: 'Bicicleta Tarmac', legenda: 'Tarmac SL7\nR$ 24.900', quando: '2026-12-24T19:00', fotos: [FOTO, FOTO, FOTO] };
const agendado = o => { const g = carregar(o); g.agendarPost({ ...PEDIDO, ...(o || {}).pedido }); return g; };

let falhas = 0;
function caso(nome, fn) { try { fn(); console.log('  ✓ ' + nome); } catch (e) { falhas++; console.log('  ✗ ' + nome + ': ' + e.message); } }
function igual(a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('esperado ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); }
function falha(fn, trecho) { try { fn(); } catch (e) { if (!e.message.includes(trecho)) throw new Error('erro errado: ' + e.message); return; } throw new Error('deveria ter recusado'); }

// ------------------------------------------------------------------ a fila
caso('dois posts com a mesma descrição na mesma rede em menos de um dia: recusa, para um não passar pelo outro', () => {
  const g = agendado(), outro = { ...PEDIDO, chave: 'post-xyz-999' };
  falha(() => g.agendarPost({ ...outro, quando: '2026-12-25T10:00' }), 'mesma descrição no Instagram, em 24/12 às 19:00'); igual(g.abas.Posts.length, 2);
  g.agendarPost({ ...outro, quando: '2026-12-26T10:00' }); igual(g.abas.Posts.length, 3);
  falha(() => g.remarcarPost(['post-xyz-999'], '2026-12-25T09:00'), 'mesma descrição'); falha(() => g.corrigirPost('post-xyz-999', { quando: '2026-12-25T09:00', legenda: PEDIDO.legenda }), 'mesma descrição');
  g.corrigirPost('post-xyz-999', { quando: '2026-12-25T09:00', legenda: 'Outro texto' }); g.remarcarPost(['post-abc-123'], '2026-12-24T20:00'); g.cancelarPost('post-xyz-999');
  g.agendarPost({ ...outro, chave: 'post-xyz-777', legenda: 'Outro texto', quando: '2026-12-25T09:00' });
});
caso('mais de 20 marcações com @: o Instagram recusaria. E-mail no texto não conta', () => {
  const g = carregar(), com = n => ({ ...PEDIDO, legenda: 'fale em loja@exemplo.com ' + Array(n).fill('@alguem').join(' ') });
  falha(() => g.agendarPost(com(21)), 'até 20 marcações'); g.agendarPost(com(20)); igual(g.abas.Posts.length, 2);
});
caso('bike que some da planilha não cancela o post; se a linha volta, ele sai', () => {
  const g = agendado(), certa = g.abas['Consignações'].map(l => [...l]); g.abas['Consignações'].length = 1; g.passar(190); igual([g.post().Situação, Object.keys(g.guardadas).length], ['Publicando', 3]);
  g.abas['Consignações'] = certa; g.passar(11); igual(g.post().Situação, 'Publicado');
});
caso('agendar cria a aba, guarda as fotos e não publica antes da hora', () => {
  const g = agendado(); g.passar(55); igual([g.post()['Situação'], g.saidos.length, Object.keys(g.guardadas).length, g.post().Quem], ['Agendado', 0, 3, 'cairo@loja.com']);
  g.passar(5); const p = g.post(); igual([p['Situação'], p.Link, g.saidos.length, p.Aviso], ['Publicado', 'https://www.instagram.com/p/c4', 1, '']);
  const x = g.saidos[0].x; igual([x.media_type, x.children, x.caption], ['CAROUSEL', 'c1,c2,c3', PEDIDO.legenda]);
  igual([g.conteineres.c1.is_carousel_item, g.conteineres.c1.image_url], [true, 'https://x.supabase.co/storage/v1/object/public/posts/post-abc-123/1.jpg']);
  igual(Object.keys(g.guardadas), ['post-abc-123/1.jpg']); igual(g.chamadas.some(c => c === 'post ' + CONTA + '/media_publish'), true);
});
caso('uma foto só vai como post simples', () => { const g = agendado({ pedido: { fotos: [FOTO] } }); g.passar(60); igual([g.saidos.length, g.saidos[0].x.media_type, g.saidos[0].x.caption], [1, undefined, PEDIDO.legenda]); });
caso('tocar em agendar duas vezes cria um post só', () => { const g = agendado(); g.agendarPost(PEDIDO); igual(g.abas.Posts.length, 2); });
caso('pedido errado é recusado e não deixa nada para trás', () => {
  const g = carregar(), nega = (o, t) => falha(() => g.agendarPost({ ...PEDIDO, ...o }), t);
  nega({ chave: '../x' }, 'Recarregue'); nega({ quando: 'amanhã' }, 'Selecione a data e o horário do post'); nega({ quando: '2026-12-24T16:30' }, 'já passou'); nega({ quando: '2027-06-01T10:00' }, '90 dias');
  nega({ legenda: 'x'.repeat(2201) }, 'longa demais'); nega({ legenda: '#a '.repeat(31) }, '30 hashtags'); nega({ legenda: ' ' }, 'Informe a descrição');
  nega({ fotos: [] }, 'Adicione as fotos da bike'); nega({ fotos: Array(11).fill(FOTO) }, 'até 10'); nega({ fotos: ['iVBOR'] }, 'Falha no envio de uma foto. Selecione novamente'); nega({ id: '102' }, 'não está mais em estoque'); nega({ id: '999' }, 'Selecione a bike');
  igual([g.abas.Posts, Object.keys(g.guardadas).length], [undefined, 0]);
  falha(() => { const s = carregar({ acesso: false }); s.agendarPost(PEDIDO); }, 'não tem acesso'); falha(() => carregar({ props: {} }).agendarPost(PEDIDO), 'INSTAGRAM_TOKEN');
  const b = carregar(); b.semPasta = true; falha(() => b.agendarPost(PEDIDO), 'posts.sql');
});
caso('legenda que começa com @ ou = volta igual, e data que virou data também', () => {
  const g = agendado({ pedido: { legenda: '@cairo olha essa' } }); igual(g.listarPosts().posts[0].legenda, '@cairo olha essa');
  g.abas.Posts[1][1] = new Date(Date.UTC(2026, 11, 25, 3, 0));        // 24/12 às 19:00 para quem olha a planilha
  igual(g.listarPosts().posts[0].quando, '2026-12-24T19:00'); g.passar(60); igual(g.saidos[0].legenda, '@cairo olha essa');
});

// ----------------------------------------------- trocar as fotos de um post agendado
const NOVO = { ...PEDIDO, chave: 'post-novo-456', fotos: [FOTO, FOTO], legenda: 'Tarmac SL7, foto certa\nR$ 24.900', troca: [PEDIDO.chave] };
const TODOS = g => { const [c, ...l] = g.abas.Posts; return l.map(x => Object.fromEntries(c.map((k, i) => [k, x[i]]))); }, SITUACOES = g => TODOS(g).map(p => p['Situação']);
caso('o post novo entra e o velho sai da agenda, com as fotos', () => {
  const g = agendado(); g.agendarPost(NOVO); igual(SITUACOES(g), ['Cancelado', 'Agendado']); igual(Object.keys(g.guardadas), ['post-novo-456/1.jpg', 'post-novo-456/2.jpg']);
  g.passar(60); g.passar(60); igual([g.saidos.length, g.saidos[0].legenda], [1, NOVO.legenda]);
});
caso('sem pedir troca, o que já estava na agenda continua lá', () => { const g = agendado(); g.agendarPost({ ...NOVO, troca: undefined }); igual(SITUACOES(g), ['Agendado', 'Agendado']); });
caso('resposta perdida na troca: tocar de novo não agenda outro nem reclama', () => { const g = agendado(); g.agendarPost(NOVO); igual(g.agendarPost(NOVO).repetido, true); igual(SITUACOES(g), ['Cancelado', 'Agendado']); });
caso('o velho já saiu: não agenda o novo, para não postar a bike duas vezes', () => {
  const g = agendado(); g.passar(60); igual(SITUACOES(g), ['Publicado']); falha(() => g.agendarPost({ ...NOVO, quando: '2026-12-24T20:00' }), 'O post a ser substituído já foi publicado. Nada foi agendado. Para agendar este também, toque novamente'); igual([SITUACOES(g), Object.keys(g.guardadas)], [['Publicado'], ['post-abc-123/1.jpg']]);
});
caso('o velho sai enquanto as fotos novas sobem: nada é agendado e as fotos novas não ficam para trás', () => {
  const g = agendado(), linha = g.abas.Posts[1], col = g.abas.Posts[0].indexOf('Situação'), guardar = g.guardadas; let n = 0;
  g.guardadas = new Proxy(guardar, { set(o, k, v) { if (!n++) linha[col] = 'Publicando'; o[k] = v; return true; } });
  falha(() => g.agendarPost(NOVO), 'O post a ser substituído já foi publicado. Nada foi agendado. Para agendar este também, toque novamente'); igual([SITUACOES(g), Object.keys(guardar).filter(k => /novo/.test(k))], [['Publicando'], []]);
});
caso('não troca post de outra bike; o que já foi cancelado ou nem existe não atrapalha', () => {
  const g = agendado(); g.abas['Consignações'].push([104, '', 'Bicicleta', 'Scott', 'Caio Barbosa', 24900, 'Em estoque']);
  falha(() => g.agendarPost({ ...NOVO, id: '104' }), 'O post a ser substituído já foi publicado. Nada foi agendado. Para agendar este também, toque novamente'); igual(SITUACOES(g), ['Agendado']);
  g.cancelarPost(PEDIDO.chave); g.agendarPost({ ...NOVO, troca: [PEDIDO.chave, 'nada'] }); igual(SITUACOES(g), ['Cancelado', 'Agendado']);
});
caso('o que falhou, mas na verdade tinha saído, não é postado de novo', () => {
  const g = agendado(); g.perderResposta = true; g.passar(60); TODOS(g); g.abas.Posts[1][g.abas.Posts[0].indexOf('Situação')] = 'Falhou';
  falha(() => g.agendarPost({ ...NOVO, quando: '2026-12-24T20:30' }), 'já foi publicado no Instagram'); igual([SITUACOES(g), g.saidos.length], [['Publicado'], 1]);
});

// ------------------------------- tentar de novo depois de trocar a foto ou o texto
const TENTA2 = { ...PEDIDO, chave: 'post-tenta-222', legenda: 'segunda versão\nR$ 24.900', antes: [PEDIDO.chave] };
caso('a primeira tentativa entrou sem a resposta chegar: vale a segunda, e sai um post só', () => {
  const g = agendado(); g.agendarPost(TENTA2); igual(SITUACOES(g), ['Cancelado', 'Agendado']); g.agendarPost({ ...TENTA2, chave: 'post-tenta-333', legenda: 'terceira\nR$ 24.900', antes: [PEDIDO.chave, TENTA2.chave] });
  igual(SITUACOES(g), ['Cancelado', 'Cancelado', 'Agendado']); g.passar(60); g.passar(60); igual([g.saidos.length, g.saidos[0].legenda], [1, 'terceira\nR$ 24.900']);
});
caso('a primeira tentativa nem chegou a entrar: a segunda entra normalmente', () => { const g = carregar(); g.agendarPost(TENTA2); igual(SITUACOES(g), ['Agendado']); });
caso('entrou sem ninguém saber e foi cancelado na agenda: avisa a tela, que manda com outra chave', () => {
  const g = agendado(); igual(g.agendarPost(PEDIDO).cancelado, false); g.cancelarPost(PEDIDO.chave); const r = g.agendarPost(PEDIDO); igual([r.repetido, r.cancelado, SITUACOES(g)], [true, true, ['Cancelado']]);
  g.agendarPost({ ...PEDIDO, chave: 'post-tenta-222', antes: [PEDIDO.chave] }); igual(SITUACOES(g), ['Cancelado', 'Agendado']);
});
caso('a primeira tentativa já saiu: recusa, em vez de postar as duas versões', () => { const g = agendado(); g.passar(60); falha(() => g.agendarPost({ ...TENTA2, quando: '2026-12-24T20:30' }), 'O post a ser substituído já foi publicado. Nada foi agendado. Para agendar este também, toque novamente'); igual(SITUACOES(g), ['Publicado']); });

// ----------------------------------------------------- nunca sair duas vezes
caso('resposta perdida ao publicar: descobre que saiu e não repete', () => {
  const g = agendado(); g.perderResposta = true; g.passar(60); igual([g.post()['Situação'], g.saidos.length], ['Publicando', 1]);
  g.passar(5); igual(g.post()['Situação'], 'Publicando'); g.passar(10); igual([g.post()['Situação'], g.saidos.length, g.post().Link], ['Publicado', 1, g.saidos[0].link]);
});
caso('mesmo texto de um post antigo: contêiner perdido antes de sair não vira "Publicado"', () => {
  const g = agendado(); g.passar(60); let cai = true; g.agendarPost({ ...PEDIDO, chave: 'post-dois-456', quando: '2026-12-25T19:00' });
  const h = agendado({ ig: (m, c) => cai && /media_publish/.test(c) && h.saidos.length ? erro(2, 'x', 500) : null }); h.passar(60); h.agendarPost({ ...PEDIDO, chave: 'post-dois-456', quando: '2026-12-25T19:00' }); h.passar(1440); igual([h.saidos.length, h.post(1)['Situação'], !!h.post(1)['Contêiner']], [1, 'Publicando', true]);
  h.conteineres = {}; cai = false; h.passar(15); igual([h.saidos.length, h.post(1)['Situação']], [2, 'Publicado']);
});
caso('cancelar um post que falhou mas já tinha saído: diz que saiu e guarda o link', () => {
  const g = agendado(); g.perderResposta = true; g.passar(60); g.abas.Posts[1][g.abas.Posts[0].indexOf('Situação')] = 'Falhou';
  falha(() => g.cancelarPost('post-abc-123'), 'já foi publicado no Instagram'); igual([g.post()['Situação'], !!g.post().Link], ['Publicado', true]);
  let fora = false; const h = agendado({ ig: (m, c) => fora ? erro(2, 'fora do ar', 500) : null }); h.perderResposta = true; h.passar(60); h.abas.Posts[1][h.abas.Posts[0].indexOf('Situação')] = 'Falhou'; fora = true; h.cancelarPost('post-abc-123'); igual(h.post()['Situação'], 'Cancelado');
});
caso('resposta perdida e contêiner apagado: reconhece pela legenda', () => {
  const g = agendado(); g.perderResposta = true; g.passar(60); g.conteineres = {}; const antes = g.chamadas.length;
  g.passar(15); igual([g.post()['Situação'], g.saidos.length, g.chamadas.slice(antes).some(c => /^post/.test(c))], ['Publicado', 1, false]);
});
caso('sem conseguir perguntar se saiu, não publica', () => {
  let fora = false; const g = agendado({ ig: (m, c) => fora && m === 'get' ? erro(2, 'fora do ar', 500) : null }); g.perderResposta = true; g.passar(60); fora = true; g.passar(15); g.passar(15);
  igual([g.saidos.length, g.post()['Situação']], [1, 'Publicando']); fora = false; g.passar(15); igual([g.saidos.length, g.post()['Situação']], [1, 'Publicado']);
});
caso('reagendar um post que falhou, mas já tinha saído, é recusado', () => {
  const g = agendado(); g.perderResposta = true; g.passar(60); g.abas.Posts[1][g.abas.Posts[0].indexOf('Situação')] = 'Falhou';
  falha(() => g.corrigirPost(PEDIDO.chave, { quando: '2026-12-26T18:00', legenda: 'nova' }), 'Este post já foi publicado no'); igual([g.post()['Situação'], g.saidos.length], ['Publicado', 1]);
});

// ------------------------------------------------------------ quando dá errado
caso('Instagram demorando a baixar as fotos: espera em vez de falhar', () => { const g = agendado({ demora: 3 }); g.passar(60); igual([g.post()['Situação'], g.saidos.length], ['Publicado', 1]); });
caso('demora sem fim: tenta 4 vezes, desiste e diz por quê', () => {
  const g = agendado({ demora: 1e9 }); for (let i = 0; i < 12; i++) g.passar(i ? 11 : 60); igual([g.post()['Situação'], g.saidos.length, String(g.post().Tentativas), /Tempo esgotado ao enviar as fotos para o Instagram/.test(g.post().Aviso)], ['Falhou', 0, '4', true]);
});
caso('foto recusada monta tudo de novo na tentativa seguinte', () => {
  let n = 0; const g = agendado({ pedido: { fotos: [FOTO] }, ig: (m, c) => /status_code/.test(c) && ++n === 1 ? { status_code: 'ERROR' } : null }); g.passar(60); igual(g.post()['Contêiner'], ''); g.passar(15); igual([g.post()['Situação'], g.saidos.length], ['Publicado', 1]);
});
caso('token vencido ou sem permissão: falha na hora, com o que fazer, sem mostrar o token', () => {
  for (const [c, t] of [[190, 'expirou ou foi revogado. Gere um novo token no painel da Meta'], [10, 'permissão']]) { const g = agendado({ ig: (m, x) => /\/media$/.test(x) ? erro(c, 'x') : null }); g.passar(60); igual([g.post()['Situação'], g.post().Aviso.includes(t), /segredo/.test(g.registro.join())], ['Falhou', true, false]); }
});
caso('bike vendida antes da hora não é anunciada, e as fotos saem do ar', () => { const g = agendado(); g.mudar('Status', 'Vendido'); g.passar(60); igual([g.post()['Situação'], g.saidos.length, Object.keys(g.guardadas).length], ['Cancelado', 0, 0]); });
caso('valor mudou na planilha: não sai com o preço velho, e sai depois de conferido', () => {
  const g = agendado(); g.mudar('Valor (R$)', 23000); g.passar(60); igual([g.post()['Situação'], /valor/.test(g.post().Aviso), g.saidos.length], ['Falhou', true, 0]);
  g.corrigirPost(PEDIDO.chave, { quando: '2026-12-24T20:00', legenda: 'R$ 23.000' }); g.passar(60); igual([g.post()['Situação'], g.saidos[0].legenda], ['Publicado', 'R$ 23.000']);
});
caso('acionador parado por mais de um dia: o post não sai fora de hora', () => { const g = agendado(); g.passar(60 + 1445); igual([g.post()['Situação'], g.saidos.length], ['Falhou', 0]); });
caso('dois posts na mesma hora saem os dois, cada um uma vez', () => { const g = agendado(); g.agendarPost({ ...PEDIDO, chave: 'post-def-456', legenda: 'outra' }); g.passar(60); igual([g.post(0)['Situação'], g.post(1)['Situação'], g.saidos.length], ['Publicado', 'Publicado', 2]); });
caso('cancelar tira da fila e apaga as fotos; o que já saiu não volta', () => {
  const g = agendado(); g.cancelarPost(PEDIDO.chave); g.passar(60); igual([g.saidos.length, Object.keys(g.guardadas).length, g.listarPosts().posts[0].capa], [0, 0, '']); igual(g.cancelarPost(PEDIDO.chave), true);
  const h = agendado(); h.passar(60); falha(() => h.cancelarPost(PEDIDO.chave), 'publicado'); falha(() => h.cancelarPost('nada'), 'não está mais');
});
caso('linhas da aba fora de ordem: cada mudança acha o seu post', () => { const g = agendado(); g.agendarPost({ ...PEDIDO, chave: 'post-def-456', quando: '2026-12-30T10:00' }); g.abas.Posts.splice(1, 2, g.abas.Posts[2], g.abas.Posts[1]); g.passar(60); igual([g.post(0)['Situação'], g.post(1)['Situação']], ['Agendado', 'Publicado']); });

// ------------------------------------------------------------- token e relógio
if (!FACE) caso('token é renovado toda semana, e falha na renovação não derruba nada', () => {
  const g = carregar(); g.publicarPosts(); igual(g.props.INSTAGRAM_TOKEN, TOKEN); g.passar(3 * 1440); igual(g.props.INSTAGRAM_TOKEN, 'novo'); const n = g.chamadas.length; g.passar(1440); igual(g.chamadas.length, n);
  const f = carregar({ ig: (m, c) => /^refresh/.test(c) ? erro(190, 'x') : null }); f.publicarPosts(); f.passar(3 * 1440); igual([f.props.INSTAGRAM_TOKEN, /segredo/.test(f.registro.join())], [TOKEN, false]);
});
if (FACE) {
  caso('login do Facebook: não tenta renovar o token, nem gasta chamada à toa', () => { const g = carregar(); g.publicarPosts(); g.passar(3 * 1440); const n = g.chamadas.length; for (let i = 0; i < 6; i++) g.passar(1440); igual([g.props.INSTAGRAM_TOKEN, g.chamadas.some(c => /refresh/.test(c)), g.chamadas.length - n], [TOKEN, false, 0]); });
  caso('login do Facebook: token de uma pessoa acha a conta pela Página; conta sem nome é perguntada', () => {
    const paginas = [{ id: '1' }, { id: '2', instagram_business_account: { id: CONTA, username: 'loja' } }];
    for (const o of [{ entregues: null, paginas }, { entregues: [], paginas }, { entregues: [{ id: CONTA }] }]) { const g = agendado(o); g.passar(60); igual([g.saidos.length, JSON.parse(g.cache.conta_ig).nome], [1, 'loja']); }
  });
  caso('login do Facebook: sem conta, ou com duas, para e diz o que fazer, sem publicar em lugar nenhum', () => {
    for (const [entregues, t] of [[[], 'Este token não dá acesso a nenhuma conta do Instagram. Vincule a conta da loja ao aplicativo no portfólio da Meta e gere outro'], [[{ id: '1', username: 'loja' }, { id: '2', username: 'pessoal' }], 'mais de uma conta do Instagram: @loja, @pessoal']]) {
      const g = agendado({ entregues }); g.passar(60); igual([g.post()['Situação'], g.post().Aviso.includes(t), g.saidos.length, Object.keys(g.conteineres).length], ['Falhou', true, 0, 0]);
    }
  });
  caso('login do Facebook: fora do ar ao procurar a conta não vira "sem conta"', () => { let fora = true; const g = agendado({ ig: (m, c) => fora && /^me\/assigned/.test(c) ? erro(2, 'fora do ar', 500) : null }); g.passar(60); igual(g.post()['Situação'], 'Publicando'); fora = false; g.passar(15); igual([g.post()['Situação'], g.saidos.length], ['Publicado', 1]); });
}
caso('token com começo diferente do costume: acha o endereço certo sozinho', () => {
  const g = agendado({ props: { ...PROPS, INSTAGRAM_TOKEN: FACE ? 'ZZsegredo' : 'EAAsegredo' } }); g.passar(60); igual([g.post()['Situação'], g.saidos.length], ['Publicado', 1]);
});
caso('token que nenhum dos dois endereços reconhece: diz que venceu, e não insiste', () => {
  const g = agendado({ ig: () => erro(190, 'x', 401) }); g.passar(60); igual([g.post()['Situação'], /expirou ou foi revogado\. Gere um novo token no painel da Meta/.test(g.post().Aviso), /segredo/.test(g.registro.join())], ['Falhou', true, false]);
});
caso('a conta guardada pela versão anterior, sem o endereço, é procurada de novo', () => { const g = agendado(); g.cache.conta_ig = '{"id":"9","nome":"velha"}'; g.passar(60); igual([g.saidos.length, JSON.parse(g.cache.conta_ig).id], [1, CONTA]); });
caso('a tela sabe se o Instagram está ligado e se o acionador está rodando', () => {
  const g = carregar(); igual([g.listarPosts().ligado, g.listarPosts().relogio, g.listarPosts().posts], [true, false, []]); g.publicarPosts(); igual(g.listarPosts().relogio, true); g.relogio += 31 * 60000; igual(g.listarPosts().relogio, false);
  const s = carregar({ props: {} }); s.publicarPosts(); igual([s.listarPosts().ligado, s.chamadas.length], [false, 0]);
});
caso('conferência não publica nada e aponta o que falta', () => {
  const g = carregar(); g.saidos = [{ legenda: 'antigo' }]; g.publicarPosts(); igual([g.testarInstagram(), g.saidos.length], [false, 1]); igual(/pasta das fotos/.test(g.registro.filter(l => /FALTA/.test(l)).join()) , true);
});

// ------------------------------------------------------------------- a IA
const lido = o => ({ item: '101', capa: 2, nome: ' Bicicleta  Tarmac ', rodas: 'R'.repeat(90), conferir: ['rodas'], bike: { x1: 1, y1: 2, x2: 3, y2: 4 }, ...o });
caso('fotos: vai o estoque sem o proprietário, volta a bike, a capa e os campos limpos', () => {
  const g = carregar({ ia: () => lido() }), r = g.lerFotos({ fotos: [FOTO, FOTO] }), c = g.pedidos[0].messages[0].content, txt = c[c.length - 1].text;
  igual([r.item, r.capa, r.nome, r.rodas.length, r.grupo, r.bike.x2], ['101', 2, 'Bicicleta Tarmac', 60, '', 3]); igual(c.filter(x => x.type === 'image').length, 2);
  igual([/101: Tarmac SL7 \| Specialized \| S-Works \| Speed \| ano 2022 \| tamanho 54 \| Carbono/.test(txt), /Madone|Zipp|Beatriz|24900/.test(txt)], [true, false]);
  const e = g.pedidos[0].output_config.format.schema; igual([e.additionalProperties, e.required.length], [false, Object.keys(e.properties).length]);
});
caso('fotos: bike que não existe no estoque não passa, capa fora da lista vira a primeira, e a escolha da pessoa vence', () => {
  const g = carregar({ ia: () => lido({ item: '102', capa: 9 }) }); let r = g.lerFotos({ fotos: [FOTO] }); igual([r.item, r.capa], ['', 1]);
  r = g.lerFotos({ fotos: [FOTO], id: '101' }); igual(r.item, '101'); falha(() => g.lerFotos({ fotos: [FOTO], id: '102' }), 'não está mais em estoque');
});
caso('fotos de outra bike: o que a IA leu no quadro volta limpo, e só com foto e com a bike certa na mão', () => {
  const g = carregar({ ia: () => lido({ outra: '  Specialized   Diverge ' + 'x'.repeat(60) }) }); let r = g.lerFotos({ fotos: [FOTO], id: '101' }); igual([r.outra.slice(0, 19), r.outra.length], ['Specialized Diverge', 45]);
  igual([/- outra: se em alguma foto dá para LER no quadro/.test(g.pedidos[0].system), g.pedidos[0].output_config.format.schema.properties.outra], [true, { type: 'string' }]);
  igual(g.lerFotos({ texto: 'Bicicleta Tarmac\nR$ 24900', id: '101' }).outra, ''); igual(carregar({ ia: () => lido({ item: '', outra: 'Trek' }) }).lerFotos({ fotos: [FOTO] }).outra, ''); igual(carregar({ ia: () => lido() }).lerFotos({ fotos: [FOTO] }).outra, '');
});
caso('fotos: sem acesso ou arquivo estranho não gasta crédito; formato quebrado tenta mais uma vez', () => {
  const s = carregar({ acesso: false }); falha(() => s.lerFotos({ fotos: [FOTO] }), 'não tem acesso'); const g = carregar(); [undefined, {}, { texto: ' ' }, { fotos: ['/9j/<x>'] }, { texto: 'Tarmac', fotos: ['<x>'] }].forEach(f => falha(() => g.lerFotos(f), '')); igual(s.pedidos.length + g.pedidos.length, 0);
  const q = carregar({ ia: (p, i) => i === 1 ? { stop_reason: 'schema_enforcement_failed', content: [] } : lido() }); igual([q.lerFotos({ fotos: [FOTO] }).item, q.pedidos.length], ['101', 2]);
  falha(() => carregar({ ia: () => ({ stop_reason: 'max_tokens', content: [] }) }).lerFotos({ fotos: [FOTO] }), 'interrompida');
});
caso('instruções da IA: o jeito da loja vai junto, sem travessão e sem o estado da bike, que é a pessoa quem marca', () => {
  const g = carregar({ ia: () => lido() }); g.lerFotos({ fotos: [FOTO] }); const s = g.pedidos[0].system;
  igual([/COMO A LOJA ESCREVE/.test(s), /Grupo Shimano Dura Ace Di2 2x12v\n/.test(s), /quem viu a bike marca isso no app/.test(s), /[\u2013\u2014]/.test(s)], [true, true, true, false]);
});
caso('descrição colada: vai inteira para a IA, com ou sem fotos', () => {
  const g = carregar({ ia: () => lido({ capa: 0, pecas: ['Pneus x'] }) }); let r = g.lerFotos({ texto: 'Bicicleta Tarmac\nTamanho 54 cm\nR$ 24900' }), c = g.pedidos[0].messages[0].content;
  igual([c.length, /DESCRIÇÃO ESCRITA PELA LOJA\nBicicleta Tarmac\nTamanho 54 cm\nR\$ 24900\n\nCADASTRO DO ESTOQUE\n101:/.test(c[0].text), r.item, r.pecas, r.link, g.busca], [1, true, '101', [], '', undefined]);
  g.lerFotos({ texto: 'x'.repeat(5000), fotos: [FOTO], id: '101' }); c = g.pedidos[1].messages[0].content; igual([c.length, c[2].text.length < 2500, /CADASTRO DESTA BIKE/.test(c[2].text)], [3, true, true]);
});
caso('sem descrição: outras peças e o link do site, só quando nome e preço batem numa bike só', () => {
  const p = (title, price, o) => ({ title, price, handle: 'h-' + title.length, available: true, ...o }), le = site => carregar({ site, ia: () => lido({ nome: 'Bicicleta Specialized Tarmac SL7', pecas: [' Pneus  GP ', ''] }) }).lerFotos({ fotos: [FOTO] });
  const r = le([p('Bicicleta seminova Tarmac SL7 Specialized', '24900.00'), p('Bicicleta Tarmac SL6 Specialized', '24900.00')]); igual([r.pecas, r.link], [['Pneus GP'], 'https://cairospecialbikes.com.br/products/h-41']);
  for (const site of [[], null, [p('Specialized Tarmac SL7', '23900.00')], [p('Specialized Tarmac SL7', '24900.00', { available: false })], [p('Specialized Tarmac SL7', '24900.00'), p('Specialized Tarmac SL7 Pro', '24900.00')], [p('Specialized Tarmac SL7', '24900.00', { handle: '"><x' })]]) igual(le(site).link, '');
});

// ------------------------------------------------------- Facebook e curiosidades
const DUAS = { ...PROPS, FACEBOOK_TOKEN: 'segredoFb', FACEBOOK_PAGINA: '77' }, CURIOSA = { chave: 'curio-abc-123', curiosidade: true, nome: 'Corrente de bike estica?', legenda: 'Corrente estica?\n\nNão: ela gasta.', quando: '2026-12-24T19:00', fotos: [FOTO, FOTO], onde: ['instagram', 'facebook'] };
const curiosa = o => { const g = carregar({ props: DUAS, ...o }); g.agendarPost({ ...CURIOSA, ...(o || {}).pedido }); return g; }, linhas = g => { const [c, ...l] = g.abas.Posts; return l.map(x => Object.fromEntries(c.map((k, j) => [k, x[j]]))); };
caso('duas redes: uma linha e uma pasta de fotos para cada, e as duas saem uma vez', () => {
  const g = curiosa(), l = linhas(g); igual(l.map(p => [p.ID, p.Onde, p.Tipo, p['ID_Consignação'], p.Valor]), [['curio-abc-123', 'Instagram', 'Curiosidade', '', ''], ['curio-abc-123-fb', 'Facebook', 'Curiosidade', '', '']]);
  igual(Object.keys(g.guardadas).length, 4); g.passar(30); igual([g.saidos.length, g.face.length], [0, 0]); g.passar(30); g.passar(5);
  igual([g.saidos.length, g.face.length, g.soltas, g.face[0].attached_media, g.face[0].message], [1, 1, 2, [{ media_fbid: 'f1' }, { media_fbid: 'f2' }], CURIOSA.legenda]); igual(linhas(g).map(p => [p['Situação'], p.Link.slice(0, 24)]), [['Publicado', 'https://www.instagram.co'], ['Publicado', 'https://www.facebook.com']]);
});
caso('curiosidade não olha estoque nem preço; anúncio no Facebook olha', () => {
  const g = curiosa(); g.agendarPost({ ...PEDIDO, onde: ['facebook'] }); g.mudar('Status', 'Vendido'); g.passar(60); g.passar(5); igual([g.saidos.length, g.face.length, linhas(g).map(p => p['Situação'])], [1, 1, ['Publicado', 'Publicado', 'Cancelado']]);
});
const VENDEU = { ...PEDIDO, chave: 'vendida-abc-1', vendida: true, nome: 'Vendida: Tarmac SL7', legenda: 'Vendida: Specialized Tarmac SL7', fotos: [FOTO] };
const vendeu = o => { const g = carregar({ props: DUAS, ...o }); g.mudar('Status', 'Vendido'); g.agendarPost({ ...VENDEU, onde: ['instagram', 'facebook'] }); return g; };
caso('post de vendida: só para bike vendida, sem preço na linha, e sai nas duas redes uma vez', () => {
  falha(() => carregar({ props: DUAS }).agendarPost(VENDEU), 'não está como vendida'); falha(() => { const g = carregar({ props: DUAS }); g.mudar('Status', 'Retirado'); g.agendarPost(VENDEU); }, 'não está como vendida');
  const g = vendeu(), l = linhas(g); igual(l.map(p => [p.Tipo, p['ID_Consignação'], p.Valor]), [['Vendida', '101', ''], ['Vendida', '101', '']]); igual(g.listarPosts().posts.map(p => [p.vendida, p.curiosidade]), [[true, false], [true, false]]);
  falha(() => g.agendarPost({ ...PEDIDO, chave: 'post-abc-999' }), 'não está mais em estoque'); g.mudar('Valor (R$)', 1); g.passar(60); g.passar(5); g.passar(5); igual([g.saidos.length, g.face.length, linhas(g).map(p => p['Situação'])], [1, 1, ['Publicado', 'Publicado']]);
});
caso('post de vendida: venda desfeita ou trocada por retirada cancela, e as fotos saem do ar; corrigir não põe preço', () => {
  ['Em estoque', 'Retirado'].forEach(s => { const g = vendeu(); g.mudar('Status', s); g.passar(60); igual([g.saidos.length, g.face.length, Object.keys(g.guardadas).length, ...linhas(g).map(p => p['Situação'] + ' ' + p.Aviso)], [0, 0, 0, 'Cancelado A venda foi desfeita antes da publicação.', 'Cancelado A venda foi desfeita antes da publicação.']); });
  const g = vendeu(); g.corrigirPost('vendida-abc-1', { quando: '2026-12-24T18:30', legenda: 'Vendida' }); igual(linhas(g)[0].Valor, ''); g.passar(30); igual(linhas(g)[0]['Situação'] !== 'Falhou', true);
});
caso('arrastar no calendário: muda o dia nas duas redes de uma vez, e só o dia', () => {
  const g = curiosa(), ids = ['curio-abc-123', 'curio-abc-123-fb'], antes = linhas(g); g.remarcarPost(ids, '2026-12-28T09:30'); const l = linhas(g);
  igual(l.map(p => p.Quando), ['2026-12-28T09:30', '2026-12-28T09:30']); igual(l.map(p => ({ ...p, Quando: '', 'Mexido em': '' })), antes.map(p => ({ ...p, Quando: '', 'Mexido em': '' })));
  g.passar(60); g.passar(5); igual([g.saidos.length, g.face.length], [0, 0]);
});
caso('arrastar: se uma das redes não pode mais mudar, nenhuma muda', () => {
  const g = curiosa(), ids = ['curio-abc-123', 'curio-abc-123-fb']; g.cancelarPost(ids[1]); falha(() => g.remarcarPost(ids, '2026-12-28T09:30'), 'já está como cancelado'); igual(linhas(g).map(p => p.Quando), ['2026-12-24T19:00', '2026-12-24T19:00']);
  falha(() => g.remarcarPost([ids[0], 'sumiu-123'], '2026-12-28T09:30'), 'não está mais'); igual(linhas(g)[0].Quando, '2026-12-24T19:00'); falha(() => carregar({ props: DUAS }).remarcarPost(['x'], '2026-12-28T09:30'), 'não está mais');
});
caso('arrastar: dia passado, longe demais, lista estranha ou conta sem acesso são recusados', () => {
  const g = curiosa(), id = ['curio-abc-123']; falha(() => g.remarcarPost(id, '2026-12-01T09:30'), 'já passou'); falha(() => g.remarcarPost(id, '2027-12-01T09:30'), '90 dias'); falha(() => g.remarcarPost(id, 'amanhã'), 'Selecione a data e o horário do post');
  [[], 'curio-abc-123', null, ['a', 'b', 'c']].forEach(x => falha(() => g.remarcarPost(x, '2026-12-28T09:30'), 'Selecione o post')); igual(linhas(g)[0].Quando, '2026-12-24T19:00'); falha(() => carregar({ acesso: false }).remarcarPost(id, '2026-12-28T09:30'), 'não tem acesso');
});
caso('arrastar não confirma o preço: se a planilha mudou, o post para do mesmo jeito', () => {
  const g = agendado(); g.mudar('Valor (R$)', 26000); g.remarcarPost(['post-abc-123'], '2026-12-24T19:30'); g.passar(100); igual([g.saidos.length, g.post()['Situação']], [0, 'Falhou']); falha(() => g.remarcarPost(['post-abc-123'], '2026-12-28T09:30'), 'já está como falhou');
});
caso('arrastar um post que pode ter saído é recusado, e ele não sai duas vezes', () => {
  const g = curiosa({ pedido: { onde: ['facebook'] } }), id = ['curio-abc-123-fb']; g.perderFace = true; g.passar(60); igual(linhas(g)[0]['Situação'], 'Publicando');
  falha(() => g.remarcarPost(id, '2026-12-25T10:00'), 'O post está sendo publicado. Aguarde'); g.passar(30); igual([g.face.length, linhas(g)[0]['Situação']], [1, 'Publicado']); falha(() => g.remarcarPost(id, '2026-12-25T10:00'), 'já está como publicado');
});
caso('lista do calendário: até 200 posts, tudo o que está agendado, e a descrição só nos recentes', () => {
  const g = agendado(), cab = g.abas.Posts[0], velha = g.abas.Posts[1]; for (let i = 0; i < 230; i++) { const l = velha.slice(); l[cab.indexOf('ID')] = 'velho-' + i; l[cab.indexOf('Situação')] = 'Publicado'; g.abas.Posts.push(l); }
  const ps = g.listarPosts().posts; igual([ps.length, ps.filter(p => p.legenda).length, ps[200].id, !!ps[200].legenda], [201, 41, 'post-abc-123', true]);
});
caso('Facebook recusou: o Instagram sai igual, e o aviso diz o que fazer sem mostrar o token', () => {
  const g = curiosa({ fb: (m, c) => m === 'post' ? erro(190, 'expired') : null }); g.passar(60); g.passar(5); const l = linhas(g);
  igual([l[0]['Situação'], l[1]['Situação'], g.saidos.length], ['Publicado', 'Falhou', 1]); igual([/acesso ao Facebook expirou/.test(l[1].Aviso), JSON.stringify([l, g.registro]).includes('segredo')], [true, false]);
});
caso('Facebook: resposta perdida ao publicar não publica de novo, e as fotos já mandadas são aproveitadas', () => {
  const g = curiosa({ pedido: { onde: ['facebook'] } }); g.perderFace = true; g.passar(60); g.passar(30); g.passar(30); igual([g.face.length, g.soltas, linhas(g)[0]['Situação'], linhas(g)[0].Link], [1, 2, 'Publicado', 'https://www.facebook.com/77/posts/1']);
  let caiu = 0; const h = curiosa({ pedido: { onde: ['facebook'] }, fb: (m, c) => /feed/.test(c) && !caiu++ ? [500, { error: { message: 'x' } }] : null }); h.passar(60); h.passar(30); h.passar(30); igual([h.face.length, h.soltas], [1, 2]);
});
caso('Facebook: outro post da Página não é confundido com este ao tentar de novo', () => {
  let caiu = 0; const g = curiosa({ pedido: { onde: ['facebook'] }, fb: (m, c) => /feed/.test(c) && !caiu++ ? [500, { error: { message: 'x' } }] : null }); g.face.push({ message: 'Promoção de sábado', link: 'https://www.facebook.com/77/posts/0', attached_media: [{ media_fbid: 'z' }] });
  g.passar(60); g.passar(30); g.passar(30); igual([g.face.length, linhas(g)[0].Link], [2, 'https://www.facebook.com/77/posts/2']);
});
caso('Facebook: sem conseguir perguntar se saiu, não publica; reagendar o que já saiu é recusado', () => {
  let mudo = false; const g = curiosa({ pedido: { onde: ['facebook'] }, fb: (m, c) => mudo && /published_posts/.test(c) ? [500, {}] : null }); g.perderFace = true; g.passar(60); mudo = true; for (let i = 0; i < 6; i++) g.passar(30); igual([g.face.length, linhas(g)[0]['Situação']], [1, 'Falhou']);
  mudo = false; falha(() => g.corrigirPost('curio-abc-123-fb', { quando: '2027-01-10T10:00', legenda: 'outra' }), 'já foi publicado no Facebook'); igual(g.face.length, 1);
});
caso('Facebook: a mesma bike publicada de novo com o mesmo texto; se a primeira tentativa falha, o post antigo não conta como este', () => {
  let cai = false; const g = curiosa({ pedido: { onde: ['facebook'] }, fb: (m, c) => cai && /feed/.test(c) ? [500, { error: { message: 'x' } }] : null }); g.passar(60); igual([g.face.length, linhas(g)[0]['Situação']], [1, 'Publicado']);
  g.agendarPost({ ...CURIOSA, chave: 'curio-dois-456', onde: ['facebook'], quando: '2026-12-25T19:00' }); cai = true; g.passar(1440); igual([g.face.length, linhas(g)[1]['Situação']], [1, 'Publicando']);
  cai = false; g.passar(15); igual([g.face.length, linhas(g)[1]['Situação'], linhas(g)[1].Link], [2, 'Publicado', 'https://www.facebook.com/77/posts/2']);
  const h = curiosa({ pedido: { onde: ['facebook'] } }); h.passar(60); h.agendarPost({ ...CURIOSA, chave: 'curio-dois-456', onde: ['facebook'], quando: '2026-12-25T19:00' }); h.perderFace = true; h.passar(1440); h.passar(15); h.passar(15); igual([h.face.length, linhas(h)[1]['Situação']], [2, 'Publicado']);
});
caso('tocar de novo só cria a linha que faltou', () => { const g = curiosa({ pedido: { onde: ['instagram'] } }); g.agendarPost(CURIOSA); g.agendarPost(CURIOSA); igual(linhas(g).map(p => p.Onde), ['Instagram', 'Facebook']); igual(g.agendarPost(CURIOSA).repetido, true); });
caso('onde sai: rede desconhecida, vazia ou desligada é recusada e não deixa nada para trás; sem dizer, é o Instagram', () => {
  const g = carregar({ props: DUAS }); [[], ['orkut'], ['instagram', 'x'], 'instagram', null, ['instagram', 'instagram']].forEach(onde => falha(() => g.agendarPost({ ...CURIOSA, onde }), 'Selecione onde publicar'));
  falha(() => g.agendarPost({ ...CURIOSA, nome: ' ' }), 'pergunta da capa'); falha(() => g.agendarPost({ ...CURIOSA, curiosidade: false }), 'Selecione a bike'); falha(() => carregar().agendarPost(CURIOSA), 'FACEBOOK_TOKEN'); igual([Object.keys(g.guardadas).length, !!g.abas.Posts], [0, false]);
  g.agendarPost(PEDIDO); igual([linhas(g)[0].Onde, linhas(g)[0].Tipo], ['Instagram', 'Anúncio']);
});
caso('aba Posts da versão antiga: ganha as colunas novas no fim, e o que já estava agendado sai como antes', () => {
  const g = agendado({ props: DUAS }), i = g.abas.Posts[0].indexOf('Tipo'); g.abas.Posts.forEach(l => l.splice(i, 2)); igual(g.abas.Posts[0].includes('Onde'), false); igual([g.listarPosts().posts[0].rede, g.listarPosts().posts[0].curiosidade], ['instagram', false]);
  g.agendarPost(CURIOSA); igual(g.abas.Posts[0].slice(-2), ['Tipo', 'Onde']); g.passar(60); g.passar(5); g.passar(5); igual(linhas(g).map(p => p['Situação']), ['Publicado', 'Publicado', 'Publicado']); igual(g.face.length, 1);
});
caso('a tela sabe quais redes estão ligadas; só com o Facebook ligado a fila também anda', () => {
  igual(curiosa().listarPosts().posts.map(p => p.rede + p.curiosidade).sort(), ['facebooktrue', 'instagramtrue']); igual(carregar({ props: DUAS }).listarPosts().redes.map(r => [r.id, r.ligado]), [['instagram', true], ['facebook', true]]); igual(carregar({ props: { ...PROPS, FACEBOOK_TOKEN: 'x' } }).listarPosts().redes[1].ligado, false);
  const so = { ...DUAS }; delete so.INSTAGRAM_TOKEN; const g = carregar({ props: so }); g.agendarPost({ ...CURIOSA, onde: ['facebook'] }); g.passar(60); igual(g.face.length, 1);
});
caso('conferência diz se o Facebook está ligado, sem publicar', () => {
  const g = carregar({ props: DUAS }); g.testarInstagram(); igual([g.registro.some(l => /OK.*Página Cairo Special Bikes/.test(l)), g.face.length, g.soltas], [true, 0, 0]); const h = carregar(); h.testarInstagram(); igual(h.registro.some(l => /PULEI Facebook/.test(l)), true);
});
caso('textos prontos: com fonte, curtos, e só com desenho que o app sabe fazer', () => {
  const g = carregar(), html = fs.readFileSync(path.join(__dirname, 'Formulario.html'), 'utf8'), ids = new Set(), sabe = html.match(/var NOME_PECA = \{(.*?)\}/)[1].match(/\w+(?=:)/g); igual([...g.DESENHOS].sort(), [...sabe].sort()); igual(g.CURIOSIDADES.length, 23);
  g.CURIOSIDADES.forEach(c => { const ruim = []; if (ids.has(c.id)) ruim.push('id'); ids.add(c.id); if (!/^https:\/\/\S+$/.test(c.link) || !c.fonte || c.fonte.length > 40) ruim.push('fonte'); if (!/\?$/.test(c.titulo) || c.titulo.length > 60) ruim.push('titulo'); if (!html.includes('\n  ' + c.arte + ': {')) ruim.push('arte');
    if (!g.DESENHOS.includes(c.desenho) || c.telas.length < 1 || c.telas.length > 4) ruim.push('telas'); c.telas.forEach(t => { if (!g.DESENHOS.includes(t.desenho) || t.titulo.length > 24 || t.texto.length > 125 || /[!—]/.test(t.titulo + t.texto)) ruim.push(t.titulo); }); if (ruim.length) throw new Error(c.id + ': ' + ruim); });
});
caso('lista: marca o que já foi postado, menos o cancelado, e não chama a IA', () => {
  const g = curiosa(), da = id => g.listarCuriosidades().prontas.find(c => c.id === id); igual([da('corrente').postada, da('chuva').postada, g.listarCuriosidades().ia, g.pedidos.length], ['2026-12-24T19:00', '', true, 0]); g.cancelarPost('curio-abc-123'); g.cancelarPost('curio-abc-123-fb'); igual(da('corrente').postada, ''); g.agendarPost({ ...PEDIDO, nome: 'Corrente de bike estica?' }); igual(da('corrente').postada, ''); falha(() => carregar({ acesso: false }).listarCuriosidades(), 'não tem acesso');
});
caso('lista: trocar a pergunta da capa não faz o app esquecer que já postou; post que falhou não conta como postado', () => {
  const uma = carregar().CURIOSIDADES.find(c => c.id === 'pneu'), legenda = ['Pneu largo é mais lento?', ...uma.telas.map(t => t.texto), '#ciclismo'].join('\n\n');
  const g = curiosa({ pedido: { nome: 'Pneu largo é mais lento?', legenda } }), da = id => g.listarCuriosidades().prontas.find(c => c.id === id).postada; igual([da('pneu'), da('chuva'), da('corrente')], ['2026-12-24T19:00', '', '']);
  const outra = curiosa({ pedido: { nome: 'Outra pergunta', legenda: 'Texto que não tem nada das prontas.' } }); igual(outra.listarCuriosidades().prontas.filter(c => c.postada).length, 0);
  const cols = g.abas.Posts[0], muda = v => g.abas.Posts.slice(1).forEach((l, i) => { l[cols.indexOf('Situação')] = v[i]; }); muda(['Falhou', 'Falhou']); igual(da('pneu'), ''); muda(['Falhou', 'Publicado']); igual(da('pneu'), '2026-12-24T19:00');
  muda(['Publicado', 'Publicado']); g.abas.Posts[2][cols.indexOf('Quando')] = '2026-12-20T10:00'; igual(da('pneu'), '2026-12-24T19:00');        // a linha mais nova da aba não é a data mais nova
});
const escrita = o => ({ achou: true, assunto: 'Tremor', titulo: 'Por que treme?', desenho: 'bike', telas: [{ desenho: 'roda', titulo: 'A', texto: 'Um.' }, { desenho: 'nave', titulo: 'B', texto: 'Dois.' }], fonte_nome: 'Revista', fonte_link: 'http://www.Revista.com/a/?utm=1', ...o });
const busca = (o, achou = ['https://revista.com/a'], x) => ({ stop_reason: 'end_turn', content: [{ type: 'web_search_tool_result', content: achou.map(url => ({ type: 'web_search_result', url })) }, { type: 'text', text: 'Pesquisei e encontrei.' }, { type: 'text', text: JSON.stringify(escrita(o)) }], ...x });
caso('IA: pesquisa, devolve no formato, usa o endereço que veio da busca e troca desenho que não existe', () => {
  const g = carregar({ ia: () => busca() }), c = g.escreverCuriosidade('  tremor na   descida '), p = g.pedidos[0]; igual([c.link, c.fonte, c.telas.map(t => t.desenho), c.titulo], ['https://revista.com/a', 'Revista', ['roda', 'bike'], 'Por que treme?']);
  igual([p.tools[0].name, p.tools[0].max_uses, p.output_config.format.type, /tremor na descida$/.test(p.messages[0].content), g.pedidos.length], ['web_search', 2, 'json_schema', true, 1]);
});
caso('IA: o texto da curiosidade chega sem travessão', () => {
  const c = carregar({ ia: () => busca({ titulo: 'Corrente — por que estica?', telas: [{ desenho: 'corrente', titulo: 'Os elos — e os pinos', texto: 'O pino gasta de 0,5–0,75% — e o passo cresce.' }] }) }).escreverCuriosidade('corrente');
  igual([c.titulo, c.telas[0].titulo, c.telas[0].texto], ['Corrente, por que estica?', 'Os elos, e os pinos', 'O pino gasta de 0,5 a 0,75%, e o passo cresce.']);
});
caso('IA: fonte que não apareceu na busca, busca vazia ou com erro é recusada', () => {
  falha(() => carregar({ ia: () => busca({ fonte_link: 'https://revista.com/outra' }) }).escreverCuriosidade('tremor'), 'Texto descartado por citar uma fonte não verificada. Tente novamente'); falha(() => carregar({ ia: () => busca({}, []) }).escreverCuriosidade('tremor'), 'Texto descartado por citar uma fonte não verificada. Tente novamente'); falha(() => carregar({ ia: () => busca({ fonte_link: '' }, ['']) }).escreverCuriosidade('tremor'), 'fonte não verificada');
  falha(() => carregar({ ia: () => ({ stop_reason: 'end_turn', content: [{ type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'max_uses_exceeded' } }, { type: 'text', text: JSON.stringify(escrita()) }] }) }).escreverCuriosidade('tremor'), 'Texto descartado por citar uma fonte não verificada. Tente novamente'); falha(() => carregar({ ia: () => busca({ achou: false }) }).escreverCuriosidade('tremor'), 'Nenhuma fonte confiável encontrada. Tente outro assunto ou seja mais específico');
  falha(() => carregar({ ia: () => busca({ fonte_link: 'javascript:alert(1)' }, ['javascript:alert(1)']) }).escreverCuriosidade('tremor'), 'Texto descartado por citar uma fonte não verificada. Tente novamente');
});
caso('IA: pausa no meio continua de onde parou, somando as buscas; formato quebrado tenta mais uma vez', () => {
  const g = carregar({ ia: (p, i) => i === 1 ? { stop_reason: 'pause_turn', content: [{ type: 'web_search_tool_result', content: [{ url: 'https://revista.com/a' }] }] } : busca({}, []) }); igual(g.escreverCuriosidade('tremor').link, 'https://revista.com/a'); igual([g.pedidos.length, g.pedidos[1].messages.length, g.pedidos[1].messages[1].role], [2, 2, 'assistant']);
  const q = carregar({ ia: (p, i) => i === 1 ? { stop_reason: 'schema_enforcement_failed', content: [] } : busca() }); q.escreverCuriosidade('tremor'); igual([q.pedidos.length, q.pedidos[1].messages.length], [2, 1]); const s = carregar({ ia: () => ({ stop_reason: 'schema_enforcement_failed', content: [] }) }); falha(() => s.escreverCuriosidade('tremor'), 'interrompida'); igual(s.pedidos.length, 2);
  const e = carregar({ ia: () => ({ stop_reason: 'pause_turn', content: [] }) }); falha(() => e.escreverCuriosidade('tremor'), 'interrompida'); igual(e.pedidos.length, 4); falha(() => carregar({ ia: () => ({ stop_reason: 'refusal', content: [] }) }).escreverCuriosidade('tremor'), 'Não foi possível gerar este assunto. Tente outro');
});
caso('IA: assunto vazio e conta sem acesso não gastam crédito; texto vazio não passa', () => {
  const g = carregar({ ia: () => busca() }), s = carregar({ acesso: false, ia: () => busca() }); falha(() => g.escreverCuriosidade('  '), 'Informe o assunto'); falha(() => s.escreverCuriosidade('tremor'), 'não tem acesso'); igual([g.pedidos.length, s.pedidos.length], [0, 0]); falha(() => carregar({ ia: () => busca({ telas: [{ desenho: 'roda', titulo: 'A', texto: ' ' }] }) }).escreverCuriosidade('tremor'), 'incompleto');
});

const IDEIAS = [{ assunto: 'Guidão largo', pergunta: 'Qual a largura certa do guidão?' }, { assunto: 'Corrente', pergunta: 'A corrente da bike estica?' }, { assunto: 'Vela', pergunta: 'Dá para encerar a corrente em casa — e vale a pena?' }, { assunto: 'Guidão', pergunta: 'Qual é a largura certa do guidão?' }, { assunto: '', pergunta: 'Capacete tem data de validade?' }, { assunto: 'Nada', pergunta: ' ' }];
caso('sugestões: não repetem as prontas, as que já saíram nem elas mesmas, e ficam guardadas para todos', () => {
  const g = curiosa({ ia: () => ({ ideias: IDEIAS }), pedido: { nome: 'Capacete vence?' } }), n = g.sugerirAssuntos(['Bike de aço é ruim?']);
  igual(n, [{ assunto: 'Guidão largo', pergunta: 'Qual a largura certa do guidão?' }, { assunto: 'Vela', pergunta: 'Dá para encerar a corrente em casa, e vale a pena?' }, { assunto: 'Capacete tem data de validade?', pergunta: 'Capacete tem data de validade?' }]);
  const p = g.pedidos[0], t = p.messages[0].content; igual([!p.tools, p.output_config.format.type, /Mês: dezembro/.test(t), /Tarmac/.test(t), t.includes('Capacete vence?'), t.includes('Corrente de bike estica?'), t.includes('Bike de aço é ruim?'), /24\.?900|R\$/.test(t)], [true, 'json_schema', true, true, true, true, true, false]);
  igual([g.listarCuriosidades().ideias, g.pedidos.length], [n, 1]);
});
caso('sugestões: a que virou texto ou já foi postada sai da fila; cabem doze; fila estragada não derruba a tela', () => {
  const g = carregar({ props: DUAS, ia: p => p.tools ? busca({ titulo: 'Guidão largo ou estreito?' }) : { ideias: IDEIAS } }); g.sugerirAssuntos(); g.escreverCuriosidade('Qual a largura certa do guidão?'); igual(g.listarCuriosidades().ideias.map(i => i.assunto), ['Vela', 'Capacete tem data de validade?']);
  g.agendarPost({ ...CURIOSA, nome: 'Capacete tem data de validade?' }); igual(g.listarCuriosidades().ideias.map(i => i.assunto), ['Vela']);
  let k = 0; const peca = ['selim', 'pedal', 'aro', 'cubo', 'raio', 'garfo'], h = carregar({ ia: () => { k++; return { ideias: peca.map(x => ({ assunto: x, pergunta: x + ' ' + 'abcdef'[k] + 'xyz serve?' })) }; } }); h.sugerirAssuntos(); h.sugerirAssuntos(); h.sugerirAssuntos(); igual([h.listarCuriosidades().ideias.length, h.listarCuriosidades().ideias[0].pergunta], [12, 'selim dxyz serve?']);
  h.props.CURIOSIDADES_IDEIAS = '{quebrado'; igual(h.listarCuriosidades().ideias, []); h.props.CURIOSIDADES_IDEIAS = '{"a":1}'; igual(h.listarCuriosidades().ideias, []);
});
caso('sugestões: sem acesso, sem IA ou sem nada novo, diz o que houve', () => {
  const s = carregar({ acesso: false, ia: () => ({ ideias: IDEIAS }) }); falha(() => s.sugerirAssuntos(), 'não tem acesso'); igual(s.pedidos.length, 0); const n = carregar({ props: { ...PROPS, ANTHROPIC_API_KEY: '' } }); falha(() => n.sugerirAssuntos(), 'Ative a IA'); igual(n.pedidos.length, 0);
  const g = carregar({ ia: () => ({ ideias: [{ assunto: 'Pneu', pergunta: 'Pneu mais largo anda devagar?' }] }) }); falha(() => g.sugerirAssuntos(), 'Nenhuma sugestão nova. Tente novamente'); igual(g.listarCuriosidades().ideias, []);
});
caso('mesmo assunto com outras palavras de ligação é o mesmo; palavra em comum só não basta', () => {
  const g = carregar(); igual([['Por que a corrente estica?', 'Corrente de bike estica?'], ['Existe peso mínimo para bike de corrida?', 'Qual o peso mínimo da bike de corrida?'], ['Corrente de bike estica?', 'Quando trocar a corrente?'], ['Pneu mais largo anda mais devagar?', 'Qual a pressão certa do pneu largo?'], ['Aro 700 e aro 29 são do mesmo tamanho?', 'Qual aro escolher?']].map(x => g.mesmoAssunto_(...x)), [true, true, false, false, false]);
});

console.log((FACE ? 'login do Facebook: ' : 'login do Instagram: ') + (falhas ? '❌ ' + falhas + ' falha(s)' : '✅ todos passaram'));
if (!FACE) falhas += require('child_process').spawnSync(process.execPath, [__filename, 'facebook'], { stdio: 'inherit' }).status;
process.exit(falhas ? 1 : 0);
