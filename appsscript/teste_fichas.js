// Testes do Fichas.gs: foto de cada bike, busca no site da loja, contato do dono, comprador e avisos por e-mail.
// Site, Supabase e e-mail são de mentira. Nomes e telefones são inventados. Rodar: node appsscript/teste_fichas.js
const fs = require('fs'), path = require('path'), { PLANILHA, PROJETO, formatDate, parseDate } = require('./teste_fuso.js');
const codigo = ['Formulario.gs', 'Agente.gs', 'Instagram.gs', 'Canais.gs', 'Curiosidades.gs', 'Contas.gs', 'Fichas.gs'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const FOTO = '/9j/' + 'A'.repeat(200), INICIO = Date.UTC(2026, 11, 24, 21, 0), PUB = 'https://x.supabase.co/storage/v1/object/public/posts/';
const PRODUTO = (title, price, available = true, n = 2) => ({ title, variants: [{ price: price + '.00', available }], images: Array.from({ length: n }, (_, i) => ({ src: 'https://cdn.shopify.com/s/files/' + title.replace(/\W+/g, '_') + '_' + i + '.jpg?v=1' })) });
const SITE_LOJA = [PRODUTO('Bicicleta Cannondale SystemSix Hi-Mod', 53900), PRODUTO('Bicicleta Seminova Trek Madone SL6', 31500, false), PRODUTO('Bicicleta road Merida Reacto 4000 Disc', 13900), PRODUTO('Bicicleta MTB Scott Spark 960', 17550), PRODUTO('Bicicleta MTB Scott Spark 960', 17550), PRODUTO('Sem foto', 100, true, 0)];

function carregar({ props = {}, acesso = true, site = SITE_LOJA, semMail = false } = {}) {
  const g = { relogio: INICIO, props: { SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_ANON_KEY: 'a', AGENTE_EMAIL: 'e', AGENTE_SENHA: 's', ...props }, cache: {}, log: [], idas: [], guardadas: {}, cartas: [], travas: 0, abas: {
    'Consignações': [['ID_Consignação', 'ID_Bike', 'ID_Componente', 'ID_Cliente', 'Tipo', 'Item / Produto', 'Proprietário', 'Valor (R$)', 'Loja', 'Status', 'Data Entrada', 'Data Saída', 'Observações'],
      [101, 11, '', 1, 'Bicicleta', 'Cannondale SystemSix', 'Beatriz Almeida', 53900, '', 'Em estoque', '2026-10-01', '', ''],
      [102, 12, '', 2, 'Bicicleta', 'Trek Madone SL6', 'Caio Barbosa', 31500, 'Física', 'Vendido', '2026-01-01', '2026-02-01', ''],
      [103, 13, '', 2, 'Bicicleta', 'Merida Reacto 4000', 'Caio Barbosa', 12900, '', 'Em estoque', '2026-10-01', '', ''],
      [104, 14, '', '', 'Bicicleta', 'Scott Spark 960', 'Beatriz Almeida', 17550, '', 'Em estoque', '2026-10-01', '', ''],
      [105, '', 21, 1, 'Componente/Acessório', 'Selim', 'Beatriz Almeida', 700, '', 'Em estoque', '2026-10-01', '', '']],
    'Bicicletas': [['ID_Bike', 'Nome/Descrição', 'Marca', 'Modelo', 'Categoria', 'Tamanho', 'Material', 'Ano', 'Status'], [11, 'x', 'Cannondale', '', 'Speed', 58, 'Carbono', 2021, 'Em estoque']],
    'Componentes': [['ID_Componente', 'Nome/Descrição', 'Marca', 'Categoria', 'Status']],
    'Proprietários': [['ID_Cliente', 'Nome', 'Contato', 'Cidade'], [1, 'Beatriz Almeida', "'34999990000", 'Uberlândia'], [2, 'Caio Barbosa', '', '']],
  } };
  class Relogio extends Date { constructor(...a) { a.length ? super(...a) : super(g.relogio); } static now() { return g.relogio; } }
  const aba = n => { const m = g.abas[n]; return { getLastRow: () => m.length, getLastColumn: () => Math.max(...m.map(r => r.length)), appendRow: r => m.push([...r]), setFrozenRows() {}, deleteRow: r => m.splice(r - 1, 1),
    getRange(r, c, nr = 1, nc = 1) { const o = {
      getValue: () => (m[r - 1] || [])[c - 1] ?? '', getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (m[r - 1 + i] || [])[c - 1 + j] ?? '')),
      setValue(v) { while (m.length < r) m.push([]); m[r - 1][c - 1] = v; return o; }, setValues(vs) { vs.forEach((l, i) => { if (l.length !== nc) throw new Error('largura'); l.forEach((v, j) => { while (m.length < r + i) m.push([]); m[r - 1 + i][c - 1 + j] = v; }); }); return o; }, setNumberFormat: () => o }; return o; } }; };
  const ss = { getName() { if (!acesso) throw new Error('sem permissão'); return 'x'; }, getUrl: () => '', getSpreadsheetTimeZone: () => PLANILHA, setSpreadsheetTimeZone() {}, getSheetByName: n => g.abas[n] ? aba(n) : null, insertSheet: n => { g.abas[n] = []; return aba(n); } };
  const R = (c, d) => ({ getResponseCode: () => c, getContentText: () => typeof d === 'string' ? d : JSON.stringify(d) });
  const rede = (u, op = {}) => {
    g.idas.push((op.method || 'get') + ' ' + u);
    if (/products\.json/.test(u)) { if (g.siteFora) return R(503, 'fora'); const p = Number(/page=(\d+)/.exec(u)[1]); return R(200, { products: site.slice((p - 1) * 250, p * 250) }); }
    if (/auth\/v1/.test(u)) return R(200, { access_token: 'JWT' });
    if (op.method === 'delete') { JSON.parse(op.payload).prefixes.forEach(k => delete g.guardadas[k]); return R(200, []); }
    if (/\/posts\//.test(u)) { if (g.semPasta) return R(400, { error: 'Bucket not found' }); g.guardadas[u.split('/posts/')[1]] = 1; if (g.aoGuardar) g.aoGuardar(); return R(200, {}); }
    throw new Error('ninguém devia chamar ' + u);
  };
  // a trava de verdade se solta na primeira vez que alguém a solta: pegar duas vezes é erro de quem escreveu
  const trava = { tryLock() { if (g.travas) throw new Error('trava pega duas vezes'); g.travas++; return true; }, releaseLock() { g.travas--; } };
  const guardaProps = { getProperty: k => g.props[k] || null, setProperty: (k, v) => { g.props[k] = v; }, deleteProperty: k => { delete g.props[k]; } };
  const ctx = {
    Date: Relogio, console: { warn: t => g.log.push(String(t)), log() {} }, Logger: { log() {} }, HtmlService: {}, ScriptApp: { getService: () => ({ getUrl: () => '' }), getProjectTriggers: () => [] },
    SpreadsheetApp: { getActive: () => ss, flush() {} }, LockService: { getDocumentLock: () => trava, getScriptLock: () => trava },
    PropertiesService: { getScriptProperties: () => guardaProps, getUserProperties: () => guardaProps },
    CacheService: { getScriptCache: () => ({ get: k => g.cache[k] || null, put: (k, v) => { g.cache[k] = v; }, remove: k => { delete g.cache[k]; } }) },
    Session: { getScriptTimeZone: () => PROJETO, getActiveUser: () => ({ getEmail: () => 'cairo@loja.com' }), getEffectiveUser: () => ({ getEmail: () => 'dona-do-acionador@loja.com' }) },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: m => { if (semMail) throw new Error('Authorization is required'); g.cartas.push(m); } },
    Utilities: { sleep() {}, base64Decode: x => x, formatDate, parseDate }, UrlFetchApp: { fetch: rede, fetchAll: rs => rs.map(r => rede(r.url, r)) }
  };
  Object.assign(g, new Function(...Object.keys(ctx), codigo + '\nreturn { carregarOpcoes, salvarFotosDaBike, tirarFotosDaBike, confirmarFotoDaBike, buscarFotosNoSite, fichaDaBike, salvarContatoDoDono, salvarCompradorDaBike, desfazerEntrada, registrarSaida, desfazerSaida, salvarAvisos, avisarPorEmail_, cuidarFichas_, publicarPosts, palavrasDoNome_, mesmoNome_, acharNoSite_, contatoValido_, abaPosts_, abaCanais_ };')(...Object.values(ctx)));
  g.linhas = n => (g.abas[n] || []).slice(1);
  g.post = (id, situacao, aviso = '') => { g.abaPosts_(true); const cab = g.abas.Posts[0], l = cab.map(() => ''); const p = (c, v) => { l[cab.indexOf(c)] = v; }; p('ID', id); p('Quando', '2026-12-24T18:00'); p('Bike', 'Trek Madone'); p('Situação', situacao); p('Aviso', aviso); g.abas.Posts.push(l); };
  return g;
}

