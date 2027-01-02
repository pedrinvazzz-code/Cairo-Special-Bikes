// A meta do mês, a cópia de segurança, a ronda que vigia o publicador, o preço alterado num lugar só e o link do site
// para o cliente, contra o Google de mentira de teste_google.js. Rodar: node appsscript/teste_rotina.js
const { carregar, KIT, POST, CHAVES } = require('./teste_google.js');
let falhas = 0, total = 0;
function caso(nome, fn) { total++; try { fn(); if (process.argv[2] === '-v') console.log('  ✓ ' + nome); } catch (e) { falhas++; console.log('  ✗ ' + nome + ': ' + e.message); } }
function igual(a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('esperado ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); }
function falha(fn, trecho) { try { fn(); } catch (e) { if (!e.message.includes(trecho)) throw new Error('erro errado: ' + e.message); return e.message; } throw new Error('deveria ter recusado'); }
const HORA = 3600000, DIA = 24 * HORA;

// ------------------------------------------------------------------ meta do mês
caso('sem meta definida, a tela recebe zero e usa a média', () => igual(carregar().carregarOpcoes().meta, 0));
caso('meta salva vale para todos, e em branco volta à média', () => { const g = carregar(); igual(g.salvarMeta(180000), 180000); g.quem = 'outra@loja.com'; igual(g.carregarOpcoes().meta, 180000); igual(g.salvarMeta(''), 0); igual(g.carregarOpcoes().meta, 0); });
caso('meta torta é recusada e a de antes continua', () => { const g = carregar(); g.salvarMeta(90000); [0, 999, -5000, 1e8, 'abc', {}, [5000], NaN, Infinity].forEach(v => falha(() => g.salvarMeta(v), 'A meta precisa estar')); igual(g.carregarOpcoes().meta, 90000); });
caso('quem só vê a planilha não muda a meta', () => { const g = carregar(); g.soVe = true; falha(() => g.salvarMeta(90000), 'não pode editar'); igual(g.props.META_MES, undefined); });

// ------------------------------------------------------------------ cópia de segurança
const passar = (g, h) => { g.relogio += h * HORA; g.rondaDoApp(); };
const dados = (g, id) => Object.fromEntries(g.drive[id].abas.map(a => [a.nome, a.m]));
const cheias = m => m.map(l => l.map(v => v === undefined ? '' : v));
const ligado = o => { const g = carregar(o); g.ligarPublicador(); return g; };
caso('a primeira cópia não espera a madrugada, e leva todas as abas com os mesmos dados', () => {
  const g = ligado(); g.rondaDoApp(); const c = g.drive.copia1; igual(Object.keys(g.drive).length, 1); igual([c.nome, c.lingua, c.fuso], ['Cópia de segurança 28-12-2026, Cairo', 'pt_BR', require('./teste_fuso.js').PLANILHA]);
  igual(Object.keys(dados(g, 'copia1')).sort(), Object.keys(g.abas).sort()); for (const n in g.abas) igual(cheias(dados(g, 'copia1')[n]), cheias(g.abas[n]));
});
caso('uma por dia, depois das 2 h', () => {
  const g = ligado(), dias = []; for (let i = 0; i < 24 * 5; i++) { passar(g, 1); dias.push(Object.keys(g.drive).length); }
  igual(dias[119], 6); g.listarCopias().slice(0, 5).forEach(x => { if (!/T02:/.test(x.quando)) throw new Error(x.quando); });
});
caso('ficam as 30 últimas, e a mais antiga é regravada em vez de criar outro arquivo', () => {
  const g = ligado(); for (let i = 0; i < 40; i++) { g.abas['Consignações'][2][12] = 'dia ' + i; passar(g, 24); }
  igual(Object.keys(g.drive).length, 30); const xs = g.listarCopias(); igual(xs.length, 30); igual(new Set(xs.map(x => x.link)).size, 30); for (let i = 1; i < 30; i++) if (xs[i].quando >= xs[i - 1].quando) throw new Error('fora de ordem');
  const nova = g.drive[xs[0].link.split('/d/')[1]], velha = g.drive[xs[29].link.split('/d/')[1]]; igual([nova.abas.find(a => a.nome === 'Consignações').m[2][12], velha.abas.find(a => a.nome === 'Consignações').m[2][12]], ['dia 39', 'dia 10']);
  igual(nova.abas.map(a => a.nome).sort(), Object.keys(g.abas).sort());
});
caso('fórmula vira o valor que ela mostra, inclusive a que enche várias células', () => {
  const g = ligado(); g.abas.Resumo = [['Total', 'Lista', ''], [61400, 'a', 'x'], [3, 'b', ''], ['', 'c', 'y']]; g.tamanho.Resumo = { linhas: 100, colunas: 26 };
  g.formulas = { Resumo: { '1,0': "=SUM('Consignações'!H2:H)", '2,0': "=COUNTA('Consignações'!A2:A)", '1,1': '=ARRAYFORMULA(X!A1:A3)', '2,1': 1, '3,1': 1 } };
  g.rondaDoApp(); igual(dados(g, 'copia1').Resumo, g.abas.Resumo);
});
caso('cortada em qualquer ponto, a ronda seguinte termina a mesma cópia, sem arquivo sobrando nem cópia pela metade na lista', () => {
  const inteira = ligado(); const antes = inteira.passos || 0; inteira.rondaDoApp(); const n = inteira.passos - antes; igual(n > 8, true);
  for (let k = 1; k <= n; k++) for (const modo of ['antes', 'depois']) {
    const g = ligado(); g.morte = { em: (g.passos || 0) + k, modo }; try { g.rondaDoApp(); } catch (e) { /* caiu */ } g.morte = null; igual(g.listarCopias().length <= 1, true); if (Object.keys(g.drive).length > 1) throw new Error('sobrou');
    passar(g, 1); const xs = g.listarCopias(); igual(xs.length, 1); const c = g.drive[xs[0].link.split('/d/')[1]]; igual(c.abas.map(a => a.nome).sort(), Object.keys(g.abas).sort()); if (Object.keys(g.drive).length > 2) throw new Error('arquivos demais');
  }
});
caso('regravação cortada: a cópia pela metade não aparece na lista, e as outras 29 continuam', () => {
  const g = ligado(); for (let i = 0; i < 30; i++) passar(g, 24); g.relogio += DIA; g.morte = { em: g.passos + 6, modo: 'antes' }; try { g.rondaDoApp(); } catch (e) { /* caiu */ } g.morte = null;
  igual(g.listarCopias().length, 29); passar(g, 1); igual(g.listarCopias().length, 30); igual(Object.keys(g.drive).length, 30);
});
caso('arquivo que a pessoa apagou do Drive: cria outro e segue', () => { const g = ligado(); for (let i = 0; i < 30; i++) passar(g, 24); delete g.drive[g.listarCopias()[29].link.split('/d/')[1]]; passar(g, 24); igual([g.listarCopias().length, g.carregarOpcoes().copia.erro], [30, '']); g.listarCopias().forEach(x => igual(!!g.drive[x.link.split('/d/')[1]], true)); });
caso('Drive cheio: guarda o motivo, tenta de hora em hora e se recupera', () => {
  const g = ligado(); g.semDrive = true; g.rondaDoApp(); let c = g.carregarOpcoes().copia; igual([c.quantas, c.erro, c.atrasada], [0, 'Limite de armazenamento atingido', false]); g.semDrive = false; passar(g, 1); c = g.carregarOpcoes().copia; igual([c.quantas, c.erro, c.de], [1, '', 'cairo@loja.com']);
});
caso('lista de cópias estragada não derruba o app', () => { const g = ligado(); for (const x of ['{', 'null', '{"a":1}', '']) { g.props.COPIAS = x; g.carregarOpcoes(); igual(g.listarCopias(), []); } });
caso('a lista de 30 cabe na propriedade do Google', () => { const g = ligado(); g.props.COPIAS = JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ id: 'x'.repeat(44), q: '2026-12-28T02:0' + i % 10 }))); if (g.props.COPIAS.length > 9000) throw new Error(String(g.props.COPIAS.length)); });

