/**
 * Cairo Special Bikes — a ficha de cada bike: foto, contato do dono, comprador e avisos por e-mail.
 *
 * DE ONDE VEM A FOTO, NESTA ORDEM
 *   1. a que a loja tirou, na entrada ou na ficha da bike
 *   2. a do anúncio que o app já montou (aba Kits)
 *   3. a do site da loja, achada pelo nome e pelo preço
 * Sem nenhuma das três, a tela mostra um desenho do tipo do item e diz que é só ilustração.
 *
 * O QUE NÃO PODE ACONTECER
 *   foto de outra bike       nome E preço precisam bater. Bateu só o nome, a foto entra com um
 *                            pedido de conferência, e a pessoa diz se é ela
 *   telefone à toa na tela   o contato do dono e o do comprador só são lidos quando alguém abre a
 *                            ficha ou a tela Clientes. A lista do estoque não leva telefone de ninguém
 *   dado pessoal no banco    o comprador fica na aba Compradores, que o pipeline não lê
 */

var VERSAO_FICHAS = '5.9.0';            // a mesma em todos os arquivos do app (ver partesVelhas_, em Formulario.gs)

var ABA_FOTOS = 'Fotos', ABA_COMPRADORES = 'Compradores';       // as colunas estão em COLUNAS_CANAIS, no Canais.gs
var FICHA_FOTOS_MAX = 8, FOTOS_POR_BIKE = 12;        // por envio e no total
var ESCOLHIDAS = 'escolhidas';                         // Origem de quem já tirou uma foto ou trocou a capa


// ----------------------------------------------------------------- as fotos