let falhas = 0, total = 0;
function caso(nome, fn) { total++; try { fn(); if (process.argv[2] === '-v') console.log('  ✓ ' + nome); } catch (e) { falhas++; console.log('  ✗ ' + nome + ': ' + e.message); } }
function igual(a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('esperado ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); }
function falha(fn, trecho) { try { fn(); } catch (e) { if (!e.message.includes(trecho)) throw new Error('erro errado: ' + e.message); return e.message; } throw new Error('deveria ter recusado'); }
const CHAVE = 'abcd-1234', OUTRA = 'efgh-5678';

// --------------------------------------------------------------- foto da loja
caso('foto guardada vira a capa, no estoque e na ficha', () => { const g = carregar(), r = g.salvarFotosDaBike({ id: 101, chave: CHAVE, fotos: [FOTO, FOTO] }); igual(r.fotos, [PUB + 'item-101-abcd-1234/1.jpg', PUB + 'item-101-abcd-1234/2.jpg']); igual(g.carregarOpcoes().fotos, { 101: [r.fotos[0], 0] }); igual(g.fichaDaBike(101).fotos, r.fotos); });
caso('foto nova apaga a antiga da pasta', () => { const g = carregar(); g.salvarFotosDaBike({ id: 101, chave: CHAVE, fotos: [FOTO, FOTO] }); g.salvarFotosDaBike({ id: 101, chave: OUTRA, fotos: [FOTO] }); igual(Object.keys(g.guardadas), ['item-101-efgh-5678/1.jpg']); igual(g.linhas('Fotos').length, 1); });
caso('mandar a mesma foto de novo não duplica nem apaga', () => { const g = carregar(), f = { id: 101, chave: CHAVE, fotos: [FOTO] }; g.salvarFotosDaBike(f); g.salvarFotosDaBike(f); igual(Object.keys(g.guardadas), ['item-101-abcd-1234/1.jpg']); });
caso('se a pasta recusa, a planilha não aponta para foto que não existe', () => { const g = carregar(); g.semPasta = true; falha(() => g.salvarFotosDaBike({ id: 101, chave: CHAVE, fotos: [FOTO] }), 'posts.sql'); igual(g.linhas('Fotos'), []); });
caso('recusa bike que não existe, chave torta, lista vazia, foto demais e arquivo que não é jpeg', () => { const g = carregar(); falha(() => g.salvarFotosDaBike({ id: 999, chave: CHAVE, fotos: [FOTO] }), 'não está mais'); falha(() => g.salvarFotosDaBike({ id: 101, chave: '../x', fotos: [FOTO] }), 'Recarregue'); falha(() => g.salvarFotosDaBike({ id: 101, chave: CHAVE, fotos: [] }), 'Escolha'); falha(() => g.salvarFotosDaBike({ id: 101, chave: CHAVE, fotos: Array(9).fill(FOTO) }), 'até 8'); falha(() => g.salvarFotosDaBike({ id: 101, chave: CHAVE, fotos: ['<svg>'] }), 'inteira'); igual(g.guardadas, {}); });
caso('sem Supabase o estoque abre do mesmo jeito, sem foto', () => { const g = carregar({ props: { SUPABASE_URL: '' } }); g.abaCanais_('Kits', true); g.abas.Kits.push([101, 'kit-1', 'x', '', '', '', 2, 'não', '', '']); igual(g.carregarOpcoes().fotos, {}); igual(g.carregarOpcoes().registros.length, 5); });
caso('foto do anúncio serve quando a loja não pôs outra', () => { const g = carregar(); g.abaCanais_('Kits', true); g.abas.Kits.push([101, 'kit-1', 'x', '', '', '', 2, 'sim', '', '']); igual(g.carregarOpcoes().fotos[101], [PUB + 'kit-1/1.jpg', 0]); g.salvarFotosDaBike({ id: 101, chave: CHAVE, fotos: [FOTO] }); igual(g.carregarOpcoes().fotos[101][0], PUB + 'item-101-abcd-1234/1.jpg'); igual(g.fichaDaBike(101).fotos.length, 3); });

caso('entrada desfeita leva a foto junto: a próxima bike usa o mesmo número', () => { const g = carregar(); g.salvarFotosDaBike({ id: 105, chave: CHAVE, fotos: [FOTO] }); g.desfazerEntrada({ id: 105, idItem: 21, bike: false }); igual([g.linhas('Fotos'), g.guardadas], [[], {}]); });
caso('foto que termina de subir depois de desfeita a entrada não é gravada', () => { const g = carregar(), aba = g.abas['Consignações']; let n = 0; g.aoGuardar = () => { if (!n++) aba.pop(); }; falha(() => g.salvarFotosDaBike({ id: 105, chave: CHAVE, fotos: [FOTO] }), 'mudou na planilha'); igual(g.linhas('Fotos'), []); });

// ------------------------------------------------------------- fotos do site
caso('nome e preço iguais: entra sem pedir nada', () => { const g = carregar(), r = g.buscarFotosNoSite(); igual(r.fotos[101][1], 0); if (!/SystemSix/.test(r.fotos[101][0])) throw new Error(r.fotos[101][0]); });
caso('bike já vendida acha a foto mesmo com o anúncio esgotado', () => igual(carregar().buscarFotosNoSite().fotos[102][1], 0));
caso('só o nome bate: entra, mas pede conferência', () => { const g = carregar(), r = g.buscarFotosNoSite(); igual(r.fotos[103][1], 1); igual(g.fichaDaBike(103).conferir, true); g.confirmarFotoDaBike(103); igual(g.carregarOpcoes().fotos[103][1], 0); });
caso('duas iguais no site, com o mesmo preço: pede conferência', () => igual(carregar().buscarFotosNoSite().fotos[104][1], 1));
caso('duas bikes iguais no estoque e nenhuma com o preço: não arrisca', () => { const g = carregar(); g.abas['Consignações'].push([106, 15, '', 1, 'Bicicleta', 'Reacto 4000 Merida', 'Beatriz Almeida', 11000, '', 'Em estoque', '2026-10-01', '', '']); igual(g.buscarFotosNoSite().fotos[103], undefined); });
caso('nome de uma palavra só não serve para achar nada', () => { igual(carregar().buscarFotosNoSite().fotos[105], undefined); igual(carregar({ site: [PRODUTO('Selim', 700)] }).buscarFotosNoSite().achadas, 0); });
caso('modelo parecido não é o mesmo: SL6 não casa com SL7, nem 960 com 960 RC só pela marca', () => { const g = carregar(); igual(g.mesmoNome_(g.palavrasDoNome_('Trek Madone SL6'), g.palavrasDoNome_('Trek Madone SL7')), false); igual(g.mesmoNome_(g.palavrasDoNome_('Specialized Tarmac'), g.palavrasDoNome_('Bicicleta Specialized Roubaix')), false); });
caso('acento, maiúscula e palavra genérica não atrapalham o nome', () => igual(carregar().palavrasDoNome_('BICICLETA Seminova Cervélo P5 2024 Tam 54').sort(), ['54', 'cervelo', 'p5']));
caso('"não é essa" vale para sempre: a busca de amanhã não traz de volta', () => { const g = carregar(); g.buscarFotosNoSite(); g.tirarFotosDaBike(103); igual(g.carregarOpcoes().fotos[103], undefined); igual(g.buscarFotosNoSite().achadas, 0); igual(g.carregarOpcoes().fotos[103], undefined); });
caso('foto da loja nunca é trocada pela do site', () => { const g = carregar(); g.salvarFotosDaBike({ id: 101, chave: CHAVE, fotos: [FOTO] }); g.buscarFotosNoSite(); igual(g.fichaDaBike(101).origem, 'loja'); });
caso('site fora do ar: diz o que houve e não mexe na planilha', () => { const g = carregar(); g.siteFora = true; falha(() => g.buscarFotosNoSite(), 'não respondeu'); igual(g.linhas('Fotos'), []); });
caso('lê todas as páginas do site', () => { const muitas = Array.from({ length: 250 }, (_, i) => PRODUTO('Peça avulsa ' + i, 10)).concat(SITE_LOJA), g = carregar({ site: muitas }); igual(g.buscarFotosNoSite().fotos[101][1], 0); igual(g.idas.filter(x => /products/.test(x)).length, 2); });
caso('endereço estranho no site não chega à tela', () => { const p = PRODUTO('Bicicleta Cannondale SystemSix', 53900); p.images = [{ src: 'javascript:alert(1)' }, { src: 'https://a.b/"><script>' }]; igual(carregar({ site: [p] }).buscarFotosNoSite().achadas, 0); });

// ----------------------------------------------------------- dono e comprador
caso('a ficha traz o contato do dono, e o estoque não', () => { const g = carregar(); igual(g.fichaDaBike(101).dono, { id: '1', nome: 'Beatriz Almeida', contato: '34999990000', cidade: 'Uberlândia' }); if (JSON.stringify(g.carregarOpcoes()).includes('34999990000')) throw new Error('telefone na lista'); });
caso('linha antiga sem ID acha o dono pelo nome', () => igual(carregar().fichaDaBike(104).dono.id, '1'));
caso('guarda o telefone que faltava, limpo', () => { const g = carregar(); igual(g.salvarContatoDoDono('2', '+55 (34) 98888-7777'), '34988887777'); igual(g.fichaDaBike(103).dono.contato, '34988887777'); });
caso('telefone sem DDD ou com número a mais é recusado', () => { const g = carregar(); ['98888-7777', '1234567890123456', '', 'abc'].forEach(t => falha(() => g.salvarContatoDoDono('2', t), 'DDD')); falha(() => g.salvarContatoDoDono('77', '34988887777'), 'não está na aba'); });
caso('DDD 55 não é confundido com o código do país', () => { const g = carregar(); igual(g.contatoValido_('55999998888'), '55999998888'); igual(g.contatoValido_('5555999998888'), '55999998888'); });
const VENDA = { idCons: '101', status: 'Vendido', dataSaida: '2026-12-24', canal: 'Física', valor: 53900 };
caso('venda com comprador: vai para a aba própria, e a ficha mostra', () => { const g = carregar(); g.registrarSaida({ ...VENDA, compradorNome: 'Davi Prado', compradorContato: '34 97777-6666' }); igual(g.fichaDaBike(101).comprador, { nome: 'Davi Prado', contato: '34 97777-6666' }); if (JSON.stringify(g.abas['Consignações']).includes('Davi')) throw new Error('comprador na aba que o pipeline lê'); });
caso('venda sem comprador não cria aba nem linha', () => { const g = carregar(); g.registrarSaida(VENDA); igual(g.abas.Compradores, undefined); igual(g.fichaDaBike(101).comprador, null); });
caso('comprador anotado depois, pela ficha: só em bike vendida e com nome', () => { const g = carregar(); igual(g.salvarCompradorDaBike(102, ' Davi  Prado ', '34 97777-6666'), { nome: 'Davi Prado', contato: '34 97777-6666' }); igual(g.fichaDaBike(102).comprador.nome, 'Davi Prado'); falha(() => g.salvarCompradorDaBike(101, 'Davi', ''), 'não está vendida'); falha(() => g.salvarCompradorDaBike(102, ' ', '1'), 'Falta o nome'); });
caso('retirada ignora comprador que ficou no formulário', () => { const g = carregar(); g.registrarSaida({ ...VENDA, status: 'Retirado', canal: '', compradorNome: 'Davi' }); igual(g.abas.Compradores, undefined); });
caso('se o comprador não entra, a venda vale e a mensagem conta', () => { const g = carregar(); g.abas.Compradores = [['ID_Consignação', 'Nome errado']]; const m = g.registrarSaida({ ...VENDA, compradorNome: 'Davi' }); if (!/fechada.*comprador não foi guardado/.test(m)) throw new Error(m); igual(g.fichaDaBike.length, 1); igual(g.abas['Consignações'][1][9], 'Vendido'); });
caso('venda desfeita esquece o comprador', () => { const g = carregar(); g.registrarSaida({ ...VENDA, compradorNome: 'Davi', compradorContato: '1' }); g.desfazerSaida({ id: '101', status: 'Vendido', valor: 53900, loja: '', obs: '' }); igual(g.fichaDaBike(101).comprador, null); if (JSON.stringify(g.abas.Compradores).includes('Davi')) throw new Error('nome ficou'); });
caso('quem não tem acesso à planilha não vê ficha, não grava foto nem contato', () => { const g = carregar({ acesso: false }); [() => g.fichaDaBike(101), () => g.salvarFotosDaBike({ id: 101, chave: CHAVE, fotos: [FOTO] }), () => g.tirarFotosDaBike(101), () => g.buscarFotosNoSite(), () => g.salvarContatoDoDono('2', '34988887777'), () => g.salvarAvisos(false)].forEach(f => falha(f, 'acesso')); });

// ------------------------------------------------------------ avisos por e-mail
caso('post que falhou vira um e-mail só, para quem ligou o publicador', () => { const g = carregar(); g.post('a1', 'Falhou', 'Token vencido.'); g.avisarPorEmail_(); g.avisarPorEmail_(); igual(g.cartas.length, 1); igual(g.cartas[0].to, 'dona-do-acionador@loja.com'); if (!/Trek Madone.*Token vencido/.test(g.cartas[0].body)) throw new Error(g.cartas[0].body); });
caso('várias novidades na mesma rodada saem juntas', () => { const g = carregar(); g.post('a1', 'Falhou'); g.post('a2', 'Falhou'); g.avisarPorEmail_(); igual([g.cartas.length, /2 coisas/.test(g.cartas[0].subject)], [1, true]); });
caso('resolveu e falhou de novo: avisa de novo', () => { const g = carregar(); g.post('a1', 'Falhou'); g.avisarPorEmail_(); const c = g.abas.Posts[0].indexOf('Situação'); g.abas.Posts[1][c] = 'Agendado'; g.avisarPorEmail_(); g.abas.Posts[1][c] = 'Falhou'; g.avisarPorEmail_(); igual(g.cartas.length, 2); });
caso('vendeu no Mercado Livre: avisa para fechar e tirar dos outros lugares', () => { const g = carregar(); g.abaCanais_('Anúncios', true); g.abas['Anúncios'].push([101, 'mercadolivre', 'No ar', '', '', '', '', 'MLB1', '', 'VENDEU no Mercado Livre. Feche a bike no app e tire dos outros lugares.', '', '']); g.avisarPorEmail_(); if (!/Cannondale SystemSix.*VENDEU/.test(g.cartas[0].body)) throw new Error(g.cartas[0].body); });
caso('conta que caiu também avisa', () => { const g = carregar({ props: { ANTHROPIC_API_KEY: 'k', CONTA_ia: JSON.stringify({ erro: 'A chave foi recusada.' }) } }); g.avisarPorEmail_(); igual(g.cartas.length, 1); if (!/recusada/.test(g.cartas[0].body)) throw new Error(g.cartas[0].body); });
caso('avisos desligados: não manda, e ligar depois não despeja o que passou', () => { const g = carregar(); igual(g.salvarAvisos(false), false); g.post('a1', 'Falhou'); g.avisarPorEmail_(); igual(g.cartas, []); igual(g.salvarAvisos(true), true); g.avisarPorEmail_(); igual(g.cartas, []); });
caso('sem autorização para e-mail, o publicador segue e a busca de fotos também', () => { const g = carregar({ semMail: true }); g.post('a1', 'Falhou'); g.publicarPosts(); igual(g.linhas('Fotos').length, 4); if (!g.log.some(t => /Aviso por e-mail/.test(t))) throw new Error('sem registro'); });
caso('a busca no site roda uma vez por dia, não a cada cinco minutos', () => { const g = carregar(); g.cuidarFichas_(); g.relogio += 300000; g.cuidarFichas_(); igual(g.idas.filter(x => /products/.test(x)).length, 1); g.relogio += 86400000; g.cuidarFichas_(); igual(g.idas.filter(x => /products/.test(x)).length, 2); });
caso('site fora do ar não derruba o publicador nem insiste a cada rodada', () => { const g = carregar(); g.siteFora = true; g.publicarPosts(); g.publicarPosts(); igual(g.idas.filter(x => /products/.test(x)).length, 1); });

console.log('\n' + (falhas ? falhas + ' de ' + total + ' falharam' : total + ' testes passaram')); process.exit(falhas ? 1 : 0);