// ------------------------------------------------------------------ a ronda
const nomes = g => g.acionadores.map(t => t.getHandlerFunction());
caso('quem já tinha o publicador e só colou os arquivos novos ganha a ronda sozinho, e uma só', () => { const g = carregar(); g.acionadores = [{ getHandlerFunction: () => 'publicarPosts' }]; g.publicarPosts(); g.rodada(); igual(nomes(g), ['publicarPosts', 'rondaDoApp']); g.relogio += 5 * HORA; g.publicarPosts(); igual(nomes(g), ['publicarPosts', 'rondaDoApp']); });
caso('a ronda não nasce na conta de quem não tem o publicador', () => { const g = carregar(); g.publicarPosts(); igual(nomes(g), []); });
caso('publicador parado: um e-mail, e só um', () => {
  const g = ligado(); g.publicarPosts(); g.rondaDoApp(); igual(g.emails.length, 0); for (let i = 0; i < 6; i++) passar(g, 1);
  igual(g.emails.length, 1); if (!/publicador está parado desde 28\/12 às 12:00/.test(g.emails[0].body)) throw new Error(g.emails[0].body); g.publicarPosts(); for (let i = 0; i < 3; i++) passar(g, 1); igual(g.emails.length, 2);
});
caso('publicador andando: a ronda não manda nada, para o e-mail não sair em dobro', () => { const g = ligado(); g.props.INSTAGRAM_FALHAS = '3'; for (let i = 0; i < 24; i++) { g.rodada(); if (i % 12 === 0) g.rondaDoApp(); } igual(g.emails.length, 1); });
caso('avisos desligados: nenhum e-mail', () => { const g = ligado(); g.salvarAvisos(false); g.publicarPosts(); for (let i = 0; i < 5; i++) passar(g, 1); igual(g.emails.length, 0); });
caso('cópia que falha há dois dias vira e-mail com o motivo', () => {
  const g = ligado(); g.semDrive = true; for (let i = 0; i < 50; i++) { g.relogio += HORA; g.publicarPosts(); g.rondaDoApp(); }
  igual(g.emails.length, 1); if (!/cópia de segurança da planilha não é feita desde que foi ativada\. Limite de armazenamento/.test(g.emails[0].body)) throw new Error(g.emails[0].body); igual(g.carregarOpcoes().copia.atrasada, true);
});
caso('acesso do Instagram que não renova três dias seguidos vira e-mail; renovou, zera', () => {
  const g = ligado({ props: { FACEBOOK_TOKEN: '' } }); g.responder = u => /refresh_access_token/.test(u) ? [400, { error: { code: 190, message: 'x' } }] : null; let em = 0;
  g.props.INSTAGRAM_RENOVADO = String(g.relogio - 8 * DIA);
  for (let i = 1; i <= 4; i++) { g.publicarPosts(); g.rondaDoApp(); if (g.emails.some(e => /não está sendo renovado/.test(e.body)) && !em) em = i; g.relogio += DIA + 60000; } igual(em, 3);
  g.responder = null; g.publicarPosts(); igual(g.props.INSTAGRAM_FALHAS, undefined);
});