function ehDaBike_(id) { return function (l) { return l['ID_Consignação'] === String(id); }; }
function enderecoBom_(u) { return /^https:\/\/[^\s"'<>\\]+$/.test(u || ''); }

/** O que a tela precisa para desenhar o estoque: { id: [endereço da capa, 1 se falta conferir] }. */
function fotosDaLoja_() {
  var r = {};
  lerAba_(ABA_KITS).forEach(function (k) { var f = Number(k['Fotos']) > 0 && fotosDoKit_(k); if (f && f.fotos.length) r[k['ID_Consignação']] = [f.fotos[0], 0]; });
  lerAba_(ABA_FOTOS).forEach(function (l) {
    if (enderecoBom_(l['Foto'])) r[l['ID_Consignação']] = [l['Foto'], l['Conferir'] ? 1 : 0];
    else if (l['Origem'] === ESCOLHIDAS) delete r[l['ID_Consignação']];
  });
  return r;
}
/** As fotos anotadas numa linha da aba, a capa primeiro. */
function enderecos_(l) { return l ? [l['Foto']].concat(l['Mais'].split(' ')).filter(enderecoBom_) : []; }
/** Todas as fotos de uma bike, a capa primeiro. As do anúncio entram no fim, até alguém tirar uma ou trocar a capa: daí vale só a lista da aba. */
function fotosDaBike_(id) {
  var l = lerAba_(ABA_FOTOS).filter(ehDaBike_(id))[0], k = lerAba_(ABA_KITS).filter(ehDaBike_(id))[0], xs = enderecos_(l);
  if (k && Number(k['Fotos']) > 0 && !(l && l['Origem'] === ESCOLHIDAS)) xs = xs.concat(fotosDoKit_(k).fotos);
  return { fotos: xs.filter(function (u, i) { return enderecoBom_(u) && xs.indexOf(u) === i; }).slice(0, FOTOS_POR_BIKE), conferir: !!(l && l['Foto'] && l['Conferir']), origem: l && l['Foto'] ? l['Origem'] : '' };
}
/** Só apaga o que subiu pela ficha: as do anúncio ainda estão no anúncio, e as do site são do site. */
function apagarSoltas_(urls) {
  apagarArquivos_(urls.map(function (u) { var p = /\/posts\/(item-[\w-]+\/\d+\.jpg)$/.exec(u); return p && p[1]; }).filter(Boolean));
}
/** Campos da linha para uma lista de fotos. */
function linhaDeFotos_(linha, xs, origem) { linha['Foto'] = xs[0] || ''; linha['Mais'] = xs.slice(1).join(' '); linha['Origem'] = origem; linha['Conferir'] = ''; }

/** f: { id, chave, fotos: [jpeg em base64, já reduzido no aparelho] }. Somam às que já estão lá; as do site ficam depois, ou saem se ninguém confirmou que são desta bike. */
function salvarFotosDaBike(f) {
  exigirEdicao_();
  var chave = String((f && f.chave) || ''), item = f && itemDoPost_(f.id);
  if (!/^[a-z0-9-]{8,60}$/.test(chave)) throw new Error('Recarregue o app e tente novamente.');
  if (!item) throw new Error('Esta bike não está mais na planilha.');
  if (!Array.isArray(f.fotos) || !f.fotos.length) throw new Error('Selecione uma foto.');
  if (f.fotos.length > FICHA_FOTOS_MAX) throw new Error('São até ' + FICHA_FOTOS_MAX + ' fotos por vez.');
  var fotos = conferirFotos_(f.fotos), pasta = 'item-' + item.id.replace(/[^\w-]/g, '') + '-' + chave, base = pastaFotos_() + 'public/posts/' + pasta + '/';
  var antes = enderecos_(lerAba_(ABA_FOTOS).filter(ehDaBike_(item.id))[0]);
  if (antes.some(function (u) { return u.indexOf(base) === 0; })) return fotosDaBike_(item.id);        // as mesmas fotos, mandadas de novo
  var urls = fotos.map(function (x, i) { return base + (i + 1) + '.jpg'; }), linha = { 'ID_Consignação': item.id };
  vigiarPastas_([[pasta, fotos.length]]);
  guardarFotos_(pasta, fotos);
  try {
    gravarNaAba_(ABA_FOTOS, ehDaBike_(item.id), linha, function (l) {
      var agora = itemDoPost_(item.id), velhas = enderecos_(l), site = l && l['Origem'] === 'site';        // a entrada pode ter sido desfeita enquanto a foto subia
      if (!agora || agora.item !== item.item) throw new Error('Esta bike foi alterada na planilha. Atualize e tente novamente.');
      var todas = !site ? velhas.concat(urls) : l['Conferir'] ? urls : urls.concat(velhas);
      if (todas.length > FOTOS_POR_BIKE) throw new Error('Cabem ' + FOTOS_POR_BIKE + ' fotos por bike. Remova uma foto para adicionar outra.');
      linhaDeFotos_(linha, todas, l && l['Origem'] === ESCOLHIDAS ? ESCOLHIDAS : 'loja');
    });
  } catch (e) {
    // só some a foto para a qual nenhuma linha aponta: o Google às vezes grava e mesmo assim devolve erro
    try { var ficou = enderecos_(lerAba_(ABA_FOTOS).filter(ehDaBike_(item.id))[0]); apagarSoltas_(urls.filter(function (u) { return ficou.indexOf(u) < 0; })); } catch (e2) { console.warn('Fotos soltas: ' + e2.message); }
    throw e;
  }
  return fotosDaBike_(item.id);
}
/** Entrada desfeita: a linha some, e as fotos dela também. */
function esquecerFotos_(id) {
  var trava = travar_(), l;
  try {
    l = lerAba_(ABA_FOTOS).filter(ehDaBike_(id))[0];
    if (l) abaCanais_(ABA_FOTOS).deleteRow(l.linha);
  } finally {
    soltar_(trava);
  }
  apagarSoltas_(enderecos_(l));
}
/** Muda a lista de uma bike com a planilha travada: dois aparelhos podem mexer nas fotos ao mesmo tempo. */
/**
 * Bike com lista própria de fotos que ganha um anúncio: entram na ficha só as fotos que ela ainda não tinha
 * (as que foram da ficha para o anúncio não aparecem duas vezes), e o que apontava para o anúncio antigo
 * passa a apontar para o novo, ou sai junto com a foto.
 */
function fotosDoAnuncioNaFicha_(id, ficha, velhas, novas, vindas, giradas) {
  giradas = giradas || [];
  try {
    var l = lerAba_(ABA_FOTOS).filter(ehDaBike_(id))[0], linha = { 'ID_Consignação': String(id) };
    if (!l || l['Conferir'] || (!l['Foto'] && l['Origem'] !== ESCOLHIDAS)) return true;       // sem lista própria, a ficha já mostra as do anúncio
    var xs = ficha.map(function (u) { var g = giradas.indexOf(u); return g >= 0 ? novas[g] : velhas.indexOf(u) < 0 ? u : novas[vindas.indexOf(u)]; }).filter(Boolean);
    novas.forEach(function (u, i) { if (!vindas[i] && xs.indexOf(u) < 0) xs.push(u); });
    linhaDeFotos_(linha, xs.slice(0, FOTOS_POR_BIKE), ESCOLHIDAS);
    gravarNaAba_(ABA_FOTOS, ehDaBike_(id), linha);
    return true;
  } catch (e) { console.warn('Fotos da ficha: ' + e.message); return false; }       // o anúncio foi guardado; foto repetida na ficha se tira por lá
}
function mudarFotos_(id, mudar) {
  exigirAcesso_();
  if (!itemDoPost_(id)) throw new Error('Esta bike não está mais na planilha.');
  var linha = { 'ID_Consignação': String(id) };
  gravarNaAba_(ABA_FOTOS, ehDaBike_(id), linha, function () { linhaDeFotos_(linha, mudar(fotosDaBike_(id).fotos), ESCOLHIDAS); });
}
/** Com `endereco`, tira aquela foto. Sem, é o "não é essa" da foto do site: a linha fica, marcada, para a busca não trazer a mesma amanhã. */
function tirarFotosDaBike(id, endereco) {
  exigirEdicao_();
  if (!itemDoPost_(id)) throw new Error('Esta bike não está mais na planilha.');
  if (!endereco) {
    apagarSoltas_(enderecos_(gravarNaAba_(ABA_FOTOS, ehDaBike_(id), { 'ID_Consignação': String(id), 'Foto': '', 'Mais': '', 'Origem': 'nenhuma', 'Conferir': '' })));
  } else if (fotosDaBike_(id).fotos.indexOf(endereco) >= 0) {        // outro aparelho pode ter tirado antes
    mudarFotos_(id, function (xs) { return xs.filter(function (u) { return u !== endereco; }); });
    apagarSoltas_([endereco]);
  }
  return fotosDaBike_(id);
}
function capaDaBike(id, endereco) {
  mudarFotos_(id, function (xs) {
    if (xs.indexOf(endereco) < 0) throw new Error('Esta foto não está mais na ficha. Atualize e tente novamente.');
    return [endereco].concat(xs.filter(function (u) { return u !== endereco; }));
  });
  return fotosDaBike_(id);
}
function confirmarFotoDaBike(id) {
  exigirAcesso_();
  gravarNaAba_(ABA_FOTOS, ehDaBike_(id), { 'Conferir': '' }, function (l) { if (!l || !l['Foto']) throw new Error('Esta bike não tem foto para confirmar.'); });
  return fotosDaBike_(id);
}


// ------------------------------------------------------- as fotos do site

/** Palavras que não dizem qual é a bike. */
var SEM_PESO = /^(bicicletas?|bikes?|seminov[ao]|usad[ao]|nov[ao]|road|speed|gravel|mtb|triathlon|tt|crono|estrada|original|customizada|edicao|preco|oportunidade|zero|km|disco?|tam|tamanho|aro|em|com|sem|de|da|do|para|pra|p|e|a|o)$/;
function palavrasDoNome_(t) {
  var v = {};
  String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9.]+/).forEach(function (p) {
    p = p.replace(/^\.+|\.+$/g, ''); if (p && !SEM_PESO.test(p) && !/^20[0-3]\d$/.test(p)) v[p] = true;
  });
  return Object.keys(v);
}
/** Um nome cabe dentro do outro, com pelo menos duas palavras em comum: marca e modelo. */
function mesmoNome_(a, b) {
  var menor = a.length <= b.length ? a : b, maior = menor === a ? b : a;
  return menor.length >= 2 && menor.every(function (p) { return maior.indexOf(p) >= 0; });
}

