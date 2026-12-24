// Testes do Instagram.gs com planilha, Instagram, Supabase e IA de mentira. Rodar: node appsscript/teste_instagram.js
const fs = require('fs'), path = require('path');
// os três arquivos juntos, como no projeto de verdade: nomes repetidos entre eles aparecem aqui
const codigo = ['Formulario.gs', 'Agente.gs', 'Instagram.gs'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const FOTO = '/9j/' + 'A'.repeat(200), INICIO = Date.UTC(2026, 11, 24, 21, 0);      // 18:00 em Brasília
const PROPS = { INSTAGRAM_TOKEN: 'segredo', ANTHROPIC_API_KEY: 'k', SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_ANON_KEY: 'a', AGENTE_EMAIL: 'e', AGENTE_SENHA: 's' };
const resposta = (cod, corpo) => ({ getResponseCode: () => cod, getContentText: () => typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
const erro = (code, message, cod = 400) => [cod, { error: { code, message } }];

function carregar({ props = PROPS, ia = () => ({}), acesso = true, ig = () => null, demora = 0, site = [] } = {}) {
  const g = { relogio: INICIO, props: { ...props }, cache: {}, guardadas: {}, conteineres: {}, saidos: [], chamadas: [], pedidos: [], registro: [], abas: {
    'Consignações': [['ID_Consignação', 'ID_Bike', 'Tipo', 'Item / Produto', 'Proprietário', 'Valor (R$)', 'Status'],
      [101, 11, 'Bicicleta', 'Tarmac SL7', 'Beatriz Almeida', 24900, 'Em estoque'], [102, 12, 'Bicicleta', 'Trek Madone', 'Caio Barbosa', 31500, 'Vendido'], [103, '', 'Componente', 'Roda Zipp', 'Caio Barbosa', 5000, 'Em estoque']],
    'Bicicletas': [['ID_Bike', 'Marca', 'Modelo', 'Categoria', 'Tamanho', 'Material', 'Ano'], [11, 'Specialized', 'S-Works', 'Speed', 54, 'Carbono', 2022], [12, 'Trek', '', 'Speed', 56, 'Carbono', 2021]],
  } };
  class Relogio extends Date { constructor(...a) { a.length ? super(...a) : super(g.relogio); } static now() { return g.relogio; } static [Symbol.hasInstance](x) { return Object.prototype.toString.call(x) === '[object Date]'; } }
  const aba = n => { const m = g.abas[n]; return {
    getLastRow: () => m.length, getLastColumn: () => Math.max(...m.map(r => r.length)), appendRow: r => m.push(r), setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) { const o = {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (m[r - 1 + i] || [])[c - 1 + j] ?? '')),
      setValue(v) { m[r - 1][c - 1] = v; return o; }, setValues(vs) { vs.forEach((l, i) => l.forEach((v, j) => { while (m.length < r + i) m.push([]); m[r - 1 + i][c - 1 + j] = v; })); return o; }, setNumberFormat: () => o }; return o; } }; };
  const ss = { getName() { if (!acesso) throw new Error('sem permissão'); return 'x'; }, getSheetByName: n => g.abas[n] ? aba(n) : null, insertSheet: n => { g.abas[n] = []; return aba(n); } };
  const instagram = (url, op) => {
    const c = url.replace(/^https:\/\/graph\.instagram\.com\/(v[\d.]+\/)?/, ''), d = op.payload ? JSON.parse(op.payload) : null, k = g.conteineres;
    g.chamadas.push(op.method + ' ' + c);
    const forcado = ig(op.method || 'get', c, d, g); if (forcado) return forcado;
    if (/^refresh/.test(c)) return { access_token: 'novo' };
    if (/^me\?/.test(c)) return '{"user_id":17841405822304914,"username":"loja"}';
    if (/^me\/media/.test(c)) return { data: g.saidos.map(s => ({ caption: s.legenda, permalink: s.link })) };
    if (/\/media$/.test(c)) { const id = 'c' + (Object.keys(k).length + 1); k[id] = { ...d, faltam: demora, status: '' }; return { id }; }
    if (/\/media_publish$/.test(c)) {
      const x = k[d.creation_id]; if (x.faltam > 0) return erro(9007, 'Media ID is not available');
      if (x.status === 'PUBLISHED') throw new Error('PUBLICOU DUAS VEZES');
      x.status = 'PUBLISHED'; g.saidos.unshift({ legenda: x.caption, link: 'https://www.instagram.com/p/' + d.creation_id, x });
      if (g.perderResposta) { g.perderResposta = false; throw new Error('Address unavailable'); }
      return { id: 'm1' };
    }
    if (/permalink/.test(c)) return { permalink: g.saidos[0].link };
    const x = k[c.split('?')[0]]; if (!x) return erro(100, 'Unsupported get request');
    return { status_code: x.status || (x.faltam-- > 0 ? 'IN_PROGRESS' : 'FINISHED') };
  };
  const rede = (url, op = {}) => {
    let r;
    if (/auth\/v1/.test(url)) r = { access_token: 't' };
    else if (/storage\/v1/.test(url)) {
      const nome = url.split('/posts/')[1];
      if (op.method === 'post') { if (g.semPasta) r = [400, { error: 'Bucket not found' }]; else if (g.guardadas[nome]) r = [400, { error: 'Duplicate' }]; else { g.guardadas[nome] = 1; r = {}; } }
      else { JSON.parse(op.payload).prefixes.forEach(n => delete g.guardadas[n]); r = []; r = [200, []]; }
    } else if (/suggest\.json/.test(url)) { g.busca = decodeURIComponent(url); if (!site) throw new Error('fora do ar'); r = { resources: { results: { products: site } } }; }
    else if (/instagram/.test(url)) r = instagram(url, op);
    else { const p = JSON.parse(op.payload); g.pedidos.push(p); r = ia(p, g.pedidos.length); if (!r.stop_reason) r = { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(r) }] }; }
    return Array.isArray(r) && typeof r[0] === 'number' ? resposta(r[0], r[1]) : resposta(200, r);
  };
  const p2 = x => String(x).padStart(2, '0');
  const ctx = {
    Date: Relogio, console: { warn: t => g.registro.push(String(t)), log() {} }, Logger: { log: (...a) => g.registro.push(a.join(' ')) }, HtmlService: {},
    SpreadsheetApp: { getActive: () => ss, flush() {} }, LockService: { getDocumentLock: () => ({ tryLock: () => { if (g.presa) throw new Error('trava dentro de trava'); g.presa = true; return true; }, releaseLock() { g.presa = false; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => g.props[k] || null, setProperty: (k, v) => { g.props[k] = v; } }), getUserProperties: () => ({ getProperty: () => null }) },
    CacheService: { getScriptCache: () => ({ get: k => g.cache[k] || null, put: (k, v) => { g.cache[k] = v; }, remove: k => { delete g.cache[k]; }, removeAll: ks => ks.forEach(k => delete g.cache[k]) }) },
    Session: { getScriptTimeZone: () => 'America/Sao_Paulo', getActiveUser: () => ({ getEmail: () => 'cairo@loja.com' }) },
    Utilities: { sleep: n => { g.relogio += n; }, base64Decode: x => x, formatDate: (d, z, f) => { const l = new Date(d.getTime() - 3 * 3600000), dia = l.getUTCFullYear() + '-' + p2(l.getUTCMonth() + 1) + '-' + p2(l.getUTCDate()); return /HH/.test(f) ? dia + 'T' + p2(l.getUTCHours()) + ':' + p2(l.getUTCMinutes()) : dia; } },
    UrlFetchApp: { fetch: rede, fetchAll: rs => rs.map(r => rede(r.url, r)) },
  };
  Object.assign(g, new Function(...Object.keys(ctx), codigo + '\nreturn { agendarPost, corrigirPost, cancelarPost, listarPosts, publicarPosts, lerFotos, testarInstagram };')(...Object.values(ctx)));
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
caso('agendar cria a aba, guarda as fotos e não publica antes da hora', () => {
  const g = agendado(); g.passar(55); igual([g.post()['Situação'], g.saidos.length, Object.keys(g.guardadas).length, g.post().Quem], ['Agendado', 0, 3, 'cairo@loja.com']);
  g.passar(5); const p = g.post(); igual([p['Situação'], p.Link, g.saidos.length, p.Aviso], ['Publicado', 'https://www.instagram.com/p/c4', 1, '']);
  const x = g.saidos[0].x; igual([x.media_type, x.children, x.caption], ['CAROUSEL', 'c1,c2,c3', PEDIDO.legenda]);
  igual([g.conteineres.c1.is_carousel_item, g.conteineres.c1.image_url], [true, 'https://x.supabase.co/storage/v1/object/public/posts/post-abc-123/1.jpg']);
  igual(Object.keys(g.guardadas), ['post-abc-123/1.jpg']); igual(g.chamadas.some(c => /17841405822304914\/media_publish/.test(c)), true);
});
caso('uma foto só vai como post simples', () => { const g = agendado({ pedido: { fotos: [FOTO] } }); g.passar(60); igual([g.saidos.length, g.saidos[0].x.media_type, g.saidos[0].x.caption], [1, undefined, PEDIDO.legenda]); });
caso('tocar em agendar duas vezes cria um post só', () => { const g = agendado(); g.agendarPost(PEDIDO); igual(g.abas.Posts.length, 2); });
caso('pedido errado é recusado e não deixa nada para trás', () => {
  const g = carregar(), nega = (o, t) => falha(() => g.agendarPost({ ...PEDIDO, ...o }), t);
  nega({ chave: '../x' }, 'Recarregue'); nega({ quando: 'amanhã' }, 'dia e a hora'); nega({ quando: '2026-12-24T16:30' }, 'já passou'); nega({ quando: '2027-06-01T10:00' }, '90 dias');
  nega({ legenda: 'x'.repeat(2201) }, 'longa demais'); nega({ legenda: '#a '.repeat(31) }, '30 hashtags'); nega({ legenda: ' ' }, 'Falta a descrição');
  nega({ fotos: [] }, 'Escolha as fotos'); nega({ fotos: Array(11).fill(FOTO) }, 'até 10'); nega({ fotos: ['iVBOR'] }, 'não chegou inteira'); nega({ id: '102' }, 'não está mais em estoque'); nega({ id: '999' }, 'Escolha a bike');
  igual([g.abas.Posts, Object.keys(g.guardadas).length], [undefined, 0]);
  falha(() => { const s = carregar({ acesso: false }); s.agendarPost(PEDIDO); }, 'não tem acesso'); falha(() => carregar({ props: {} }).agendarPost(PEDIDO), 'INSTAGRAM_TOKEN');
  const b = carregar(); b.semPasta = true; falha(() => b.agendarPost(PEDIDO), 'posts.sql');
});
caso('legenda que começa com @ ou = volta igual, e data que virou data também', () => {
  const g = agendado({ pedido: { legenda: '@cairo olha essa' } }); igual(g.listarPosts().posts[0].legenda, '@cairo olha essa');
  g.abas.Posts[1][1] = new Date(Date.UTC(2026, 11, 24, 22, 0)); igual(g.listarPosts().posts[0].quando, '2026-12-24T19:00'); g.passar(60); igual(g.saidos[0].legenda, '@cairo olha essa');
});

// ----------------------------------------------------- nunca sair duas vezes
caso('resposta perdida ao publicar: descobre que saiu e não repete', () => {
  const g = agendado(); g.perderResposta = true; g.passar(60); igual([g.post()['Situação'], g.saidos.length], ['Publicando', 1]);
  g.passar(5); igual(g.post()['Situação'], 'Publicando'); g.passar(10); igual([g.post()['Situação'], g.saidos.length, g.post().Link], ['Publicado', 1, g.saidos[0].link]);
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
  falha(() => g.corrigirPost(PEDIDO.chave, { quando: '2026-12-26T18:00', legenda: 'nova' }), 'já tinha saído'); igual([g.post()['Situação'], g.saidos.length], ['Publicado', 1]);
});

// ------------------------------------------------------------ quando dá errado
caso('Instagram demorando a baixar as fotos: espera em vez de falhar', () => { const g = agendado({ demora: 3 }); g.passar(60); igual([g.post()['Situação'], g.saidos.length], ['Publicado', 1]); });
caso('demora sem fim: tenta 4 vezes, desiste e diz por quê', () => {
  const g = agendado({ demora: 1e9 }); for (let i = 0; i < 12; i++) g.passar(i ? 11 : 60); igual([g.post()['Situação'], g.saidos.length, String(g.post().Tentativas), /demorou/.test(g.post().Aviso)], ['Falhou', 0, '4', true]);
});
caso('foto recusada monta tudo de novo na tentativa seguinte', () => {
  let n = 0; const g = agendado({ pedido: { fotos: [FOTO] }, ig: (m, c) => /status_code/.test(c) && ++n === 1 ? { status_code: 'ERROR' } : null }); g.passar(60); igual(g.post()['Contêiner'], ''); g.passar(15); igual([g.post()['Situação'], g.saidos.length], ['Publicado', 1]);
});
caso('token vencido ou sem permissão: falha na hora, com o que fazer, sem mostrar o token', () => {
  for (const [c, t] of [[190, 'token novo'], [10, 'permissão']]) { const g = agendado({ ig: (m, x) => /\/media$/.test(x) ? erro(c, 'x') : null }); g.passar(60); igual([g.post()['Situação'], g.post().Aviso.includes(t), /segredo/.test(g.registro.join())], ['Falhou', true, false]); }
});
caso('bike vendida antes da hora não é anunciada, e as fotos saem do ar', () => { const g = agendado(); g.mudar('Status', 'Vendido'); g.passar(60); igual([g.post()['Situação'], g.saidos.length, Object.keys(g.guardadas).length], ['Cancelado', 0, 0]); });
caso('valor mudou na planilha: não sai com o preço velho, e sai depois de conferido', () => {
  const g = agendado(); g.mudar('Valor (R$)', 23000); g.passar(60); igual([g.post()['Situação'], /valor/.test(g.post().Aviso), g.saidos.length], ['Falhou', true, 0]);
  g.corrigirPost(PEDIDO.chave, { quando: '2026-12-24T20:00', legenda: 'R$ 23.000' }); g.passar(60); igual([g.post()['Situação'], g.saidos[0].legenda], ['Publicado', 'R$ 23.000']);
});
caso('acionador parado por mais de um dia: o post não sai fora de hora', () => { const g = agendado(); g.passar(60 + 1445); igual([g.post()['Situação'], g.saidos.length], ['Falhou', 0]); });
caso('dois posts na mesma hora saem os dois, cada um uma vez', () => { const g = agendado(); g.agendarPost({ ...PEDIDO, chave: 'post-def-456', legenda: 'outra' }); g.passar(60); igual([g.post(0)['Situação'], g.post(1)['Situação'], g.saidos.length], ['Publicado', 'Publicado', 2]); });
caso('cancelar tira da fila e apaga as fotos; o que já saiu não volta', () => {
  const g = agendado(); g.cancelarPost(PEDIDO.chave); g.passar(60); igual([g.saidos.length, Object.keys(g.guardadas).length, g.listarPosts().posts[0].capa], [0, 0, '']); falha(() => g.cancelarPost(PEDIDO.chave), 'cancelado');
  const h = agendado(); h.passar(60); falha(() => h.cancelarPost(PEDIDO.chave), 'publicado'); falha(() => h.cancelarPost('nada'), 'não está mais');
});
caso('linhas da aba fora de ordem: cada mudança acha o seu post', () => { const g = agendado(); g.agendarPost({ ...PEDIDO, chave: 'post-def-456', quando: '2026-12-30T10:00' }); g.abas.Posts.splice(1, 2, g.abas.Posts[2], g.abas.Posts[1]); g.passar(60); igual([g.post(0)['Situação'], g.post(1)['Situação']], ['Agendado', 'Publicado']); });

// ------------------------------------------------------------- token e relógio
caso('token é renovado toda semana, e falha na renovação não derruba nada', () => {
  const g = carregar(); g.publicarPosts(); igual(g.props.INSTAGRAM_TOKEN, 'segredo'); g.passar(3 * 1440); igual(g.props.INSTAGRAM_TOKEN, 'novo'); const n = g.chamadas.length; g.passar(1440); igual(g.chamadas.length, n);
  const f = carregar({ ig: (m, c) => /^refresh/.test(c) ? erro(190, 'x') : null }); f.publicarPosts(); f.passar(3 * 1440); igual([f.props.INSTAGRAM_TOKEN, /segredo/.test(f.registro.join())], ['segredo', false]);
});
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
caso('fotos: sem acesso ou arquivo estranho não gasta crédito; formato quebrado tenta mais uma vez', () => {
  const s = carregar({ acesso: false }); falha(() => s.lerFotos({ fotos: [FOTO] }), 'não tem acesso'); const g = carregar(); [undefined, {}, { texto: ' ' }, { fotos: ['/9j/<x>'] }, { texto: 'Tarmac', fotos: ['<x>'] }].forEach(f => falha(() => g.lerFotos(f), '')); igual(s.pedidos.length + g.pedidos.length, 0);
  const q = carregar({ ia: (p, i) => i === 1 ? { stop_reason: 'schema_enforcement_failed', content: [] } : lido() }); igual([q.lerFotos({ fotos: [FOTO] }).item, q.pedidos.length], ['101', 2]);
  falha(() => carregar({ ia: () => ({ stop_reason: 'max_tokens', content: [] }) }).lerFotos({ fotos: [FOTO] }), 'parou no meio');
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

console.log(falhas ? '\n❌ ' + falhas + ' falha(s)' : '\n✅ todos passaram');
process.exit(falhas ? 1 : 0);