// ------------------------------------------------------------------ preço num lugar só
const T = 'Trek Madone\nQuadro em carbono\nPor: R$ 31.500';
const comTudo = o => { const g = carregar(o); g.salvarTaxa({ canal: 'semexe', taxa: 10 }); g.salvarTaxa({ canal: 'olx', taxa: 0 }); g.salvarKit({ ...KIT, descricao: T }); return g; };
const agendar = (g, legenda = 'Trek Madone por R$ 31.500', n = 1, quando = '2026-12-28T20:30') => g.agendarPost({ ...POST, chave: 'post-abc-12' + n, legenda, quando });
const mudar = (g, valor, era = 31500) => { const q = g.preverPreco('102', valor); return g.mudarPreco({ id: '102', antes: era, depois: valor, vistos: Object.fromEntries(q.lugares.filter(l => l.preco).map(l => [l.canal, l.preco])) }); };
caso('muda na planilha, na descrição, nos dois posts, no site, no Mercado Livre e diz onde falta', () => {
  const g = comTudo(); agendar(g); g.criarNoSite({ id: '102', preco: 31500 }); const c = g.cotarMercadoLivre('102').tipos[0]; g.publicarNoMercadoLivre({ id: '102', tipo: c.tipo, preco: c.preco, atributos: { BRAND: 'Trek' } }); const sx = g.listarAnuncios().kits[0].canais.find(x => x.canal === 'semexe').preco; g.marcarAnuncio({ id: '102', canal: 'semexe', noAr: true, preco: sx });
  const q = g.preverPreco('102', 28900); igual(q.lugares.map(l => [l.canal, l.sozinho]).sort(), [['mercadolivre', true], ['semexe', false], ['site', true]]); igual([q.posts.length, q.descricao, q.antes], [2, 'troca', 31500]); igual(g.reg(102).valor, 31500);
  const r = mudar(g, 28900); igual(g.reg(102).valor, 28900); igual([r.posts, r.parados, r.descricao], [2, [], '']); igual(r.lugares.filter(l => l.erro), []);
  g.linhas('Posts').forEach(p => igual([p.Legenda, String(p.Valor), p['Situação']], ['Trek Madone por R$ 28.900', '28900', 'Agendado'])); igual(g.linhas('Kits')[0]['Descrição'], T.replace('31.500', '28.900'));
  const s = r.anuncios.kits[0].canais; igual(s.find(x => x.canal === 'site').anunciado, 28900); igual(s.find(x => x.canal === 'site').problema, ''); igual(s.find(x => x.canal === 'mercadolivre').problema, ''); igual(s.find(x => x.canal === 'semexe').problema !== '', true);
  igual(r.lugares.find(l => l.canal === 'semexe').preco, q.lugares.find(l => l.canal === 'semexe').preco);
});
caso('o post alterado sai na hora com o preço novo', () => { const g = comTudo(); agendar(g); mudar(g, 28900); g.relogio += 9 * HORA; for (let i = 0; i < 4; i++) g.rodada(); igual(g.linhas('Posts').map(p => p['Situação']), ['Publicado', 'Publicado']); });
caso('o Histórico registra uma vez, e repetir a mesma chamada não muda nada', () => { const g = comTudo(); agendar(g); mudar(g, 28900); const h = g.linhas('Histórico').length, r = g.mudarPreco({ id: '102', antes: 31500, depois: 28900, vistos: {} }); igual([r.posts, r.parados, g.linhas('Histórico').length], [2, [], h]); });
caso('resposta perdida no meio: chamar de novo termina o que faltou', () => {
  for (let k = 1; k < 40; k += 3) { const g = comTudo(); agendar(g); g.criarNoSite({ id: '102', preco: 31500 }); g.morte = { em: g.passos + k, modo: 'antes' }; try { mudar(g, 28900); } catch (e) { /* caiu */ } g.morte = null; g.props.x = ''; g.relogio += 60000;
    const r = g.mudarPreco({ id: '102', antes: 31500, depois: 28900, vistos: { site: 28900 } }); igual([g.reg(102).valor, r.posts, r.lugares.map(l => l.erro)], [28900, 2, ['']]); igual(r.anuncios.kits[0].canais.find(x => x.canal === 'site').anunciado, 28900); }
});
caso('outra pessoa mudou antes: recusa e não mexe em nada', () => { const g = comTudo(); agendar(g); g.corrigirRegistro({ id: '102', antes: { valor: 31500 }, depois: { valor: '30000' } }); falha(() => g.mudarPreco({ id: '102', antes: 31500, depois: 28900, vistos: {} }), 'alterado por outra pessoa'); igual([g.reg(102).valor, g.linhas('Posts')[0].Legenda], [30000, 'Trek Madone por R$ 31.500']); });
caso('site fora do ar: planilha e posts mudam, e o erro é do site', () => { const g = comTudo(); agendar(g); g.criarNoSite({ id: '102', preco: 31500 }); g.semRede = /myshopify/; const r = mudar(g, 28900); igual([g.reg(102).valor, r.posts, !!r.lugares[0].erro], [28900, 2, true]); });
caso('preço do lugar mudou depois da tela: aquele lugar é recusado, o resto segue', () => { const g = comTudo(); g.criarNoSite({ id: '102', preco: 31500 }); const r = g.mudarPreco({ id: '102', antes: 31500, depois: 28900, vistos: { site: 27000 } }); igual(!!r.lugares[0].erro, true); igual(Object.values(g.shopify ? g.shopify.produtos : {}).length < 2, true); });
caso('parcela na legenda e arte de promoção: o post fica como estava e volta na lista, sem sair com preço errado', () => {
  for (const l of ['Trek Madone por R$ 31.500 ou 10x de R$ 3.150', 'Promoção\nDe: R$35000\nPor: R$31500']) { const g = comTudo(); agendar(g, l); const q = g.preverPreco('102', 28900); igual(q.posts.every(p => p.motivo), true); const r = mudar(g, 28900); igual([r.posts, r.parados.length], [0, 2]); igual(g.linhas('Posts')[0].Legenda, l); g.relogio += 9 * HORA; for (let i = 0; i < 3; i++) g.rodada(); igual(g.linhas('Posts').some(p => p['Situação'] === 'Publicado'), false); }
});
caso('escreve o preço novo como estava o antigo', () => {
  const f = carregar().trocarPrecoNoTexto_; for (const [a, b] of [['R$ 31.500', 'R$ 28.900'], ['R$31500', 'R$28900'], ['r$ 31.500,00', 'r$ 28.900,00'], ['R$ 31500,00.', 'R$ 28900,00.'], ['R$ 31.500, à vista', 'R$ 28.900, à vista'], ['R$ 315', 'R$ 315'], ['R$ 131.500', 'R$ 131.500'], ['nota fiscal de R$ 31.500', null]]) { const r = f(a, 3150000, 2890000); if (b !== null) igual(r, b); }
  igual(f('R$ 31.500', 3150000, 2890050), 'R$ 28.900,50'); igual(f('R$ 890', 89000, 120000), 'R$ 1200'); igual(f('R$ 31.500', 3150000, 105000000), 'R$ 1.050.000');
});
caso('recusa valor torto, preço igual, bike vendida e quem só vê', () => {
  const g = comTudo(); ['', 'abc', 5, 2e6, -1].forEach(v => falha(() => g.preverPreco('102', v), '')); falha(() => g.preverPreco('102', 31500), 'já está com este preço'); falha(() => g.preverPreco('101', 20000), 'não está mais em estoque'); falha(() => g.mudarPreco({ id: '101', antes: 24900, depois: 20000 }), 'não está mais em estoque'); falha(() => g.preverPreco('999', 20000), 'não está mais na planilha');
  g.soVe = true; falha(() => g.preverPreco('102', 20000), 'não pode editar'); falha(() => g.mudarPreco({ id: '102', antes: 31500, depois: 28900 }), 'não pode editar'); igual(g.abas['Consignações'][2][7], 31500);
});
caso('bike sem anúncio nem post: muda a planilha e pronto', () => { const g = carregar(), q = g.preverPreco('103', 4500); igual([q.lugares, q.posts, q.descricao], [[], [], '']); const r = g.mudarPreco({ id: '103', antes: 5000, depois: 4500, vistos: {} }); igual([g.reg(103).valor, r.lugares, r.posts], [4500, [], 0]); });
caso('preço já corrigido na planilha: a previsão com o preço de antes mostra o que falta levar', () => { const g = comTudo(); agendar(g); g.corrigirRegistro({ id: '102', antes: { valor: 31500 }, depois: { valor: '28900' } }); const q = g.preverPreco('102', 28900, 31500); igual([q.posts.length, q.descricao], [2, 'troca']); igual(g.mudarPreco({ id: '102', antes: 31500, depois: 28900, vistos: {} }).posts, 2); });