/** A lista pública da loja virtual, a mesma que qualquer visitante vê. */
function produtosDoSite_() {
  var xs = [];
  for (var p = 1; p <= 8; p++) {
    var r = UrlFetchApp.fetch(SITE + '/products.json?limit=250&page=' + p, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('O site da loja não respondeu. Tente novamente mais tarde.');
    var lote = JSON.parse(r.getContentText()).products || [];
    lote.forEach(function (x) {
      var fotos = (x.images || []).map(function (i) { return i.src; }).filter(enderecoBom_).slice(0, FICHA_FOTOS_MAX), v = x.variants || [];
      xs.push({ id: String(x.id || ''), endereco: String(x.handle || ''), titulo: String(x.title || ''), palavras: palavrasDoNome_(x.title), precos: v.map(function (y) { return Math.round(Number(y.price) * 100); }), aVenda: v.some(function (y) { return y.available; }), fotos: fotos });
    });
    if (lote.length < 250) break;
  }
  return xs;
}
/** null, ou { fotos, conferir }. `sozinha`: nenhuma outra bike do estoque tem o mesmo nome. */
function acharNoSite_(item, produtos, sozinha) {
  var nome = palavrasDoNome_(item.item), valor = Math.round(item.valor * 100);
  var parecidos = produtos.filter(function (p) { return p.fotos.length && mesmoNome_(nome, p.palavras); });
  var certos = valor ? parecidos.filter(function (p) { return p.precos.indexOf(valor) >= 0; }) : [];
  if (certos.length) return { fotos: certos[0].fotos, conferir: certos.length > 1 };          // anunciada mais de uma vez: a mais recente vem primeiro
  var aVenda = item.status === 'Em estoque' && sozinha ? parecidos.filter(function (p) { return p.aVenda; }) : [];
  return aVenda.length === 1 ? { fotos: aVenda[0].fotos, conferir: true } : null;
}
/** Só mexe em bike que ainda não tem linha na aba Fotos. Foto da loja nunca é trocada pela do site. */
function buscarFotosNoSite() {
  exigirAcesso_();
  var produtos = produtosDoSite_(), aba = aba_('consignacoes'), cols = colunas_(aba), itens = dados_(aba).map(function (l) { return registro_(l, cols); }).filter(function (r) { return r.id; });
  var estoque = itens.filter(function (r) { return r.status === 'Em estoque'; }).map(function (r) { return palavrasDoNome_(r.item).sort().join(' '); });
  var trava = travar_(), novas = [], conferir = 0;
  try {
    var fotos = abaCanais_(ABA_FOTOS, true), colsF = colunas_(fotos), tem = {}, quem = Session.getActiveUser().getEmail() || '';
    lerAba_(ABA_FOTOS).forEach(function (l) { tem[l['ID_Consignação']] = true; });
    itens.forEach(function (r) {
      if (tem[r.id]) return;
      var nome = palavrasDoNome_(r.item).sort().join(' '), a = acharNoSite_(r, produtos, estoque.filter(function (n) { return n === nome; }).length === 1);
      if (!a) return;
      if (a.conferir) conferir++;
      var linha = []; for (var i = 0; i < fotos.getLastColumn(); i++) linha.push('');
      var v = { 'ID_Consignação': r.id, 'Foto': a.fotos[0], 'Mais': a.fotos.slice(1).join(' '), 'Origem': 'site', 'Conferir': a.conferir ? 'sim' : '', 'Quem': quem, 'Mexido em': agora_() };
      for (var c in v) linha[colsF[c] - 1] = v[c];
      novas.push(linha);
    });
    if (novas.length) fotos.getRange(linhaNova_(fotos, novas.length), 1, novas.length, novas[0].length).setNumberFormat('@').setValues(novas);
  } finally {
    soltar_(trava);
  }
  PropertiesService.getScriptProperties().setProperty('FOTOS_VISTO', String(Date.now()));
  return { achadas: novas.length, conferir: conferir, fotos: fotosDaLoja_() };
}


// ------------------------------------------------- a ficha: dono e comprador

/** Lido só quando alguém abre a ficha: é aqui que aparecem telefones. */
function fichaDaBike(id) {
  exigirAcesso_();
  var item = itemDoPost_(id);
  if (!item) throw new Error('Esta bike não está mais na planilha.');
  var c = lerAba_(ABA_COMPRADORES).filter(ehDaBike_(item.id))[0], f = fotosDaBike_(item.id);
  return { id: item.id, fotos: f.fotos, conferir: f.conferir, origem: f.origem, dono: donoDaBike_(item), comprador: item.status === 'Vendido' && c && (c['Nome'] || c['Contato']) ? { nome: c['Nome'], contato: c['Contato'] } : null,
           fora: item.status === 'Em estoque' && typeof foraDaBike_ === 'function' ? foraDaBike_(item.id).map(function (x) { return { nome: canal_(x.canal).nome, titulo: x.titulo }; }) : [],
           historico: historicoDe_(item.id, 12) };
}
function donoDaBike_(item) {
  var aba = aba_('proprietarios'), cols = colunas_(aba), linhas = dados_(aba), v = function (l, n) { return cols[n] ? String(l[cols[n] - 1]).replace(/^'/, '').trim() : ''; };
  var l = linhas.filter(function (x) { return item.donoId ? v(x, 'ID_Cliente') === item.donoId : semAcento_(v(x, 'Nome')) === semAcento_(item.dono); })[0];
  return l ? { id: v(l, 'ID_Cliente'), nome: v(l, 'Nome'), contato: v(l, 'Contato'), cidade: v(l, 'Cidade') } : { id: '', nome: item.dono, contato: '', cidade: '' };
}
/** 10 ou 11 números com DDD, com ou sem o 55 na frente. */
function contatoValido_(t) {
  var n = String(t || '').replace(/\D/g, '').replace(/^0+/, '').replace(/^55(?=\d{10,11}$)/, '');
  if (!/^[1-9]\d{9,10}$/.test(n)) throw new Error('Telefone inválido. Informe o DDD e o número.');
  return n;
}
function salvarContatoDoDono(donoId, contato) {
  exigirAcesso_();
  var n = contatoValido_(contato), trava = travar_();
  try {
    var aba = aba_('proprietarios'), cols = colunas_(aba);
    exigir_('proprietarios', cols, ['ID_Cliente', 'Contato']);
    var linha = donoId && acharLinhaPorId_(aba, cols['ID_Cliente'], donoId);
    if (!linha) throw new Error('Proprietário não encontrado na aba Proprietários.');
    aba.getRange(linha, cols['Contato']).setValue(telefone_(n));
  } finally {
    soltar_(trava);
  }
  return n;
}

/**
 * A tela Clientes: telefone e cidade de cada dono, e quem comprou o quê. Vai para a tela só quando
 * alguém abre Clientes ou a ficha de uma pessoa. Os nomes e as bikes a tela já tem.
 */
function clientesDaLoja() {
  exigirAcesso_();
  var aba = aba_('proprietarios'), cols = colunas_(aba), v = function (l, n) { return cols[n] ? String(l[cols[n] - 1]).replace(/^'/, '').trim() : ''; };
  exigir_('proprietarios', cols, ['ID_Cliente', 'Nome']);
  return {
    donos: dados_(aba).map(function (l) { return { id: v(l, 'ID_Cliente'), contato: v(l, 'Contato'), cidade: v(l, 'Cidade') }; }).filter(function (d) { return d.id && (d.contato || d.cidade); }),
    compradores: lerAba_(ABA_COMPRADORES).filter(function (c) { return c['Nome'] || c['Contato']; }).map(function (c) { return { bike: c['ID_Consignação'], nome: c['Nome'], contato: c['Contato'] }; })
  };
}
/**
 * Nome, telefone e cidade, pela ficha do cliente. A mesma pessoa pode ter deixado bikes e comprado outras: muda nos dois lugares.
 * f: { donoId, compras: [consignações], contato, cidade, nome, nomeAntes }. Vazio apaga, menos o nome; o que não veio fica como está.
 */
function salvarContatoDoCliente(f) {
  exigirAcesso_(); pedido_(f);
  var tem = function (c) { return f[c] !== undefined && f[c] !== null; }, compras = (f.compras || []).map(String), mudou = false;
  var n = tem('contato') && String(f.contato).trim() ? contatoValido_(f.contato) : '', cidade = limparLinha_(f.cidade, 60), nome = limparLinha_(f.nome, 80);
  if (tem('nome') && !nome) throw new Error('Informe o nome do cliente.');
  if (f.donoId) {
    var trava = travar_();
    try {
      var aba = aba_('proprietarios'), cols = colunas_(aba);
      exigir_('proprietarios', cols, ['ID_Cliente'].concat(tem('contato') ? 'Contato' : [], tem('cidade') ? 'Cidade' : []));
      var linha = acharLinhaPorId_(aba, cols['ID_Cliente'], f.donoId);
      if (!linha) throw new Error('Cliente não encontrado na aba Proprietários. Atualize a tela.');
      if (tem('nome')) mudarNomeDoDono_(aba, cols, linha, String(f.donoId).trim(), limparLinha_(f.nomeAntes, 1000), nome);      // o nome antes: é o único que pode recusar
      if (tem('contato')) aba.getRange(linha, cols['Contato']).setValue(telefone_(n));
      if (tem('cidade')) aba.getRange(linha, cols['Cidade']).setValue(texto_(cidade));
      mudou = true;
    } finally {
      soltar_(trava);
    }
  }
  if (tem('contato') || tem('nome')) lerAba_(ABA_COMPRADORES).forEach(function (c) {
    if (compras.indexOf(c['ID_Consignação']) < 0 || !(c['Nome'] || c['Contato'])) return;
    var novo = {}; if (tem('contato')) novo['Contato'] = n; if (tem('nome')) novo['Nome'] = nome;
    gravarNaAba_(ABA_COMPRADORES, ehDaBike_(c['ID_Consignação']), novo); mudou = true;
  });
  if (!mudou) throw new Error('Cliente não encontrado na planilha. Atualize a tela.');
  var volta = { contato: n, cidade: cidade }; if (tem('nome')) volta.nome = nome;
  return volta;
}
/**
 * O nome do dono está em dois lugares: na aba dele e em cada consignação. As consignações vão primeiro: se o Google cortar
 * no meio, tocar de novo termina o serviço. Linha antiga, sem o número do dono, só muda se ninguém mais tem aquele nome.
 */
function mudarNomeDoDono_(aba, cols, linha, donoId, antes, nome) {
  var donos = dados_(aba).map(function (l) { return { id: String(l[cols['ID_Cliente'] - 1]).trim(), nome: String(l[cols['Nome'] - 1]).trim() }; });
  var era = String(aba.getRange(linha, cols['Nome']).getValue()).trim(), outros = donos.filter(function (d) { return d.id !== donoId && d.nome; });
  if (limparLinha_(era, 1000) !== antes && era !== nome) throw new Error('O nome deste cliente foi alterado por outra pessoa. Atualize a tela.');
  if (semAcento_(nome) !== semAcento_(antes) && outros.some(function (d) { return semAcento_(d.nome) === semAcento_(nome); })) throw new Error('Já existe outro cliente chamado "' + nome + '".');
  var sozinho = !!antes && !outros.some(function (d) { return semAcento_(d.nome) === semAcento_(antes); });
  var cons = aba_('consignacoes'), cc = colunas_(cons), mexidas = [];
  exigir_('consignacoes', cc, ['ID_Consignação', 'ID_Cliente', 'Proprietário']);
  dados_(cons).forEach(function (l, i) {
    var id = String(l[cc['ID_Cliente'] - 1]).trim(), n = String(l[cc['Proprietário'] - 1]).trim();
    if (id ? id !== donoId : !(sozinho && semAcento_(n) === semAcento_(antes))) return;
    if (n === nome) return;
    cons.getRange(i + 2, cc['Proprietário']).setValue(texto_(nome));
    if (String(l[cc['ID_Consignação'] - 1]).trim()) mexidas.push([String(l[cc['ID_Consignação'] - 1]).trim(), n]);
  });
  if (era !== nome) aba.getRange(linha, cols['Nome']).setValue(texto_(nome));
  SpreadsheetApp.flush();
  mexidas.forEach(function (m) { anotarOuAvisar_(m[0], [{ campo: 'dono', antes: m[1], depois: nome }]); });
}

/** Chamada por registrarSaida, depois de a venda já estar gravada. Contato torto não segura a venda: fica como foi digitado. */
function guardarComprador_(id, nome, contato) {
  gravarNaAba_(ABA_COMPRADORES, ehDaBike_(id), { 'ID_Consignação': String(id), 'Nome': limparLinha_(nome, 80), 'Contato': limparLinha_(contato, 40) });
}
/** Pela ficha, depois da venda. */
function salvarCompradorDaBike(id, nome, contato) {
  exigirAcesso_();
  var item = itemDoPost_(id);
  if (!item || item.status !== 'Vendido') throw new Error('Esta bike não consta como vendida na planilha.');
  if (!limparLinha_(nome, 80)) throw new Error('Informe o nome do comprador.');
  guardarComprador_(item.id, nome, contato);
  return { nome: limparLinha_(nome, 80), contato: limparLinha_(contato, 40) };
}
/** Venda desfeita: o comprador não comprou. */
function esquecerComprador_(id) {
  if (!lerAba_(ABA_COMPRADORES).some(ehDaBike_(id))) return;
  gravarNaAba_(ABA_COMPRADORES, ehDaBike_(id), { 'Nome': '', 'Contato': '' });
}


// ---------------------------------------------------------- avisos por e-mail

function avisosLigados_() { return PropertiesService.getScriptProperties().getProperty('AVISOS_EMAIL') !== 'nao'; }
/** Quem recebe, separado por vírgula. Vazio: a conta que ligou o publicador. */
function avisosPara_() { return PropertiesService.getScriptProperties().getProperty('AVISOS_PARA') || ''; }
/** Um endereço torto faria o Google recusar o e-mail inteiro, para todos: por isso é barrado aqui, antes de guardar. */
function lerEmails_(t) {
  if (t && typeof t !== 'string') throw new Error('Informe os e-mails novamente.');
  var xs = String(t || '').toLowerCase().split(/[\s,;]+/).filter(function (x, i, l) { return x && l.indexOf(x) === i; });
  xs.forEach(function (x) { if (x.length > 100 || !/^[a-z0-9_%+-]+(\.[a-z0-9_%+-]+)*@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(x)) throw new Error('E-mail inválido: ' + x.slice(0, 60)); });
  if (xs.length > 5) throw new Error('Limite de 5 e-mails.');
  return xs.join(', ');
}
/** Sem a lista, só liga ou desliga e quem recebe continua igual. */
function salvarAvisos(sim, para) {
  exigirEdicao_();
  var props = PropertiesService.getScriptProperties();
  if (para !== undefined && para !== null) props.setProperty('AVISOS_PARA', lerEmails_(para));
  props.setProperty('AVISOS_EMAIL', sim ? 'sim' : 'nao');
  return { ligados: avisosLigados_(), para: avisosPara_() };
}

/** O que está pedindo gente agora: post que falhou, venda feita num site e conta que caiu. */
function pendencias_() {
  var xs = [];
  postsDaAba_().forEach(function (p) {
    if (p['Situação'] === 'Falhou') xs.push({ id: 'post ' + p.ID + ' ' + p.Quando, texto: 'O post de "' + p.Bike + '" no ' + REDES[redeDe_(p)].nome + ' não foi publicado. ' + p.Aviso });
  });
  var noMl = 0;
  lerAba_(ABA_ANUNCIOS).forEach(function (a) {
    if (a['Canal'] === 'Mercado Livre' && a['ID no canal'] && NO_AR.indexOf(a['Situação']) >= 0) noMl++;
    // vendida e ainda à venda: uma queda curta se resolve sozinha, mais de uma hora precisa de alguém
    var presa = a['Aviso'].indexOf(NAO_SAIU) === 0 && NO_AR.indexOf(a['Situação']) >= 0 && a['Mexido em'] <= agora_(-60);
    if (!presa && !/^VENDEU/.test(a['Aviso']) && a['Aviso'].indexOf(SEM_LINHA) < 0) return;
    var item = itemDoPost_(a['ID_Consignação']);
    xs.push({ id: (presa ? 'tirar ' : /^VENDEU/.test(a['Aviso']) ? 'venda ' : 'planilha ') + a['ID_Consignação'] + ' ' + a['Canal'], texto: '"' + (item ? item.item : 'Consignação ' + a['ID_Consignação']) + '" (' + a['Canal'] + '): ' + a['Aviso'].replace(/^PREÇO: e/, 'E') });
  });
  if (typeof estadoContas === 'function') estadoContas().forEach(function (c) {
    if (c.estado === 'erro') xs.push({ id: 'conta ' + c.id, texto: 'A conta do ' + c.nome + ' está com erro. ' + c.texto });
    // caiu com anúncio no ar: sem a conta, o app não tira a bike vendida de lá
    else if (c.id === 'mercadolivre' && c.estado === 'entrar' && noMl) xs.push({ id: 'conta ml', texto: 'O Mercado Livre foi desconectado com ' + (noMl > 1 ? noMl + ' anúncios' : '1 anúncio') + ' no ar. Conecte novamente em Configurações, Contas.' });
  });
  var props = PropertiesService.getScriptProperties(), visto = Number(props.getProperty('POSTS_RELOGIO')) || 0, copia = estadoCopia_();
  // só a ronda chega aqui com o publicador parado: ele mesmo não teria como avisar
  if (visto && !relogioRodou_(PARADO_MIN)) xs.push({ id: 'publicador', texto: 'O publicador está parado desde ' + quandoBr_(quandoFoi_(visto)) + '. Os posts agendados não saem, e as bikes vendidas não são retiradas dos sites. Ative novamente em Configurações, Contas.' });
  if (copia.atrasada) xs.push({ id: 'copia', texto: 'A cópia de segurança da planilha não é feita ' + (copia.ultima ? 'desde ' + quandoBr_(copia.ultima) : 'desde que foi ativada') + '.' + (copia.erro ? ' ' + copia.erro : '') });
  if (Number(props.getProperty('INSTAGRAM_FALHAS')) >= 3 && props.getProperty('INSTAGRAM_TOKEN')) xs.push({ id: 'token ig', texto: 'O acesso ao Instagram não está sendo renovado. Quando o token vencer, os posts deixarão de ser publicados. Cole um token novo em Configurações, Contas.' });
  return xs;
}
/** Um e-mail por rodada, no máximo, e nunca duas vezes o mesmo assunto. */
function avisarPorEmail_() {
  var props = PropertiesService.getScriptProperties(), ditos = [], xs = pendencias_().slice(-80);      // o que cabe na lista do que já foi dito
  try { ditos = JSON.parse(props.getProperty('AVISOS_DITOS')) || []; } catch (e) { /* primeira vez */ }
  var novos = xs.filter(function (x) { return ditos.indexOf(x.id) < 0; });
  if (novos.length && avisosLigados_()) {
    var para = avisosPara_() || Session.getEffectiveUser().getEmail();
    if (!para) return;
    MailApp.sendEmail({ to: para, name: 'App da Cairo', subject: novos.length === 1 ? 'App da Cairo: 1 pendência' : 'App da Cairo: ' + novos.length + ' pendências',
                        body: novos.map(function (x) { return x.texto; }).join('\n\n') + '\n\nAbra o app para resolver.\nPara não receber mais, desative os avisos em Configurações.' });
  }
  var agora = JSON.stringify(xs.map(function (x) { return x.id; }));
  if (agora !== JSON.stringify(ditos)) props.setProperty('AVISOS_DITOS', agora);     // o que se resolveu sai da lista: se voltar, avisa de novo
}

/** Pega carona no acionador do publicador. Uma coisa que falha não segura a outra. */
function cuidarFichas_() {
  try { avisarPorEmail_(); } catch (e) { console.warn('Aviso por e-mail: ' + e.message); }
  try { ligarRonda_(); } catch (e) { console.warn('Ronda: ' + e.message); }        // quem só colou os arquivos novos também ganha a cópia de segurança
  if (Date.now() - (Number(PropertiesService.getScriptProperties().getProperty('FOTOS_VISTO')) || 0) < 86400000) return;
  PropertiesService.getScriptProperties().setProperty('FOTOS_VISTO', String(Date.now()));
  try { buscarFotosNoSite(); } catch (e) { console.warn('Fotos do site: ' + e.message); }
}


// ------------------------------------------- a ronda: cópia de segurança e vigia

/**
 * Um segundo acionador, de hora em hora, na conta de quem ligou o publicador. Faz a cópia da planilha uma vez por dia,
 * de madrugada, e avisa se o publicador parou: quem para não consegue avisar que parou.
 *
 * As cópias são planilhas comuns no Google Drive dessa conta, sem compartilhar com ninguém. São no máximo 30: depois
 * disso a mais antiga é regravada com os dados de hoje. Assim o app não precisa de permissão para mexer no Drive, e quem
 * quiser pode mover os arquivos para uma pasta, que o app continua achando.
 */
var COPIAS_MAX = 30, COPIA_HORA = 2, PARADO_MIN = 45;
function quandoFoi_(ms) { return Utilities.formatDate(new Date(ms), FUSO, "yyyy-MM-dd'T'HH:mm"); }
function quandoBr_(q) { return q.slice(8, 10) + '/' + q.slice(5, 7) + ' às ' + q.slice(11, 16); }
/** Da mais antiga para a mais nova. q vazio: começou a ser gravada e não terminou. */
function copias_() {
  try { var xs = JSON.parse(PropertiesService.getScriptProperties().getProperty('COPIAS')); return Array.isArray(xs) ? xs : []; } catch (e) { return []; }
}
function guardarCopias_(xs) { PropertiesService.getScriptProperties().setProperty('COPIAS', JSON.stringify(xs)); }
function estadoCopia_() {
  var props = PropertiesService.getScriptProperties(), prontas = copias_().filter(function (x) { return x.q; }), criada = Number(props.getProperty('RONDA_CRIADA')) || 0, ultima = prontas.length ? prontas[prontas.length - 1].q : '';
  return { ultima: ultima, quantas: prontas.length, de: props.getProperty('COPIAS_DE') || '', erro: props.getProperty('COPIA_ERRO') || '',
           atrasada: !!criada && Date.now() - criada > 2 * 86400000 && ultima < agora_(-2 * 24 * 60) };
}
function listarCopias() {
  exigirAcesso_();
  return copias_().filter(function (x) { return x.q; }).reverse().map(function (x) { return { quando: x.q, link: 'https://docs.google.com/spreadsheets/d/' + x.id }; });
}
/** Todas as abas de agora no arquivo de destino. Fórmula vira o valor que ela mostra: a cópia não depende de nada de fora. */
function copiarPlanilha_() {
  var ss = SpreadsheetApp.getActive(), xs = copias_(), usa = xs[0] && (!xs[0].q || xs.length >= COPIAS_MAX) ? xs[0] : null, destino = null, hoje = hojeIso_(), nome;
  nome = 'Cópia de segurança ' + hoje.split('-').reverse().join('-') + ', ' + ss.getName();
  if (usa) {
    try { destino = SpreadsheetApp.openById(usa.id); } catch (e) { xs.shift(); }                 // apagada, ou de outra conta
    if (destino) { usa.q = ''; guardarCopias_(xs); }                                              // enquanto regrava, não vale como cópia
  }
  if (!destino) {
    destino = SpreadsheetApp.create(nome);
    xs.unshift({ id: destino.getId(), q: '' }); guardarCopias_(xs);                                // cortado no meio, continua neste mesmo arquivo
  }
  destino.setSpreadsheetLocale(ss.getSpreadsheetLocale()); destino.setSpreadsheetTimeZone(ss.getSpreadsheetTimeZone());      // senão a data anda um dia
  var eram = destino.getSheets(), novas = ss.getSheets().map(function (aba) {
    var c = aba.copyTo(destino);
    if (aba.getLastRow() && aba.getLastColumn()) {
      var tudo = aba.getDataRange(), formulas = tudo.getFormulas();
      if (formulas.some(function (l) { return l.some(Boolean); })) {
        var valores = tudo.getValues();
        porValores_(c, valores, formulas);
        SpreadsheetApp.flush();
        // a fórmula que enche várias células só existe na primeira: sem ela, as outras ficaram vazias
        var ficou = c.getRange(1, 1, valores.length, valores[0].length).getValues();
        porValores_(c, valores, valores.map(function (l, i) { return l.map(function (v, j) { return v !== '' && ficou[i][j] === ''; }); }));
      }
    }
    return [c, aba.getName()];
  });
  eram.forEach(function (a) { destino.deleteSheet(a); });
  novas.forEach(function (n) { n[0].setName(n[1]); });
  destino.rename(nome); SpreadsheetApp.flush();
  xs = copias_().filter(function (x) { return x.id !== destino.getId(); });
  xs.push({ id: destino.getId(), q: agora_() });
  guardarCopias_(xs.slice(-COPIAS_MAX));
}
/** Escreve só as células marcadas, em blocos de cada coluna. */
function porValores_(aba, valores, quais) {
  for (var j = 0; j < valores[0].length; j++) for (var i = 0; i < valores.length; i++) {
    var de = i; while (i < valores.length && quais[i][j]) i++;
    if (i > de) aba.getRange(de + 1, j + 1, i - de, 1).setValues(valores.slice(de, i).map(function (l) { return [l[j]]; }));
  }
}
/** Uma por dia, a partir das 2 h. A primeira não espera a madrugada. Falhou, tenta de novo na hora seguinte. */
function copiarSePrecisa_() {
  var props = PropertiesService.getScriptProperties(), ultima = estadoCopia_().ultima, corte = hojeIso_() + 'T0' + COPIA_HORA + ':00';
  if (ultima && (ultima >= corte || agora_() < corte)) return;
  try {
    copiarPlanilha_();
    props.deleteProperty('COPIA_ERRO'); props.setProperty('COPIAS_DE', Session.getEffectiveUser().getEmail() || '');
  } catch (e) { console.warn('Cópia de segurança: ' + e.message); props.setProperty('COPIA_ERRO', String(e.message).slice(0, 200)); }
}
/** Chamada pelo acionador, de hora em hora. */
function rondaDoApp() {
  exigirAcesso_();
  if (!acionadorMeu_('rondaDoApp')) exigirEdicao_();
  var props = PropertiesService.getScriptProperties();
  props.setProperty('RONDA_RELOGIO', String(Date.now()));
  copiarSePrecisa_();
  // com o publicador andando, é ele quem manda os avisos: os dois juntos mandariam em dobro
  if (props.getProperty('POSTS_RELOGIO') && !relogioRodou_(PARADO_MIN)) avisarPorEmail_();
}
/** Na conta do publicador. Cada pessoa só enxerga os acionadores dela: se a de outra conta rodou há pouco, não liga outra. */
function ligarRonda_() {
  var props = PropertiesService.getScriptProperties(), recente = Math.max(Number(props.getProperty('RONDA_RELOGIO')) || 0, Number(props.getProperty('RONDA_CRIADA')) || 0);
  if (Date.now() - recente < 3 * 3600000 || !acionadorMeu_('publicarPosts') || acionadorMeu_('rondaDoApp')) return;
  ScriptApp.newTrigger('rondaDoApp').timeBased().everyHours(1).create();
  props.setProperty('RONDA_CRIADA', String(Date.now()));
}