// ------------------------------------------------------------------ link do site para o cliente
const P = (titulo, preco, handle, o = {}) => ({ id: 1, handle, title: titulo, variants: [{ price: String(preco) + '.00', available: true, ...o }], images: [] });
const link = (xs, id = '102') => { const g = carregar(); g.noSite = xs; return g.linkNoSite(id); };
const L = 'https://www.cairospecialbikes.com.br/products/trek-madone';
caso('acha a bike pelo nome e preço', () => igual(link([P('Trek Madone', 31500, 'trek-madone'), P('Tarmac SL7', 24900, 'tarmac')]).link.replace('https://cairo', 'https://www.cairo'), L));
caso('mesmo nome e outro preço: sem link, e diz o preço que está lá', () => igual(link([P('Trek Madone', 29900, 'trek-madone')]), { link: '', outro: 29900 }));
caso('duas iguais no site: sem link', () => igual(link([P('Trek Madone', 31500, 'a'), P('Trek Madone', 31500, 'b')]), { link: '', outro: 0 }));
caso('esgotada ou inexistente no site: sem link', () => { igual(link([P('Trek Madone', 31500, 'a', { available: false })]), { link: '', outro: 0 }); igual(link([]), { link: '', outro: 0 }); });
caso('publicada pelo app: usa o link do anúncio, sem procurar', () => { const g = comTudo(); g.criarNoSite({ id: '102', preco: 31500 }); g.porNoAr({ id: '102', canal: 'site', preco: 31500 }); const n = g.pedidos.length, a = g.linhas('Anúncios')[0]; if (a['Situação'] === 'No ar') { igual(g.linkNoSite('102').link, a.Link); igual(g.pedidos.length, n); } else throw new Error(a['Situação']); });
caso('bike vendida não tem link', () => falha(() => link([], '101'), 'não está mais em estoque'));

console.log(falhas ? falhas + ' de ' + total + ' falharam' : total + ' testes passaram');
process.exit(falhas ? 1 : 0);
